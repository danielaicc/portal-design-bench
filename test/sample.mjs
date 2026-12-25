// A small made-up bench for the tests. The real one fills up with words and files from strangers, so tests don't rely on it.
import { cpSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { ROOT, sha256 } from '../lib/bench.mjs';

export const INSIDE = 'Only the design itself says this';
export const samplePage = extra => `<!DOCTYPE html>\n<html lang="en"><head><title>Portal</title></head><body><h1>Maya Chen</h1><p>${INSIDE}</p><p>${extra}</p></body></html>`;

export const saver = root => (file, value) => {
  mkdirSync(dirname(join(root, file)), { recursive: true });
  writeFileSync(join(root, file), typeof value === 'string' ? value : JSON.stringify(value));
};

/** Two released prompts and a draft, five designs, and one reviewer with an unfriendly note. */
export function writeSample(root) {
  const save = saver(root);
  cpSync(join(ROOT, 'bench.config.json'), join(root, 'bench.config.json'), { recursive: true });
  const text = 'Make a modern portal.\nSay hello to Maya Chen.', calm = text.replace('modern', 'calm'), mustInclude = ['Maya Chen'];
  save('prompts/v1/prompt.txt', text + '\n');
  save('prompts/v1/about.json', { id: 'v1', released: '2026-12-01', basedOn: null, summary: 'First', changes: [], mustInclude, sha256: sha256(text) });
  save('prompts/v2/prompt.txt', calm + '\n');
  save('prompts/v2/about.json', { id: 'v2', released: '2027-01-02', basedOn: 'v1', summary: 'Calmer', changes: ['modern became calm'], mustInclude, sha256: sha256(calm) });
  save('prompts/v3/prompt.txt', calm + ' More.\n');
  save('prompts/v3/about.json', { id: 'v3', released: null, basedOn: 'v2', summary: 'Next', changes: [] });
  let made = 0;
  const add = (id, model, effort) => {
    save(`designs/${id}/design.html`, samplePage(`Number ${++made}`) + '\n');
    save(`designs/${id}/about.json`, { id, prompt: id.split('-')[0], model, effort, made: '2027-01-01', addedBy: 'x' });
    for (const shot of ['thumb', 'card', 'phone']) save(`designs/${id}/shots/${shot}.webp`, 'a picture');
  };
  for (const v of ['v1', 'v2']) for (const effort of ['max', 'medium']) add(`${v}-opus-5.6-${effort}`, 'Opus 5.6', effort);
  add('v2-nova', 'Nova', null);
  const score = n => ({ visual: n, motion: n, ux: n, note: `<img src=x onerror=alert(1)> ${INSIDE} danielaicc/portal-design-bench /Users/x`, date: '2027-01-03' });
  const both = (v, n) => ({ [`${v}-opus-5.6-max`]: score(n), [`${v}-opus-5.6-medium`]: score(n) });
  save('reviews/v1/a.json', { by: 'a', github: 'a', prompt: 'v1', scores: both('v1', 3) });
  save('reviews/v2/a.json', { by: 'a', github: 'a', prompt: 'v2', scores: both('v2', 4), picks: [{ better: 'v2-nova', than: 'v2-opus-5.6-max', note: '', date: '2027-01-03' }] });
}
