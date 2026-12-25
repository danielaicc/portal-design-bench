// Takes the three pictures the site uses for each design: thumb, card and phone.
//   npm run shots              designs that have no pictures yet
//   npm run shots -- <id> …    these designs, again
// It opens one Chrome without a window, with the network switched off, and works through the designs in three tabs.
import { spawn } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { ROOT, loadBench } from '../lib/bench.mjs';
import { lockedPage } from '../lib/frame.mjs';

export const SHOTS = ['thumb', 'card', 'phone'];
const TABS = 3;
const LIMIT = 20000; // a design that keeps the browser busy for longer gets plain gray pictures, so it can't hold up the others
const PLAIN = join(ROOT, 'site', 'plain.webp');
const CHROMES = [
  process.env.CHROME_PATH,
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/google-chrome-stable',
  '/usr/bin/chromium',
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
];
const sleep = ms => new Promise(done => setTimeout(done, ms));
const inTime = promise => {
  let timer;
  const late = new Promise((_, no) => { timer = setTimeout(no, LIMIT, new Error(`the browser was busy for ${LIMIT / 1000} seconds`)); });
  return Promise.race([promise, late]).finally(() => clearTimeout(timer));
};

async function openChrome() {
  const path = CHROMES.find(p => p && existsSync(p));
  if (!path) throw new Error('Google Chrome was not found. Set CHROME_PATH to where it is.');
  const profile = mkdtempSync(join(tmpdir(), 'bench-shots-'));
  const chrome = spawn(path, [
    '--headless=new', '--remote-debugging-port=0', `--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check',
    '--host-resolver-rules=MAP * ~NOTFOUND', '--disable-background-networking', '--disable-component-update', '--disable-extensions', '--disable-sync',
    '--disable-renderer-backgrounding', '--disable-backgrounding-occluded-windows', '--hide-scrollbars', '--mute-audio', '--window-size=1440,900', 'about:blank',
  ], { stdio: ['ignore', 'ignore', 'pipe'] });
  const port = await new Promise((ok, no) => {
    let log = '';
    chrome.stderr.on('data', d => { log += d; const m = log.match(/ws:\/\/127\.0\.0\.1:(\d+)/); if (m) ok(m[1]); });
    chrome.on('exit', code => no(new Error(`Chrome stopped with code ${code}. ${log.slice(-400)}`)));
    setTimeout(() => no(new Error('Chrome did not start in 30 seconds.')), 30000).unref();
  });
  const connect = async url => {
    const socket = new WebSocket(url), waiting = new Map();
    await new Promise((ok, no) => { socket.onopen = ok; socket.onerror = () => no(new Error('Could not talk to Chrome.')); });
    let n = 0;
    socket.onclose = () => { for (const end of waiting.values()) end({ error: { message: 'Chrome closed' } }); };
    socket.onmessage = m => { const d = JSON.parse(m.data); waiting.get(d.id)?.(d); waiting.delete(d.id); };
    return (method, params = {}) => new Promise((ok, no) => {
      if (socket.readyState !== WebSocket.OPEN) return no(new Error(`${method}: Chrome closed`));
      waiting.set(++n, d => d.error ? no(new Error(`${method}: ${d.error.message}`)) : ok(d.result));
      socket.send(JSON.stringify({ id: n, method, params }));
    });
  };
  const base = `http://127.0.0.1:${port}/json`;
  const browser = await connect((await (await fetch(`${base}/version`)).json()).webSocketDebuggerUrl);
  await browser('Browser.setDownloadBehavior', { behavior: 'deny' });
  const newTab = async () => {
    const { targetId } = await browser('Target.createTarget', { url: 'about:blank' });
    return connect(`ws://127.0.0.1:${port}/devtools/page/${targetId}`);
  };
  const close = async () => {
    const gone = new Promise(done => chrome.once('exit', done));
    browser('Browser.close').catch(() => {});
    if (await Promise.race([gone.then(() => false), sleep(4000).then(() => true)])) chrome.kill('SIGKILL');
    chrome.stderr.destroy(); // a helper process can hold this pipe open, which would keep this script from ending
    chrome.unref();
    rmSync(profile, { recursive: true, force: true, maxRetries: 5 });
  };
  return { newTab, close };
}

async function openTab(chrome) {
  const send = await chrome.newTab();
  await send('Page.enable');
  await send('Animation.enable');
  await send('Animation.setPlaybackRate', { playbackRate: 8 }); // finish entrance animations quickly
  return send;
}

async function shoot(send, dir, html) {
  const url = 'data:text/html;charset=utf-8;base64,' + Buffer.from(lockedPage(html)).toString('base64');
  const size = (width, height, deviceScaleFactor, mobile) => send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor, mobile });
  const save = async (name, width, height, scale, quality) => {
    const { data } = await send('Page.captureScreenshot', { format: 'webp', quality, clip: { x: 0, y: 0, width, height, scale } });
    writeFileSync(join(dir, `${name}.webp`), Buffer.from(data, 'base64'));
  };
  await size(1440, 900, 1, false);
  await send('Page.navigate', { url });
  await sleep(1300);
  await save('card', 1440, 900, 2 / 3, 82);
  await save('thumb', 1440, 900, 0.2, 80);
  await size(390, 844, 1.5, true);
  await send('Page.navigate', { url });
  await sleep(1300);
  await save('phone', 390, 844, 1, 80);
}

/** designs: [{ id, html }]. folder(id) says where the pictures go. */
export async function takeShots(designs, folder) {
  const left = new Set(designs);
  const work = async (chrome, queue) => {
    let send = await inTime(openTab(chrome));
    for (let design; (design = queue.shift());) {
      const { id, html } = design, dir = folder(id);
      mkdirSync(dir, { recursive: true });
      try {
        await inTime(shoot(send, dir, html));
        console.log(`Pictures taken: ${id}`);
        left.delete(design);
      } catch (e) {
        for (const name of SHOTS) copyFileSync(PLAIN, join(dir, `${name}.webp`));
        console.log(`${process.env.GITHUB_ACTIONS ? '::warning::' : ''}${id} gets plain pictures: ${e.message}`);
        left.delete(design);
        send = await inTime(openTab(chrome));
      }
    }
  };
  // One Chrome does them all. If a design brings the whole browser down, a new one does the rest.
  while (left.size) {
    const before = left.size, chrome = await openChrome(), queue = [...left];
    const results = await Promise.allSettled(Array.from({ length: Math.min(TABS, before) }, () => work(chrome, queue)));
    await chrome.close();
    if (left.size === before) throw results[0].reason;
  }
}

export const hasShots = dir => SHOTS.every(s => existsSync(join(dir, `${s}.webp`)));

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const { designs } = loadBench(), ids = process.argv.slice(2);
  const unknown = ids.filter(id => !designs.some(d => d.id === id));
  if (unknown.length) { console.error(`No design called ${unknown.join(', ')}.`); process.exit(1); }
  const folder = id => join(ROOT, 'designs', id, 'shots');
  const list = ids.length ? designs.filter(d => ids.includes(d.id)) : designs.filter(d => !hasShots(folder(d.id)));
  if (!list.length) console.log('Every design already has its pictures.');
  await takeShots(list, folder);
}
