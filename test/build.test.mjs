import assert from 'node:assert/strict';
import { cpSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, normalize } from 'node:path';
import { after, before, test } from 'node:test';
import { ROOT, loadBench } from '../lib/bench.mjs';
import { browserBundle, build } from '../scripts/build.mjs';
import { INSIDE, saver, writeSample } from './sample.mjs';

const work = mkdtempSync(join(tmpdir(), 'bench-build-')), real = join(work, 'real'), root = join(work, 'root'), next = join(work, 'next');
const files = dir => readdirSync(dir, { recursive: true }).map(String).filter(f => statSync(join(dir, f)).isFile());
const read = (dir, f) => readFileSync(join(dir, f), 'utf8');

before(() => {
  build({ out: real });
  writeSample(root);
  build({ root, out: next, repo: 'someone/fork', url: '' });
});
after(() => rmSync(work, { recursive: true, force: true }));

test('every link on every page leads somewhere', () => {
  for (const dir of [real, next]) {
    const all = new Set(files(dir));
    for (const f of all) {
      if (!f.endsWith('.html') || f === '404.html') continue;
      for (const [, link] of read(dir, f).replace(/<script[\s\S]*?<\/script>|<pre[\s\S]*?<\/pre>/g, '').matchAll(/(?:href|src)="([^"#?]+)/g)) {
        if (/^[a-z]+:/.test(link)) continue;
        assert.ok(all.has(normalize(join(dirname(f), link))), `${f} links to ${link}`);
      }
    }
  }
});

test('designs are never published as pages of their own', () => {
  const { designs } = loadBench(root), text = `<p>${INSIDE}</p>`;
  for (const f of files(next).filter(f => f.endsWith('.html'))) assert.ok(!read(next, f).includes(text), f);
  for (const d of designs) {
    const window = {};
    new Function('window', read(next, `designs/${d.id}.js`))(window);
    assert.ok(d.html.includes(text));
    assert.equal(window.__design[d.id], d.html);
  }
});

test('people’s words are shown as text', () => {
  for (const f of files(next).filter(f => f.endsWith('.html'))) assert.ok(!/<img src=x/i.test(read(next, f)), f);
  assert.match(read(next, 'index.html'), /&#60;img src=x onerror=alert\(1\)&#62;/);
});

test('the details of a design can’t bring code onto a page', () => {
  const save = saver(root), file = 'designs/v2-nova/about.json', about = JSON.parse(read(root, file));
  for (const bad of [{ made: '"><script>x</script>' }, { issue: '1"><script>x</script>' }, { effort: { toString: 'x' } }]) {
    save(file, { ...about, ...bad });
    assert.equal(loadBench(root).problems.length, 1, JSON.stringify(bad));
  }
  save(file, about);
});

test('each prompt version has its own results, and the newest one with designs is on the home page', () => {
  assert.match(read(next, 'index.html'), /This is prompt v2\. See <a href="results-v1\.html">v1<\/a>/);
  assert.match(read(next, 'index.html'), /Head-to-head/);
  assert.match(read(next, 'results-v1.html'), /designed 2 times[\s\S]+href="vote\.html\?prompt=v1"/);
  const prompt = read(next, 'prompt.html');
  assert.match(prompt, /v1 to v2: up 1\.00 on average/);
  assert.match(prompt, /v3 draft/);
  assert.equal(JSON.parse(read(next, 'results.json')).versions.length, 2);
});

test('a new round fills up from no votes to picks to scores', () => {
  const young = join(work, 'young'), out = join(work, 'young-site'), save = saver(young);
  cpSync(root, young, { recursive: true });
  rmSync(join(young, 'reviews/v2'), { recursive: true });
  const home = () => { build({ root: young, out, repo: 'someone/fork', url: 'https://bench.example' }); return read(out, 'index.html'); };
  assert.match(home(), /Nobody has voted on them yet/);
  assert.ok(!home().includes('id="by"'), 'nothing to sort by');
  for (const by of ['b', 'c']) save(`reviews/v2/${by}.json`, { by, github: by, prompt: 'v2', scores: {}, picks: ['max', 'medium'].map(effort => ({ better: 'v2-nova', than: `v2-opus-5.6-${effort}`, note: '', date: '2027-01-03' })) });
  assert.match(home(), /picked by[\s\S]+\(2 people so far\)[\s\S]+Nova, won 100% of its picks[\s\S]+Not compared enough yet/);
  assert.match(home(), /content="https:\/\/bench\.example\/social\.jpg"/);
});

test('a fork gets its own links', () => {
  assert.match(read(next, 'index.html'), /github\.com\/someone\/fork/);
  assert.ok(!files(next).some(f => read(next, f).includes('github.com/danielaicc')));
  assert.match(read(next, '404.html'), /href="\/fork\/site\.css/);
});

test('the shared code runs in a browser without modules', () => {
  const window = {};
  new Function('window', browserBundle())(window);
  for (const name of ['formatBallot', 'checkDesign', 'diffText', 'lockedPage', 'startDesign', 'hang', 'height', 'readForm', 'SANDBOX']) assert.ok(window.Bench[name], name);
});

test('a released prompt can’t change quietly', () => {
  saver(root)('prompts/v1/prompt.txt', 'something else\n');
  assert.match(loadBench(root).problems.join(), /released prompt changed/);
});

test('nothing points at someone’s own computer', () => {
  const own = /\/Users\/[a-z]|\/home\/[a-z]+\/|file:\/\/\/|C:\\Users/;
  for (const f of files(ROOT)) if (/\.(html|m?js|json|md|txt|css|yml|svg)$/.test(f) && !/^(node_modules|dist|\.git|designs|reviews|test)\b/.test(f)) assert.ok(!own.test(read(ROOT, f)), f);
});
