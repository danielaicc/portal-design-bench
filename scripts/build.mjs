// Builds the website into dist/.   npm run build
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { CRITERIA } from '../lib/ballot.mjs';
import { ROOT, loadBench, sha256 } from '../lib/bench.mjs';
import { standings } from '../lib/standings.mjs';
import { height, planWall } from '../lib/wall.mjs';
import * as pages from '../site/pages.mjs';
import { SHOTS, hasShots } from './shots.mjs';

const { esc, plural } = pages;
const SHARED = ['ballot', 'checks', 'diff', 'form', 'frame', 'wall'];

/** The logic in lib/ that the browser needs too, as one plain script. */
export function browserBundle(root = ROOT) {
  const names = [], code = [];
  for (const file of SHARED) {
    const text = readFileSync(join(root, 'lib', `${file}.mjs`), 'utf8');
    names.push(...[...text.matchAll(/^export (?:const|function) (\w+)/gm)].map(m => m[1]));
    code.push(text.replace(/^export /gm, ''));
  }
  return `window.Bench = (() => {\n${code.join('\n')}\nreturn { ${names.join(', ')} };\n})();\n`;
}

/** Adds what the pages show about a design: its full name, its short caption, and the shape and color of its model family. */
export function describe(designs, config) {
  const family = d => config.families.find(f => d.model.toLowerCase().includes(f.match)) ?? { id: 'other', shape: 'ring' };
  return designs.map(d => {
    const { id, shape } = family(d), same = designs.filter(o => o.prompt === d.prompt && o.model === d.model && o.effort === d.effort);
    const isEffort = config.efforts.includes(d.effort), run = same.length > 1 ? same.indexOf(d) + 1 : 0;
    const siblings = new Set(designs.filter(o => o.prompt === d.prompt && family(o).id === id).map(o => o.model));
    const setting = d.effort ? `, ${d.effort}${isEffort ? ' effort' : ''}` : '';
    return {
      ...d, family: id, shape, isEffort, run, lines: d.html.trimEnd().split('\n').length,
      name: d.model + setting + (run ? `, run ${run}` : ''),
      caption: (siblings.size > 1 || !d.effort ? [d.model, d.effort] : [d.effort]).filter(Boolean).join(' ') + (run ? ` ${run}` : ''),
    };
  });
}

/** The same model at the same setting on two prompt versions. Several runs are averaged first. */
export function pairUp(before, after) {
  const key = d => `${d.model}|${d.effort}`, mean = list => list.reduce((a, b) => a + b, 0) / list.length;
  const scores = rows => Map.groupBy(rows.filter(d => d.score), key);
  const old = scores(before), pairs = [];
  for (const [k, runs] of scores(after)) {
    if (!old.has(k)) continue;
    const { model, effort, isEffort, family, shape } = runs[0];
    pairs.push({ name: model + (effort ? `, ${effort}${isEffort ? ' effort' : ''}` : ''), family, shape, before: mean(old.get(k).map(d => d.score.overall)), after: mean(runs.map(d => d.score.overall)) });
  }
  return pairs.sort((a, b) => (b.after - b.before) - (a.after - a.before));
}

/** The latest things that happened, one line per day, person and kind. */
export function whatsNew(designs, reviews, prompts) {
  const events = new Map();
  const add = (date, kind, who, extra) => {
    const key = [date, kind, who, extra.prompt].join('|'), e = events.get(key) ?? { date, kind, who, n: 0, ids: new Set(), ...extra };
    e.n++;
    if (extra.id) e.ids.add(extra.id);
    events.set(key, e);
  };
  for (const p of prompts) if (p.released) add(p.released, 'prompt', '', { prompt: p.id });
  for (const d of designs) if (d.made) add(d.made, 'design', d.credit || d.addedBy || 'Someone', { prompt: d.prompt, id: d.id });
  for (const r of reviews) {
    for (const [id, s] of Object.entries(r.scores)) add(s.date, 'score', r.by, { prompt: r.prompt, id });
    for (const p of r.picks) add(p.date, 'pick', r.by, { prompt: r.prompt });
    for (const [id, n] of Object.entries(r.notes)) add(n.date, 'note', r.by, { prompt: r.prompt, id });
  }
  const what = e => {
    if (e.n !== 1) return plural(e.n, 'design');
    const d = designs.find(x => e.ids.has(x.id));
    return `<a href="designs/${d.id}.html">${esc(d.name)}</a>`;
  };
  const text = {
    prompt: e => `<a href="prompt.html#${e.prompt}">Prompt ${e.prompt}</a> released`,
    design: e => `${esc(e.who)} added ${what(e)}`,
    score: e => `${esc(e.who)} scored ${what(e)}`,
    pick: e => `${esc(e.who)} compared ${plural(e.n, 'pair')}`,
    note: e => `${esc(e.who)} left a note on ${what(e)}`,
  };
  return [...events.values()].map((e, i) => ({ ...e, i })).sort((a, b) => b.date.localeCompare(a.date) || b.i - a.i).slice(0, 8).map(e => ({ date: e.date, html: text[e.kind](e) }));
}

export function build({ root = ROOT, out = join(root, 'dist'), repo = process.env.GITHUB_REPOSITORY, url = process.env.SITE_URL } = {}) {
  const bench = loadBench(root), { config } = bench;
  if (bench.problems.length) throw new Error(`Fix these first:\n- ${bench.problems.join('\n- ')}`);
  repo ||= config.repo;
  const [owner, name] = repo.split('/');
  url ||= `https://${owner.toLowerCase()}.github.io/${name}/`;
  if (!url.endsWith('/')) url += '/';

  const designs = describe(bench.designs, config);
  const released = bench.prompts.filter(p => p.released && designs.some(d => d.prompt === p.id));
  const current = released.at(-1);
  if (!current) throw new Error('There is no released prompt with designs yet.');
  const bare = designs.filter(d => !hasShots(join(root, 'designs', d.id, 'shots')));
  if (bare.length) throw new Error(`These designs have no pictures yet: ${bare.map(d => d.id).join(', ')}. Run: npm run shots`);

  const reviewsOf = id => bench.reviews.filter(r => r.prompt === id);
  const prompts = bench.prompts.map(p => ({ ...p, current: p === current, designs: designs.filter(d => d.prompt === p.id).length, reviewers: reviewsOf(p.id).length }));
  const results = Object.fromEntries(released.map(p => [p.id, standings(designs.filter(d => d.prompt === p.id), reviewsOf(p.id))]));
  const comparisons = released.filter(p => results[p.basedOn]).map(p => {
    const pairs = pairUp(results[p.basedOn], results[p.id]);
    return { from: p.basedOn, to: p.id, pairs, mean: pairs.reduce((sum, x) => sum + x.after - x.before, 0) / (pairs.length || 1) };
  }).filter(c => c.pairs.length).reverse();

  const asset = file => readFileSync(join(ROOT, 'site', file), 'utf8');
  const scripts = readdirSync(join(ROOT, 'site')).filter(f => f.endsWith('.js'));
  const styles = asset('site.css'), bundle = browserBundle();
  const data = `window.BENCH = ${JSON.stringify({
    repo, url, current: current.id, criteria: config.criteria,
    prompts: prompts.map(({ id, released, basedOn, mustInclude, lines, text }) => ({ id, released, basedOn, mustInclude, lines, text })),
    designs: Object.values(results).flat().map(({ html, hash, given, ...d }) => d),
  })};\n`;
  // The stamp changes when any script or style changes, so browsers never mix an old file with a new page.
  const site = { title: config.title, criteria: config.criteria, repo, url, stamp: sha256([styles, bundle, data, ...scripts.map(asset)].join('\n')).slice(0, 8) };

  rmSync(out, { recursive: true, force: true });
  const write = (file, text) => { mkdirSync(dirname(join(out, file)), { recursive: true }); writeFileSync(join(out, file), text); };
  write('site.css', styles);
  write('bench.js', bundle);
  write('data.js', data);
  for (const f of scripts) write(f, asset(f));
  for (const f of ['icon.svg', 'social.jpg']) if (existsSync(join(ROOT, 'site', f))) cpSync(join(ROOT, 'site', f), join(out, f));

  for (const p of released) {
    const rows = results[p.id], prompt = prompts.find(x => x.id === p.id), voted = test => reviewsOf(p.id).filter(test).length;
    const lists = ['overall', ...CRITERIA, 'duel'].map(by => rows.map(d => height(d, by)).filter(value => value !== null));
    write(p === current ? 'index.html' : `results-${p.id}.html`, pages.home(site, {
      prompt, prompts, rows, plan: planWall(lists),
      study: (config.caseStudies ?? []).filter(c => c.prompt === p.id && existsSync(join(root, 'case-studies', c.id))).map(c => ({ ...c, href: `case-studies/${c.id}/index.html` })).at(-1),
      people: { scores: voted(r => Object.keys(r.scores).length), picks: voted(r => r.picks.length) },
      news: whatsNew(designs, bench.reviews, bench.prompts),
    }));
    rows.forEach((d, i) => write(`designs/${d.id}.html`, pages.design(site, d, { previous: rows[i - 1], next: rows[i + 1], ranked: rows.filter(x => x.score).length, prompt })));
  }
  mkdirSync(join(out, 'shots'), { recursive: true });
  for (const d of designs) {
    // A design is published as text inside a script, never as a page, so nobody can open one outside its locked frame.
    write(`designs/${d.id}.js`, `(window.__design ??= {})[${JSON.stringify(d.id)}] = ${JSON.stringify(d.html)};\n`);
    for (const s of SHOTS) cpSync(join(root, 'designs', d.id, 'shots', `${s}.webp`), join(out, 'shots', `${d.id}-${s}.webp`));
  }
  for (const p of prompts) write(`prompts/${p.id}.txt`, p.text + '\n');
  write('vote.html', pages.vote(site));
  write('prompt.html', pages.prompt(site, { prompts, comparisons }));
  write('add.html', pages.add(site, { prompts, models: [...new Set(designs.map(d => d.model))] }));
  write('404.html', pages.missing(site));
  if (existsSync(join(root, 'case-studies'))) cpSync(join(root, 'case-studies'), join(out, 'case-studies'), { recursive: true });
  write('results.json', JSON.stringify({
    repo, prompt: current.id,
    versions: released.map(p => ({
      prompt: p.id, released: p.released,
      designs: results[p.id].map(d => ({
        id: d.id, model: d.model, effort: d.effort, madeWith: d.madeWith, outputTokens: d.outputTokens, rank: d.rank, score: d.score, reviews: d.reviews,
        headToHead: { ...d.duel, of: d.duels, winRate: d.winRate }, notes: d.said,
      })),
    })),
  }, null, 2) + '\n');
  return { out, designs: designs.length, prompts: released.length };
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  try {
    const { out, designs, prompts } = build();
    console.log(`Built ${out} with ${plural(designs, 'design')} from ${plural(prompts, 'prompt version')}.`);
  } catch (e) {
    console.error(e.message);
    process.exit(1);
  }
}
