// Loads the whole benchmark from disk and checks that it is consistent.
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { CRITERIA } from './ballot.mjs';
import { FILE_MAX, checkDesign, failures } from './checks.mjs';

export const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
export const PROMPT_ID = /^v\d+(\.\d+)?$/;
export const DESIGN_ID = /^v\d+(\.\d+)?-[a-z0-9]+([.-][a-z0-9]+)*$/;
export const REVIEWER_FILE = /^[a-z0-9]+(-[a-z0-9]+)*(\.guest|\.[0-9a-f]{8})?$/; // .guest: posted by a maintainer for someone without a GitHub account

/** Lowercase letters and digits with single dots and dashes in between, or nothing at all. */
export const slug = text => String(text).normalize('NFKD').replace(/\p{M}+/gu, '').toLowerCase()
  .split(/[^a-z0-9.]+/).map(part => part.split('.').filter(Boolean).join('.')).filter(Boolean).join('-');
export const sha256 = text => createHash('sha256').update(text).digest('hex');
/** The file name for a GitHub account. Names like a_b and a--b get a piece of their hash, so they never share a file with a-b. */
export const reviewerFile = login => {
  const name = slug(login), exact = login.toLowerCase();
  return name === exact ? name : `${name || 'user'}.${sha256(exact).slice(0, 8)}`;
};
export const readPrompt = file => readFileSync(file, 'utf8').replace(/\r\n/g, '\n').replace(/\n+$/, '');

const byVersion = (a, b) => a.id.localeCompare(b.id, 'en', { numeric: true });
const folders = dir => existsSync(dir) ? readdirSync(dir, { withFileTypes: true }).filter(e => e.isDirectory() && !e.name.startsWith('.')).map(e => e.name).sort() : [];
const isDate = s => /^\d{4}-\d\d-\d\d$/.test(s ?? '');

export function loadBench(root = ROOT) {
  const problems = [];
  const say = (where, what) => problems.push(`${where}: ${what}`);
  const json = (file, where) => {
    try { return JSON.parse(readFileSync(file, 'utf8')); } catch (e) { say(where, `can't read it as JSON (${e.message})`); return null; }
  };
  const config = json(join(root, 'bench.config.json'), 'bench.config.json') ?? {};

  const prompts = [];
  for (const id of folders(join(root, 'prompts'))) {
    const where = `prompts/${id}`, about = json(join(root, where, 'about.json'), `${where}/about.json`);
    if (!about) continue;
    if (!PROMPT_ID.test(id) || about.id !== id) say(where, 'the folder name and the id must match and look like v1, v2 or v2.1');
    if (!existsSync(join(root, where, 'prompt.txt'))) { say(where, 'prompt.txt is missing'); continue; }
    const text = readPrompt(join(root, where, 'prompt.txt'));
    if (about.released && !isDate(about.released)) say(where, 'released must be a date like 2026-12-23, or null for a draft');
    if (about.released && about.sha256 !== sha256(text)) say(where, 'the text of a released prompt changed. Undo it and make a new version instead: npm run prompt -- new');
    prompts.push({ mustInclude: [], changes: [], lines: null, ...about, id, text });
  }
  prompts.sort(byVersion);
  for (const p of prompts) if (p.basedOn && !prompts.some(q => q.id === p.basedOn)) say(`prompts/${p.id}`, `basedOn points to ${p.basedOn}, which doesn't exist`);

  const designs = [], seen = new Map();
  for (const id of folders(join(root, 'designs'))) {
    const where = `designs/${id}`, about = json(join(root, where, 'about.json'), `${where}/about.json`);
    if (!about) continue;
    const prompt = prompts.find(p => p.id === about.prompt);
    if (!DESIGN_ID.test(id) || about.id !== id) say(where, 'the folder name and the id must match, in lowercase letters, digits, dots and dashes');
    if (!prompt) { say(where, `prompt ${about.prompt} doesn't exist`); continue; }
    if (!prompt.released) say(where, `prompt ${prompt.id} is still a draft. Release it before adding designs`);
    if (!id.startsWith(prompt.id + '-')) say(where, `the id must start with ${prompt.id}-`);
    if (typeof about.model !== 'string' || !about.model.trim()) say(where, 'model is missing');
    if (about.outputTokens != null && !(Number.isInteger(about.outputTokens) && about.outputTokens > 0)) say(where, 'outputTokens must be a whole number or null');
    if (about.made != null && !isDate(about.made)) say(where, 'made must be a date like 2026-12-25, or null');
    if (about.issue != null && !(Number.isInteger(about.issue) && about.issue > 0)) say(where, 'issue must be the number of a GitHub issue');
    for (const key of ['effort', 'madeWith', 'addedBy', 'credit']) if (about[key] != null && typeof about[key] !== 'string') say(where, `${key} must be text or null`);
    if (!existsSync(join(root, where, 'design.html'))) { say(where, 'design.html is missing'); continue; }
    const html = readFileSync(join(root, where, 'design.html'), 'utf8');
    for (const f of failures(checkDesign(html, { mustInclude: prompt.mustInclude, max: FILE_MAX }))) say(where, `${f.title.toLowerCase()}: ${f.detail}`);
    const hash = sha256(html.trim());
    if (seen.has(hash)) say(where, `it's the same file as ${seen.get(hash)}`);
    seen.set(hash, id);
    designs.push({ effort: null, madeWith: null, outputTokens: null, made: null, addedBy: null, ...about, id, html, hash });
  }
  designs.sort(byVersion);
  const promptOf = id => designs.find(d => d.id === id)?.prompt;

  const reviews = [];
  for (const version of folders(join(root, 'reviews'))) {
    for (const file of readdirSync(join(root, 'reviews', version)).filter(f => f.endsWith('.json')).sort()) {
      const where = `reviews/${version}/${file}`, r = json(join(root, where), where);
      if (!r) continue;
      if (!REVIEWER_FILE.test(file.slice(0, -5))) say(where, 'the file name must be lowercase letters, digits and dashes, and may end in .guest');
      if (r.prompt !== version) say(where, `prompt says ${r.prompt}, but the file is in ${version}`);
      if (typeof r.by !== 'string' || !r.by) say(where, 'by is missing');
      const review = { github: null, scores: {}, picks: [], notes: {}, ...r, file: file.slice(0, -5) };
      const dated = [...Object.values(review.scores), ...review.picks, ...Object.values(review.notes)];
      if (!dated.every(entry => isDate(entry.date))) say(where, 'every score, pick and note needs a date like 2026-12-25');
      for (const [id, s] of Object.entries(review.scores)) {
        if (promptOf(id) !== version) say(where, `there is no ${version} design called ${id}`);
        if (!CRITERIA.every(c => Number.isInteger(s[c]) && s[c] >= 1 && s[c] <= 5)) say(where, `${id} needs whole scores from 1 to 5 for ${CRITERIA.join(', ')}`);
      }
      for (const p of review.picks) {
        const pair = p.tie ?? [p.better, p.than];
        if (pair.length !== 2 || pair[0] === pair[1] || !pair.every(id => promptOf(id) === version)) say(where, `a pick doesn't name two different ${version} designs: ${pair.join(' and ')}`);
      }
      for (const [id, note] of Object.entries(review.notes)) {
        if (promptOf(id) !== version) say(where, `there is no ${version} design called ${id}`);
        if (typeof note.text !== 'string') say(where, `the note on ${id} has no text`);
      }
      reviews.push(review);
    }
  }
  return { root, config, prompts, designs, reviews, promptOf, problems };
}
