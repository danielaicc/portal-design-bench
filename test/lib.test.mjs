import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cleanName, cleanNote, formatBallot, mergePicks, parseBallot } from '../lib/ballot.mjs';
import { REVIEWER_FILE, loadBench, reviewerFile } from '../lib/bench.mjs';
import { checkDesign, failures } from '../lib/checks.mjs';
import { diffText } from '../lib/diff.mjs';
import { DESIGN_FIELDS, readForm, unfence } from '../lib/form.mjs';
import { SANDBOX, lockedPage } from '../lib/frame.mjs';
import { standings } from '../lib/standings.mjs';
import { hang, planWall } from '../lib/wall.mjs';

const known = id => ({ 'v1-a': 'v1', 'v1-b': 'v1', 'v1-c': 'v1', 'v2-a': 'v2' })[id];

test('a review survives the trip to GitHub and back', () => {
  const ballot = {
    name: 'Robin',
    scores: { 'v1-a': { visual: 4, motion: 3, ux: 5, note: 'calm | clear' }, 'v1-b': { visual: 1, motion: 2, ux: 3, note: '' } },
    picks: [{ better: 'v1-a', than: 'v1-b', note: 'nicer' }, { tie: ['v1-b', 'v1-c'], note: '' }],
    notes: { 'v1-c': 'phone view' },
  };
  assert.deepEqual(parseBallot(formatBallot(ballot), known), { ...ballot, problems: [] });
});

test('problems are explained line by line', () => {
  const { problems, scores } = parseBallot('score v1-a 6 1 1\nscore v1-x 1 1 1\nscore v1-a 1 1\npick v1-a over v1-a\npick v1-a over v2-a\nhello', known);
  assert.equal(problems.length, 6);
  assert.match(problems[0], /Line 1.*1 to 5/);
  assert.match(problems[1], /no design called `v1-x`/);
  assert.match(problems[4], /different prompt versions/);
  assert.deepEqual(scores, {});
  assert.match(parseBallot('', known).problems[0], /no scores, picks or notes/);
  assert.match(parseBallot('note `@someone`<b> | hi\nnote www.spam.example | hi', known).problems.join(), /called `someoneb`.*called `www\.spam\.example`/, 'a made-up id can’t ping anyone, add formatting or become a link');
});

test('only the first line can name someone else', () => {
  const { name, problems } = parseBallot('Portal design bench review\nname Alice\nscore v1-a 1 1 1\nname danielaicc', known);
  assert.equal(name, 'Alice');
  assert.match(problems[0], /Line 4: a name can only be the first line/);
});

test('ids that are names of built-in properties are not mistaken for designs', () => {
  const real = loadBench().promptOf;
  for (const id of ['__proto__', 'constructor', 'toString']) assert.equal(parseBallot(`score ${id} 1 1 1`, real).problems.length, 1);
});

test('two GitHub accounts never share a file', () => {
  const names = ['a-b', 'a_b', 'a--b', 'a-b-', 'A-B'].map(reviewerFile);
  assert.deepEqual([names[0], names[4], new Set(names).size], ['a-b', 'a-b', 4]);
  for (const name of [...names, reviewerFile('_')]) assert.match(name, REVIEWER_FILE);
});

test('long junk is checked quickly', () => {
  const start = performance.now();
  for (const bit of ['<img ', '<script ', '<link href', '"//a', 'a.', 'http', '</html> ', 'fetch ', 'src= ']) checkDesign(bit.repeat(Math.ceil(65000 / bit.length)));
  for (const bit of ['a', 'a.', 'www.', 'score ', '| ']) { cleanNote(bit.repeat(20000)); parseBallot(`note v1-a | ${bit.repeat(20000)}`, known); }
  assert.ok(performance.now() - start < 8000, `took ${Math.round(performance.now() - start)} ms`);
});

test('notes are one line of plain text without links', () => {
  assert.equal(cleanNote('see https://spam.example/x and www.spam.example now'), 'see and now');
  assert.equal(cleanNote('a\nb\u202ec\u200b\u0007 d'), 'a bc d');
  assert.equal([...cleanNote('😀'.repeat(500))].length, 240);
  assert.equal(cleanName('  <b>Ro bin</b> 🚀 '), 'bRo binb');
});

test('a new pick for the same pair replaces the old one, in either order', () => {
  assert.deepEqual(mergePicks([{ better: 'a', than: 'b' }, { tie: ['c', 'd'] }], [{ better: 'b', than: 'a' }]), [{ better: 'b', than: 'a' }, { tie: ['c', 'd'] }]);
});

test('everything in the repo fits together', () => assert.deepEqual(loadBench().problems, []));

test('a design starts out locked', () => {
  const page = lockedPage('<p>design</p>'), at = text => page.indexOf(text);
  assert.ok(at("default-src 'none'") > 0 && at("default-src 'none'") < at('delete window.RTCPeerConnection') && at('delete window.RTCPeerConnection') < at('<p>design'));
  assert.equal(SANDBOX, 'allow-scripts');
});

test('designs that break a rule are caught', () => {
  const page = body => `<!DOCTYPE html><html><body>${body}</body></html>`;
  const failed = html => failures(checkDesign(html)).map(c => c.id);
  assert.deepEqual(failed(page('<svg xmlns="http://www.w3.org/2000/svg"></svg><p>// a note, 50/50</p>')), []);
  assert.deepEqual(failed('<p>hi</p>'), ['page']);
  assert.deepEqual(failed(page('<link rel="stylesheet" href="https://cdn.example/x.css">')), ['offline']);
  assert.deepEqual(failed(page('<img src="logo.png">')), ['offline']);
  assert.deepEqual(failed(page('<img src="data:image/png;base64,AA=="><img src="">')), []);
  assert.deepEqual(failed(page('<script src=app.js></script>')), ['offline']);
  assert.deepEqual(failed(page('<script>fetch("/x")</script>')), ['offline']);
  assert.deepEqual(failed(page('<style>@import "//fonts.example/x"</style>')), ['offline']);
  assert.deepEqual(failed(page('<meta http-equiv="refresh" content="0;url=/x">')), ['offline']);
  assert.deepEqual(failed(page('<base href="/x/">')), ['offline']);
  assert.deepEqual(failed(page('<script>localStorage.x = 1</script>')), ['storage']);
  assert.deepEqual(failed(page('<!-- made by Claude Opus -->')), ['blind']);
  assert.deepEqual(failed(page('x'.repeat(60001))), ['size']);
  assert.deepEqual(failures(checkDesign(page('Q&amp;A'), { mustInclude: ['Q&A', 'Maya'] })).map(c => c.detail), ['Missing: Maya.']);
});

test('averages, shared ranks and head-to-head records', () => {
  const score = (visual, motion, ux, note = '') => ({ visual, motion, ux, note, date: '2026-01-02' });
  const reviews = [
    { by: 'a', github: 'a', scores: { x: score(5, 5, 5, 'great'), y: score(3, 3, 3), z: score(4, 4, 4) }, picks: [{ better: 'y', than: 'x', note: 'calmer', date: '2026-01-03' }], notes: {} },
    { by: 'b', github: null, scores: { x: score(1, 1, 1) }, picks: [{ tie: ['x', 'y'], note: 'even', date: '2026-01-04' }], notes: { w: { text: 'later', date: '2026-01-05' } } },
  ];
  const rows = standings([{ id: 'w' }, { id: 'x' }, { id: 'y' }, { id: 'z' }], reviews);
  assert.deepEqual(rows.map(r => [r.id, r.rank, r.shared, r.reviews]), [['z', 1, false, 1], ['y', 2, true, 1], ['x', 2, true, 2], ['w', null, false, 0]]);
  const y = rows[1];
  assert.deepEqual([y.duel, y.duels, y.winRate], [{ won: 1, lost: 0, tied: 1 }, 2, 0.75]);
  assert.deepEqual(y.said.map(n => n.text), ['calmer']);
  assert.equal(rows[3].said[0].blind, false);
});

test('nothing overlaps on the wall', () => {
  const values = [4, 4, 11 / 3, 11 / 3, 10 / 3, 10 / 3, 3, 3, 3, 8 / 3, 8 / 3, 8 / 3, 8 / 3, 7 / 3, 5 / 3], columns = hang(values);
  values.forEach((a, i) => values.forEach((b, j) => { if (i < j && columns[i] === columns[j]) assert.ok(a - b >= 1 - 1e-6); }));
  assert.deepEqual(planWall([values]), { reach: 1, columns: 9 });
  assert.equal(planWall([[]]).columns, 1);
  assert.ok(planWall([Array.from({ length: 60 }, (_, i) => 1 + i / 15)]).reach < 1, 'a crowded wall gets a longer scale');
});

test('the prompt comparison rebuilds both versions', () => {
  const a = 'one\ntwo words here\nthree\nfour', b = 'zero\none\ntwo other words here\nfour\nfive', lines = diffText(a, b);
  const side = skip => lines.filter(l => l.kind !== (skip === 'add' ? 'add' : 'del')).map(l => l.parts.filter(([k]) => k !== skip).map(([, t]) => t).join('')).join('\n');
  assert.equal(side('add'), a);
  assert.equal(side('del'), b);
});

test('reading back an issue form', () => {
  const html = '<!DOCTYPE html>\n### HTML\n```\n<p>### Model</p>\n</html>';
  const body = `### Prompt version\r\n\r\nv1\r\n\r\n### Model\r\n\r\nOpus 5.6\r\n\r\n### Effort or setting\r\n\r\n_No response_\r\n\r\n### HTML\r\n\r\n\`\`\`html\r\n${html.replaceAll('\n', '\r\n')}\r\n\`\`\``;
  assert.deepEqual(readForm(body, DESIGN_FIELDS), { 'Prompt version': 'v1', Model: 'Opus 5.6', 'Effort or setting': '', HTML: html });
  assert.equal(unfence('plain'), 'plain');
  assert.deepEqual(readForm(null, ['Review']), {});
});
