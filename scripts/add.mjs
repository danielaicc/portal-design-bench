// Adds designs you made yourself.
//   npm run add -- design.html --model "Opus 5.6" --effort max
//   npm run add -- --list runs.json          a list of { "file", "model", "effort", "tokens" }
// Also: --prompt v2 (default: the newest released one), --tokens 24424, --tool "Claude Code", --by your-github-name
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { ROOT, loadBench, sha256 } from '../lib/bench.mjs';
import { FILE_MAX, checkDesign, failures } from '../lib/checks.mjs';
import { newId } from './intake.mjs';
import { takeShots } from './shots.mjs';

const stop = message => { console.error(message); process.exit(1); };
const { values: o, positionals } = parseArgs({
  allowPositionals: true,
  options: { list: { type: 'string' }, prompt: { type: 'string' }, model: { type: 'string' }, effort: { type: 'string' }, tokens: { type: 'string' }, tool: { type: 'string' }, by: { type: 'string' } },
});
const runs = o.list
  ? JSON.parse(readFileSync(o.list, 'utf8')).map(r => ({ ...r, file: resolve(dirname(o.list), r.file) }))
  : positionals.map(file => ({ file, model: o.model, effort: o.effort, tokens: o.tokens }));
if (!runs.length) stop('Which file? For example: npm run add -- design.html --model "Opus 5.6" --effort max');

const bench = loadBench();
if (bench.problems.length) stop(`Fix these first:\n- ${bench.problems.join('\n- ')}`);
const prompt = o.prompt ? bench.prompts.find(p => p.id === o.prompt) : bench.prompts.filter(p => p.released).at(-1);
if (!prompt?.released) stop(`${o.prompt ?? 'The prompt'} isn't a released prompt version. Release it first: npm run prompt -- release ${o.prompt ?? 'v1'}`);

const taken = new Set(bench.designs.map(d => d.id)), added = [], problems = [];
for (const run of runs) {
  const html = readFileSync(run.file, 'utf8').trim();
  if (!run.model) { problems.push(`${run.file}: say which model made it, with --model`); continue; }
  const bad = failures(checkDesign(html, { mustInclude: prompt.mustInclude, max: FILE_MAX }));
  problems.push(...bad.map(c => `${run.file}: ${c.title.toLowerCase()}. ${c.detail}`));
  const twin = [...bench.designs, ...added].find(d => d.hash === sha256(html));
  if (twin) problems.push(`${run.file}: this exact file is already here as ${twin.id}`);
  const id = newId({ prompt: prompt.id, model: run.model, effort: run.effort }, taken), tokens = Number(String(run.tokens ?? '').replace(/\D/g, ''));
  taken.add(id);
  added.push({ id, html, hash: sha256(html), about: { id, prompt: prompt.id, model: run.model, effort: run.effort ?? null, madeWith: run.tool ?? o.tool ?? null, outputTokens: tokens || null, made: new Date().toISOString().slice(0, 10), addedBy: o.by ?? bench.config.repo.split('/')[0] } });
}
if (problems.length) stop(`Nothing was added. Fix these first:\n- ${problems.join('\n- ')}`);

const folder = id => join(ROOT, 'designs', id);
for (const d of added) {
  mkdirSync(folder(d.id), { recursive: true });
  writeFileSync(join(folder(d.id), 'design.html'), d.html + '\n');
  writeFileSync(join(folder(d.id), 'about.json'), JSON.stringify(d.about, null, 2) + '\n');
}
await takeShots(added, id => join(folder(id), 'shots'));
console.log(`Added ${added.length}: ${added.map(d => d.id).join(', ')}\nNext: commit and push. The site rebuilds itself.`);
