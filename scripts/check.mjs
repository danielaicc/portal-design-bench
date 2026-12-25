// Checks that everything in the repo fits together.   npm run check
// With --base <branch>, it also makes sure that released prompts are still word for word what they are on that branch.
import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, loadBench } from '../lib/bench.mjs';

const bench = loadBench(), problems = [...bench.problems];
for (const study of bench.config.caseStudies ?? []) {
  if (!existsSync(join(ROOT, 'case-studies', study.id, 'index.html'))) problems.push(`case-studies/${study.id}: index.html is missing`);
  for (const id of study.designs) if (!bench.promptOf(id)) problems.push(`bench.config.json: the case study shows ${id}, which doesn't exist`);
}

const at = process.argv.indexOf('--base');
if (at > 0) {
  const base = process.argv[at + 1], git = (...args) => execFileSync('git', args, { cwd: ROOT, encoding: 'utf8' });
  for (const path of git('ls-tree', '-r', '--name-only', base, 'prompts/').split('\n').filter(p => p.endsWith('/about.json'))) {
    if (!JSON.parse(git('show', `${base}:${path}`)).released) continue;
    const text = path.replace('about.json', 'prompt.txt');
    if (!existsSync(join(ROOT, text)) || readFileSync(join(ROOT, text), 'utf8') !== git('show', `${base}:${text}`)) problems.push(`${text}: this prompt is released, so its text can't change. Make a new version instead: npm run prompt -- new`);
  }
}

if (problems.length) {
  console.error(`${problems.length} ${problems.length === 1 ? 'problem' : 'problems'}:\n- ${problems.join('\n- ')}`);
  process.exit(1);
}
console.log(`All good: ${bench.prompts.length} prompt version(s), ${bench.designs.length} designs, ${bench.reviews.length} review file(s).`);
