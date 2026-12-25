// Prompt versions. A released prompt never changes, so scores always belong to one exact text.
//   npm run prompt                   lists the versions
//   npm run prompt -- new            starts the next version as a draft copy of the newest one
//   npm run prompt -- release v2     locks its text and opens it for designs
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { PROMPT_ID, ROOT, loadBench, readPrompt, sha256 } from '../lib/bench.mjs';

const [command = 'list', id] = process.argv.slice(2);
const stop = message => { console.error(message); process.exit(1); };
const { prompts, designs } = loadBench(), folder = v => join(ROOT, 'prompts', v);
const save = (v, about) => writeFileSync(join(folder(v), 'about.json'), JSON.stringify(about, null, 2) + '\n');

if (command === 'list') {
  for (const p of prompts) console.log(`${p.id.padEnd(6)} ${(p.released ?? 'draft').padEnd(11)} ${String(designs.filter(d => d.prompt === p.id).length).padStart(3)} designs   ${p.summary}`);
} else if (command === 'new') {
  const last = prompts.at(-1), next = id ?? `v${parseInt(last.id.slice(1), 10) + 1}`;
  if (!PROMPT_ID.test(next)) stop('A version looks like v2 or v2.1.');
  if (existsSync(folder(next))) stop(`${next} already exists.`);
  mkdirSync(folder(next));
  writeFileSync(join(folder(next), 'prompt.txt'), last.text + '\n');
  save(next, { id: next, released: null, basedOn: last.id, summary: last.summary, changes: [], mustInclude: last.mustInclude, lines: last.lines, sha256: null });
  console.log(`Started prompts/${next} as a copy of ${last.id}. Edit prompt.txt, and in about.json list what you changed under "changes".\nWhen it's final: npm run prompt -- release ${next}`);
} else if (command === 'release') {
  const p = prompts.find(x => x.id === id);
  if (!p) stop(`Which version? For example: npm run prompt -- release v2`);
  if (p.released) stop(`${id} was already released on ${p.released}.`);
  const text = readPrompt(join(folder(id), 'prompt.txt')), about = JSON.parse(readFileSync(join(folder(id), 'about.json'), 'utf8'));
  if (text === prompts.find(x => x.id === p.basedOn)?.text) stop(`${id} is still the same as ${p.basedOn}. Change prompt.txt first.`);
  if (p.basedOn && !about.changes?.length) stop(`Say what changed: add a line or two under "changes" in prompts/${id}/about.json.`);
  save(id, { ...about, released: new Date().toISOString().slice(0, 10), sha256: sha256(text) });
  for (const form of ['design', 'prompt']) { // GitHub's own forms suggest the newest version too
    const file = join(ROOT, `.github/ISSUE_TEMPLATE/${form}.yml`);
    if (existsSync(file)) writeFileSync(file, readFileSync(file, 'utf8').replace(/^( +value: )v[\d.]+$/m, `$1${id}`));
  }
  console.log(`Released ${id}. Its text is locked now. Next: run it with your models, then add the results with npm run add.`);
} else {
  stop('Use one of: npm run prompt, npm run prompt -- new, npm run prompt -- release v2');
}
