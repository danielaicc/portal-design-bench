import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { DESIGN_ID, ROOT, loadBench } from '../lib/bench.mjs';
import { DESIGN_FIELDS, REVIEW_FIELDS } from '../lib/form.mjs';
import { newId, planFor } from '../scripts/intake.mjs';
import { writeSample } from './sample.mjs';

const root = mkdtempSync(join(tmpdir(), 'bench-intake-'));
writeSample(root);
const bench = loadBench(root), site = 'https://example.test/', today = '2027-01-01';
rmSync(root, { recursive: true });
const [one, two] = bench.designs.map(d => d.id), html = bench.designs[0].html;
const issue = (body, more = {}) => ({ number: 7, state: 'open', body, labels: [], user: { login: 'Ada-L', type: 'User' }, author_association: 'NONE', ...more });
const run = (event, b = bench) => planFor({ event: { action: 'opened', ...event }, bench: b, today, site });
const review = lines => `### Review\n\n\`\`\`text\n${lines}\n\`\`\``;
const design = (over = {}) => {
  const f = { 'Prompt version': 'v1', Model: 'Nova 2', 'Effort or setting': 'High', 'Made with': '_No response_', 'Output tokens': '12,345', 'Name to credit': '_No response_', 'Before you submit': '- [x] a\n- [x] b', HTML: '```html\n' + html.replace('Maya Chen', 'Maya Chen ') + '\n```', ...over };
  return Object.entries(f).map(([k, v]) => `### ${k}\n\n${v}`).join('\n\n');
};
const file = (plan, i = 0) => JSON.parse(plan.files[i].text);

test('the issue forms use the labels that the reader looks for', () => {
  const labels = name => [...readFileSync(join(ROOT, `.github/ISSUE_TEMPLATE/${name}.yml`), 'utf8').matchAll(/^      label: (.+)$/gm)].map(m => m[1]);
  assert.deepEqual(labels('design'), DESIGN_FIELDS);
  assert.deepEqual(labels('review'), REVIEW_FIELDS);
});

test('a review is counted under the login of whoever posted it', () => {
  const plan = run({ issue: issue(review(`name Somebody Else\nscore ${one} 4 3 5 | neat\npick ${one} over ${two}`)) });
  assert.equal(plan.files[0].path, 'reviews/v1/ada-l.json');
  assert.deepEqual(file(plan), {
    by: 'Ada-L', github: 'Ada-L', prompt: 'v1',
    scores: { [one]: { visual: 4, motion: 3, ux: 5, note: 'neat', date: today, issue: 7 } }, picks: [{ better: one, than: two, note: '', date: today, issue: 7 }], notes: {},
  });
  assert.deepEqual([plan.close, plan.add], ['completed', ['review', 'counted']]);
  assert.match(plan.comment, /1 score and 1 pick/);
});

test('only a maintainer can post for someone else', () => {
  const plan = run({ issue: issue(review(`name Robin F\nscore ${one} 4 3 5`), { author_association: 'OWNER' }) });
  assert.equal(plan.files[0].path, 'reviews/v1/robin-f.guest.json');
  assert.deepEqual([file(plan).by, file(plan).github], ['Robin F', null]);
  assert.match(run({ issue: issue(review(`name Аня\nscore ${one} 4 3 5`), { author_association: 'OWNER' }) }).files[0].path, /^reviews\/v1\/[0-9a-f]{8}\.guest\.json$/);
});

test('a broken review is explained and not counted', () => {
  const plan = run({ issue: issue(review('score nothing 1 2 3')) });
  assert.deepEqual([plan.files, plan.close, plan.add], [[], undefined, ['review', 'needs fixes']]);
  assert.match(plan.comment, /no design called `nothing`/);
});

test('editing an issue replaces what it said, and removing it takes only its own votes away', () => {
  const mine = { by: 'Ada-L', github: 'Ada-L', prompt: 'v1', file: 'ada-l', scores: { [one]: { visual: 1, motion: 1, ux: 1, note: '', date: today, issue: 7 }, [two]: { visual: 2, motion: 2, ux: 2, note: '', date: today, issue: 5 } }, picks: [], notes: {} };
  const b = { ...bench, reviews: [...bench.reviews, mine] };
  const edited = run({ action: 'edited', changes: { body: {} }, issue: issue(review(`note ${two} | hi`), { state: 'closed' }) }, b);
  assert.deepEqual([Object.keys(file(edited).scores), Object.keys(file(edited).notes)], [[two], [two]]);
  const removed = run({ action: 'labeled', label: { name: 'removed' }, issue: issue(review('x'), { labels: [{ name: 'review' }, { name: 'removed' }] }) }, b);
  assert.deepEqual([removed.files.length, Object.keys(file(removed).scores), removed.close], [1, [two], 'not_planned']);
  assert.equal(run({ action: 'labeled', label: { name: 'removed' }, issue: issue(review('x'), { user: null }) }, b).files.length, 1, 'also when the account is gone');
  const only = { ...mine, scores: { [one]: mine.scores[one] } };
  assert.equal(run({ action: 'labeled', label: { name: 'removed' }, issue: issue(review('x')) }, { ...bench, reviews: [only] }).files[0].text, null, 'an empty review file is deleted');
});

test('a design waits for a maintainer, then gets published', () => {
  const waiting = run({ issue: issue(design()) });
  assert.deepEqual([waiting.files, waiting.add], [[], ['design']]);
  assert.match(waiting.comment, /add\.html\?issue=7/);
  const plan = run({ action: 'labeled', label: { name: 'accepted' }, issue: issue(design(), { labels: [{ name: 'design' }, { name: 'accepted' }] }) });
  assert.deepEqual(plan.files.map(f => f.path), ['designs/v1-nova-2-high/design.html', 'designs/v1-nova-2-high/about.json']);
  assert.deepEqual(file(plan, 1), { id: 'v1-nova-2-high', prompt: 'v1', model: 'Nova 2', effort: 'high', madeWith: null, outputTokens: 12345, made: today, addedBy: 'Ada-L', issue: 7 });
});

test('a design that breaks the rules is not published, even with the label', () => {
  const event = { action: 'labeled', label: { name: 'accepted' }, issue: issue(design({ HTML: '```html\n<!DOCTYPE html><script src="https://x.example/`@me`.js"></script></html>\n```' }), { labels: [{ name: 'design' }, { name: 'accepted' }] }) };
  const plan = run(event);
  assert.deepEqual([plan.files, plan.remove], [[], ['accepted']]);
  assert.equal((plan.comment.match(/@me/g) ?? []).length, (plan.comment.match(/`[^`\n]*@me[^`\n]*`/g) ?? []).length, 'text from the design only appears as code, so it pings nobody');
  for (const [over, says] of [[{ 'Prompt version': 'v9' }, /prompt version/], [{ Model: '!!' }, /model name/], [{ HTML: '_No response_' }, /HTML is missing/], [{ 'Before you submit': '- [x] a\n- [ ] b' }, /check mark/], [{ HTML: '```html\n' + html + '\n```' }, /already here/]]) {
    assert.match(run({ issue: issue(design(over)) }).comment, says);
  }
});

test('the accepted label only covers what the maintainer saw', () => {
  const labels = [{ name: 'design' }, { name: 'accepted' }], noon = '2027-01-01T12:00:00Z';
  const left = run({ action: 'edited', changes: { body: {} }, issue: issue(design(), { labels }) });
  assert.deepEqual(left.files, [], 'a label from before the edit publishes nothing');
  assert.ok(left.remove.includes('accepted'));
  const after = minutes => run({ action: 'labeled', label: { name: 'accepted' }, issue: issue(design(), { labels, updated_at: noon, edited_at: new Date(Date.parse(noon) - minutes * 60000).toISOString() }) });
  assert.deepEqual([after(3).files.length, after(3).remove, after(30).files.length], [0, ['accepted'], 2]);
});

test('names can’t reach outside the designs folder', () => {
  assert.equal(newId({ prompt: 'v1', model: '../../Opus/5.6', effort: '..' }, new Set()), 'v1-opus-5.6');
  assert.equal(newId({ prompt: 'v1', model: 'A', effort: 'max' }, new Set(['v1-a-max', 'v1-a-max-2'])), 'v1-a-max-3');
  for (const model of ['Nova..2', 'a-..b', '.a.', 'x . y', 'Résumé 3.5', '(v) 1:2/3']) assert.match(newId({ prompt: 'v1', model }, new Set()), DESIGN_ID, model);
});

test('taking down a design also drops the votes on it', () => {
  const b = { ...bench, designs: bench.designs.map(d => d.id === one ? { ...d, issue: 7 } : d) };
  b.reviews = [{ by: 'x', github: 'x', prompt: 'v1', file: 'x', scores: { [one]: { visual: 1, motion: 1, ux: 1, note: '', date: today }, [two]: { visual: 1, motion: 1, ux: 1, note: '', date: today } }, picks: [{ better: two, than: one, note: '', date: today }], notes: {} }];
  const plan = run({ action: 'labeled', label: { name: 'removed' }, issue: issue(design(), { labels: [{ name: 'design' }] }) }, b);
  assert.deepEqual(plan.files[0], { path: `designs/${one}`, text: null });
  assert.deepEqual([Object.keys(file(plan, 1).scores), file(plan, 1).picks], [[two], []]);
});

test('everything else is left alone', () => {
  const ok = review(`score ${one} 1 1 1`);
  assert.equal(run({ issue: issue('Just a question') }), null);
  assert.equal(run({ issue: issue(ok, { user: { login: 'bot', type: 'Bot' } }) }), null);
  assert.equal(run({ issue: issue(ok, { pull_request: {} }) }), null);
  assert.equal(run({ issue: issue(ok, { user: null }) }), null, 'the account was deleted');
  assert.equal(run({ action: 'labeled', label: { name: 'review' }, issue: issue(ok) }), null);
  assert.equal(run({ action: 'edited', changes: { title: {} }, issue: issue(ok) }), null);
  assert.equal(run({ action: 'edited', changes: { body: {} }, issue: issue(ok, { labels: [{ name: 'review' }, { name: 'removed' }] }) }), null);
  const careful = { ...bench, config: { ...bench.config, reviewsNeedApproval: true } };
  assert.deepEqual(run({ issue: issue(ok) }, careful).files, []);
  const labels = [{ name: 'review' }, { name: 'accepted' }];
  assert.equal(run({ action: 'labeled', label: { name: 'accepted' }, issue: issue(ok, { labels }) }, careful).files.length, 1);
  const later = run({ action: 'edited', changes: { body: {} }, issue: issue(ok, { labels }) }, careful);
  assert.deepEqual([later.files, later.remove], [[], ['accepted']], 'an edit needs a new yes');
});
