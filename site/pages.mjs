// The HTML of every page. Results are written into the pages at build time, so they can be read without scripts.
import { hang, height } from '../lib/wall.mjs';

export const esc = text => String(text ?? '').replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
export const plural = (n, one, many = one + 's') => `${n.toLocaleString('en-US')} ${n === 1 ? one : many}`;
export const day = iso => new Date(iso + 'T12:00:00Z').toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' });
const short = n => Number.isInteger(n) ? String(n) : n.toFixed(1);
const capital = text => text.slice(0, 1).toUpperCase() + text.slice(1);
const place = n => n + (n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th');
const list = items => items.length < 3 ? items.join(' and ') : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`;

const mark = (d, extra = '') => `<span class="m ${d.shape} ${d.family}${extra}" aria-hidden="true"></span>`;
const icon = (name, extra = '') => `<svg class="i${extra}" aria-hidden="true"><use href="#i-${name}"/></svg>`;
const ICONS = {
  out: '<path d="M6 3.5h6.500V10M12.300 3.700 4 12"/>',
  left: '<path d="M10 3 5 8l5 5"/>',
  right: '<path d="m6 3 5 5-5 5"/>',
  copy: '<path d="M5.500 5.500v-3h8v8h-3M2.500 5.500h8v8h-8z"/>',
  check: '<path d="m2.500 8.500 3.500 3.500 7.500-8"/>',
  cross: '<path d="m3.500 3.500 9 9m0-9-9 9"/>',
  note: '<path d="M8 3v6.500M8 11.500v1.750"/>',
};
const sprite = `<svg class="sprite" aria-hidden="true">${Object.entries(ICONS).map(([id, path]) => `<symbol id="i-${id}" viewBox="0 0 16 16">${path}</symbol>`).join('')}</svg>`;

// Designs run in a frame made with srcdoc, which inherits this policy. That is why inline scripts are allowed here.
// frame-src keeps such a frame from navigating anywhere else.
const POLICY = [
  "default-src 'none'", "script-src 'self' 'unsafe-inline'", "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
  'font-src https://fonts.gstatic.com data:', "img-src 'self' data: blob:", 'media-src data: blob:', "connect-src 'self' https://api.github.com",
  'frame-src about:', 'form-action https://github.com',
].join('; ');

export const head = (site, { title, description, up = '', path = '', index = true }) => `<meta charset="utf-8">
<meta http-equiv="Content-Security-Policy" content="${POLICY}">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(title)}</title>
<meta name="description" content="${esc(description)}">
<meta name="referrer" content="strict-origin-when-cross-origin">${index ? '' : '\n<meta name="robots" content="noindex">'}
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(description)}"><meta property="og:type" content="website">
<meta property="og:url" content="${esc(site.url + path)}"><meta property="og:image" content="${esc(site.url)}social.jpg"><meta name="twitter:card" content="summary_large_image">
<meta name="theme-color" content="#e6e6e6" media="(prefers-color-scheme: light)"><meta name="theme-color" content="#171717" media="(prefers-color-scheme: dark)">
<link rel="icon" href="${up}icon.svg" type="image/svg+xml">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Archivo:wdth,wght@62..125,400..700&display=swap">`;

const NAV = [['index.html', 'Designs'], ['vote.html', 'Vote'], ['prompt.html', 'Prompt'], ['add.html', 'Add a design']];

function page(site, { up = '', current, body, scripts = [], footer = true, kind = '', ...meta }) {
  const nav = NAV.map(([href, label]) => `<a href="${up}${href}"${href === current ? ' aria-current="page"' : ''}>${label}</a>`).join('');
  return `<!DOCTYPE html>
<html lang="en">
<head>
${head(site, { up, ...meta })}
<link rel="stylesheet" href="${up}site.css?${site.stamp}">
</head>
<body${kind ? ` class="${kind}"` : ''}>
${sprite}
<a class="skip" href="#main">Skip to the content</a>
<header class="top wrap"><a class="brand" href="${up}index.html">${esc(site.title)}</a><nav aria-label="Main">${nav}<a href="https://github.com/${esc(site.repo)}">GitHub</a></nav></header>
<main id="main">
${body}
</main>${footer ? `
<footer class="foot wrap"><p>Everything here is open: the <a href="https://github.com/${esc(site.repo)}">code, prompt and designs</a>, the <a href="${up}results.json">results as data</a> and <a href="https://github.com/${esc(site.repo)}/issues?q=is%3Aissue">every vote and submission</a>.</p></footer>` : ''}
${scripts.map(s => `<script src="${up}${s}?${site.stamp}"></script>`).join('\n')}
</body>
</html>
`;
}

const bar = n => `<i class="seg" style="--n:${n}"></i>`;
const thumb = (d, up = '') => `<img src="${up}shots/${d.id}-thumb.webp" width="288" height="180" alt="" decoding="async">`;

// Home ---------------------------------------------------------------------------------------------------------------

/** The voting page shows the newest round, unless the link names an older one. */
const voteOn = (prompt, mode) => {
  const ask = [!prompt.current && `prompt=${prompt.id}`, mode && `mode=${mode}`].filter(Boolean);
  return `vote.html${ask.length ? '?' + ask.join('&amp;') : ''}`;
};

const frameItem = (d, by, column) => {
  const hangs = column !== undefined, value = !hangs ? '' : by === 'duel' ? `${Math.round(d.winRate * 100)}%` : d.score[by].toFixed(2);
  return `<li data-id="${d.id}"${hangs ? ` style="--s:${height(d, by)};--col:${column}"` : ''}><a href="designs/${d.id}.html" aria-label="${esc(d.name)}, ${!hangs ? 'not scored yet' : by === 'duel' ? `won ${value} of its picks` : `average ${value}`}">${thumb(d)}<span class="cap">${mark(d)}<span>${esc(d.caption)}</span><b>${value}</b></span></a></li>`;
};

export function home(site, { prompt, prompts, rows, plan, people, news, study }) {
  const scored = rows.filter(d => d.score), duels = rows.some(d => d.duels), compared = rows.some(d => height(d, 'duel') !== null);
  // A new round starts without scores. Until there are some, designs hang by the picks they won, or simply side by side.
  const by = scored.length ? 'overall' : compared ? 'duel' : null;
  const up = rows.filter(d => by && height(d, by) !== null), down = rows.filter(d => !up.includes(d));
  const columns = hang(up.map(d => height(d, by)), plan.reach);
  const best = Math.max(0, ...up.map(d => height(d, by))), votes = people[by === 'duel' ? 'picks' : 'scores'];
  const models = [...new Map(rows.map(d => [d.family, d])).values()].map(d => ({ ...d, label: list([...new Set(rows.filter(r => r.family === d.family).map(r => r.model))]) }));
  const metrics = [...(scored.length ? [['overall', 'Overall'], ...site.criteria.map(c => [c.id, c.name])] : []), ...(compared ? [['duel', 'Head-to-head']] : [])];
  const others = prompts.filter(p => p.id !== prompt.id && p.designs);
  const file = p => p.current ? 'index.html' : `results-${p.id}.html`;

  const table = rows.map(d => {
    const s = d.score, note = d.said[0];
    const cell = c => `<td role="cell" class="sc s-${c.id}" data-l="${esc(c.name)}">${s ? short(s[c.id]) + bar(s[c.id]) : ''}</td>`;
    return `<tr role="row"${s ? '' : ' class="none"'} data-id="${d.id}">
<td role="cell" class="rk">${d.rank ?? '<span class="sr">Not ranked yet</span>'}</td>
<td role="cell" class="th"><a href="designs/${d.id}.html" tabindex="-1" aria-hidden="true">${thumb(d).replace('decoding', 'loading="lazy" decoding')}</a></td>
<th role="rowheader" scope="row" class="md"><a href="designs/${d.id}.html">${mark(d)}<span>${esc(d.model)}${d.run ? ` <span class="run">run ${d.run}</span>` : ''}</span></a></th>
<td role="cell" class="ef">${d.effort ? esc(capital(d.effort)) + (d.isEffort ? '<span class="only-s"> effort</span>' : '') : ''}</td>
${site.criteria.map(cell).join('')}
<td role="cell" class="av">${s ? s.overall.toFixed(2) : ''}</td>
${duels ? `<td role="cell" class="du">${d.duels ? `${d.duel.won + d.duel.tied / 2} of ${d.duels}<span class="only-s"> picks won</span>` : ''}</td>\n` : ''}<td role="cell" class="tk">${d.outputTokens ? d.outputTokens.toLocaleString('en-US') + '<span class="only-s"> tokens</span>' : ''}</td>
<td role="cell" class="cm">${note ? `“${esc(note.text)}” <span class="by">${esc(note.by)}</span>${d.said.length > 1 ? ` <a href="designs/${d.id}.html#notes">${plural(d.said.length - 1, 'more note')}</a>` : ''}` : s ? '' : `<a href="${voteOn(prompt, 'score')}">Not scored yet. Be the first</a>`}</td></tr>`;
  }).join('\n');
  const th = (label, key, sort = '') => key ? `<th role="columnheader" scope="col"${sort && ` aria-sort="${sort}"`}><button type="button" data-k="${key}">${label}</button></th>` : `<th role="columnheader" scope="col" class="pt0">${label}</th>`;

  return page(site, {
    title: prompt.current ? site.title : `Prompt ${prompt.id} · ${site.title}`, path: prompt.current ? '' : file(prompt), current: prompt.current ? 'index.html' : '',
    description: `One portal prompt, ${rows.length} AI-made designs and blind votes. Look around, pick your favorites or add your own.`,
    scripts: ['data.js', 'bench.js', 'common.js', 'home.js'],
    body: `<section class="hero wrap">
<h1>The same portal, designed ${rows.length === 1 ? 'once' : `${rows.length} times`}</h1>
<div class="intro"><p>One prompt went to different AI models, at different effort settings. ${!by ? (duels ? 'There aren’t enough votes to rank them yet.' : 'Nobody has voted on them yet.') : `${by === 'duel'
    ? '<span class="hung">The higher a design hangs, the more often it was picked by</span><span class="listed">The most picked ones come first, by</span>'
    : '<span class="hung">The higher a design hangs, the better it scored with</span><span class="listed">The best scores come first, from</span>'} people who didn’t know who made it (${plural(votes, 'person', 'people')} so far).`} Open any of them to try it.${others.length ? ` This is prompt ${prompt.id}. See ${list(others.map(p => `<a href="${file(p)}">${p.id}</a>`))} too.` : ''}</p>
<p class="acts"><a class="btn" href="${voteOn(prompt)}">Vote blind</a><a class="btn line" href="add.html">Add a design</a></p></div>
</section>

<section class="wallbox wrap" aria-label="All designs by score">
<div class="bar">${metrics.length > 1 ? `<div class="pick" id="by" role="group" aria-label="Hang the designs by">${metrics.map(([id, label], i) => `<button type="button" data-m="${id}" aria-pressed="${!i}">${esc(label)}</button>`).join('')}</div>` : ''}
<div class="key" id="key" role="group" aria-label="Highlight a model">${models.map(d => `<button type="button" data-f="${d.family}" aria-pressed="false">${mark(d)}${esc(d.label)}</button>`).join('')}</div></div>
<p class="sr" role="status" id="said"></p>
<div class="wall${by ? '' : ' fresh'}" style="--cols:${plan.columns};--reach:${plan.reach}${compared ? ';--scale:60px' : ''}">
<div class="rails" aria-hidden="true">${[5, 4, 3, 2, 1].map(n => `<i style="--s:${n}"><b data-n="${n}">${by === 'duel' ? `${(n - 1) * 25}%` : n}</b></i>`).join('')}<p id="top"${by === 'duel' || best >= 4.67 ? ' hidden' : ''}>No 5s yet</p></div>
<ol class="frames" id="hang">${up.map((d, i) => frameItem(d, by, columns[i])).join('\n')}</ol>
<div class="tray" id="tray-box"${down.length ? '' : ' hidden'}><p><b id="tray-title">${by === 'duel' ? 'Not compared enough yet' : 'Not scored yet'}</b> <a href="${voteOn(prompt, by === 'duel' ? '' : 'score')}">${by === 'duel' ? 'Compare two designs' : 'Your score could be the first'}</a></p><ol class="frames" id="tray">${down.map(d => frameItem(d)).join('\n')}</ol></div>
</div>
<div class="peek" id="peek" hidden></div>
</section>

<section class="sec wrap" id="scores">
<div class="headr"><h2>${scored.length ? 'Every score so far' : 'Every design so far'}</h2><p>${!scored.length ? 'There are no scores yet.' : `${scored.length} of ${plural(rows.length, 'design')} ${scored.length === 1 ? 'has' : 'have'} blind scores, from ${plural(people.scores, 'person', 'people')}.`} The average is the mean of ${list(site.criteria.map(c => c.name === 'UX' ? 'UX' : c.name.toLowerCase()))}, and equal averages share a rank.${duels ? ' Head-to-head counts the picks a design won, with a tie as half.' : ''}</p></div>
<div class="sortsel"><label for="ss">Sort by</label><select id="ss"><option value="overall">Average</option>${site.criteria.map(c => `<option value="${c.id}">${esc(c.name)}</option>`).join('')}${duels ? `<option value="duel"${by === 'duel' ? ' selected' : ''}>Head-to-head</option>` : ''}<option value="tokens">Output tokens</option><option value="model">Model</option><option value="effort">Effort</option></select></div>
<table id="rank" role="table"><caption class="sr">All designs with model, effort, scores, output tokens and the latest note</caption>
<thead role="rowgroup"><tr role="row">${th('Rank')}${th('Design')}${th('Model', 'model')}${th('Effort', 'effort')}${site.criteria.map(c => th(esc(c.name), c.id)).join('')}${th('Average', 'overall', by === 'duel' ? '' : 'descending')}${duels ? th('Head-to-head', 'duel', by === 'duel' ? 'descending' : '') : ''}${th('Output tokens', 'tokens')}${th('Latest note')}</tr></thead>
<tbody role="rowgroup">
${table}
</tbody></table>
</section>
${study ? `
<section class="sec wrap study"><a class="pics" href="${study.href}" tabindex="-1" aria-hidden="true">${study.designs.map(id => `<img src="shots/${id}-card.webp" width="960" height="600" loading="lazy" decoding="async" alt="">`).join('')}</a>
<div><h2>${esc(study.title)}</h2><p>${esc(study.text)}</p><p><a class="go" href="${study.href}">Read the case study</a></p></div></section>
` : ''}
<section class="sec wrap two">
<div><h2>Take part</h2>
<dl class="ways"><div><dt><a href="vote.html">Vote</a></dt><dd>Compare up to four designs side by side, review one at a time, or pick head-to-head. Names stay hidden until you reveal.</dd></div>
<div><dt><a href="add.html">Add a design</a></dt><dd>Run the prompt in any AI tool and send in the HTML it makes.</dd></div>
<div><dt><a href="prompt.html">Improve the prompt</a></dt><dd>It has versions, so a tweak can be tested against the one before it.</dd></div></dl></div>
<div><h2>What’s new</h2><ol class="news">${news.map(n => `<li><time datetime="${esc(n.date)}">${day(n.date).replace(/, \d{4}$/, '')}</time><span>${n.html}</span></li>`).join('')}</ol></div>
</section>`,
  });
}

// One design ---------------------------------------------------------------------------------------------------------

export function design(site, d, { previous, next, ranked, prompt }) {
  const s = d.score;
  const facts = [
    ['Model', esc(d.model)], d.effort && [d.isEffort ? 'Effort' : 'Setting', esc(capital(d.effort))], d.madeWith && ['Made with', esc(d.madeWith)],
    d.outputTokens && ['Output', `${d.outputTokens.toLocaleString('en-US')} tokens`], ['Prompt', `<a href="../prompt.html#${d.prompt}">${d.prompt}</a>`],
    ['Length', `${plural(d.lines, 'line')} of HTML`], d.made && ['Made', esc(day(d.made))],
    d.addedBy && ['Added by', `<a href="https://github.com/${esc(d.addedBy)}">${esc(d.credit || d.addedBy)}</a>${d.issue ? ` in <a href="https://github.com/${esc(site.repo)}/issues/${esc(d.issue)}">#${esc(d.issue)}</a>` : ''}`],
  ].filter(Boolean);
  return page(site, {
    up: '../', path: `designs/${d.id}.html`, title: `${d.name} · ${site.title}`, kind: 'player', footer: false,
    description: s ? `A company portal by ${d.name}. Blind average ${s.overall.toFixed(2)} out of 5.` : `A company portal by ${d.name}. Not scored yet.`,
    scripts: ['data.js', 'bench.js', 'common.js', `designs/${d.id}.js`, 'design.js'],
    body: `<div class="p-bar wrap"><h1>${mark(d)}${esc(d.name)}</h1>
<div class="pick" id="width" role="group" aria-label="Screen size"><button type="button" data-w="wide" aria-pressed="true">Desktop</button><button type="button" data-w="phone" aria-pressed="false">Phone</button></div>
<div class="p-nav">${previous ? `<a class="btn line" href="${previous.id}.html">${icon('left')}Previous</a>` : ''}${next ? `<a class="btn line" href="${next.id}.html">Next${icon('right')}</a>` : ''}</div></div>
<div class="p-main">
<div class="p-stage" id="stage" data-id="${d.id}"><img src="../shots/${d.id}-card.webp" width="960" height="600" alt=""><noscript><p>Turn on JavaScript to try this design live.</p></noscript></div>
<aside class="p-side" aria-label="Scores and notes">
${s ? `<div class="p-sc"><p class="p-avg"><b>${s.overall.toFixed(2)}</b>${d.shared ? `Tied for ${place(d.rank)}` : place(d.rank)} of ${ranked}</p><dl>${site.criteria.map(c => `<div><dt>${esc(c.name)}</dt><dd>${short(s[c.id])}</dd>${bar(s[c.id])}</div>`).join('')}</dl></div>
<p class="p-by">From ${plural(d.reviews, 'blind review')}${d.duels ? `. Won ${d.duel.won} of ${plural(d.duels, 'head-to-head pick')}${d.duel.tied ? `, tied ${d.duel.tied}` : ''}` : ''}.</p>` : `<p class="p-none">Not scored yet. <a href="../${voteOn(prompt, 'score')}">Your score could be the first.</a></p>`}
<h2 id="notes">Notes</h2>
${d.said.length ? `<ul class="said">${d.said.map(n => `<li><q>${esc(n.text)}</q><span>${n.github ? `<a href="https://github.com/${esc(n.github)}">${esc(n.by)}</a>` : esc(n.by)}, ${day(n.date)}${n.blind ? '' : ', not blind'}</span></li>`).join('')}</ul>` : '<p class="p-none">Nobody has left a note yet.</p>'}
<form id="note-form" class="note"><label for="note">Leave a note</label><textarea id="note" name="note" rows="3" maxlength="240" required></textarea><button class="btn" type="submit">Send with GitHub${icon('out')}</button><p class="hint">You’ve seen the name, so a note doesn’t change the rank. <a href="../${voteOn(prompt)}">Vote blind</a> for that.</p></form>
<h2>Details</h2>
<dl class="facts">${facts.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>
<p><a class="go" href="https://github.com/${esc(site.repo)}/blob/main/designs/${d.id}/design.html">See its code</a></p>
</aside></div>`,
  });
}

// Vote ---------------------------------------------------------------------------------------------------------------

export const vote = site => page(site, {
  title: `Vote · ${site.title}`, path: 'vote.html', current: 'vote.html', kind: 'voting', footer: false,
  description: 'Compare and score live designs side by side without names, then reveal who made them and send your votes.',
  scripts: ['data.js', 'bench.js', 'common.js', 'vote.js'],
  body: `<noscript><p class="wrap lead">Voting needs JavaScript. You can still <a href="index.html">look at every design</a>.</p></noscript>
<p class="sr" role="status" id="said"></p>
<div class="v-app" id="booth" hidden>
<div class="v-bar" role="toolbar" aria-label="Review controls">
<h1 class="v-title" id="ask" tabindex="-1">Blind review</h1>
<div class="pick v-pick" id="modes" role="group" aria-label="Review mode"><button type="button" data-mode="compare" aria-pressed="true">Compare</button><button type="button" data-mode="focus" aria-pressed="false">One at a time</button><button type="button" data-mode="pairs" aria-pressed="false">Head-to-head</button><button type="button" data-mode="results" aria-pressed="false">Results</button></div>
<div class="pick v-pick" id="vps" role="group" aria-label="Viewport size"><button type="button" data-vp="1366" aria-pressed="true">Desktop 1366</button><button type="button" data-vp="1024" aria-pressed="false">Laptop 1024</button><button type="button" data-vp="390" aria-pressed="false">Mobile 390</button></div>
<div class="v-grp"><button class="v-btn" type="button" id="prev">Prev batch</button><button class="v-btn" type="button" id="next">Next batch</button><button class="v-btn" type="button" id="replay">Replay entrance</button></div>
<div class="v-grp v-push"><button class="v-btn" type="button" id="smoke" command="show-modal" commandfor="smoke-dlg">Smoke test</button><button class="v-btn v-primary" type="button" id="reveal">Reveal &amp; send</button></div>
</div>

<div class="v-rail" id="rail-bar">
<div class="pick v-pick v-filter" id="filter" role="group" aria-label="Filter designs"><button type="button" data-filter="unscored" aria-pressed="true">Unscored only</button><button type="button" data-filter="all" aria-pressed="false">All</button></div>
<nav class="v-nums" aria-label="Blind designs"><span id="rail" class="v-grp"></span></nav>
<span class="v-hint" id="hint" role="status"></span>
</div>

<div class="v-body" id="v-body">
<section id="stage" class="v-stage" aria-label="Designs under review"></section>

<section id="pairs" class="wrap v-pairs-wrap" aria-labelledby="pairs-ask" hidden>
<div class="v-head"><div><h2 id="pairs-ask" tabindex="-1">Which one is better?</h2><p id="how"></p></div>
<div class="v-tools"><p class="v-step" id="step"></p><button class="v-btn" type="button" id="pairs-done" hidden>See results</button></div></div>
<p class="v-locked-msg" id="pairs-locked" hidden>Models are already revealed in this browser. Open Results to send your votes, or delete your browser votes to start a new blind session.</p>
<div id="pairs-play">
<div class="pick v-view" id="view" role="group" aria-label="Show"><button type="button" data-v="both" aria-pressed="true">Side by side</button><button type="button" data-v="a" aria-pressed="false">Design A</button><button type="button" data-v="b" aria-pressed="false">Design B</button></div>
<div class="v-pair" id="pair" data-view="both"><figure data-side="a"><div class="stage" id="stage-a"></div><figcaption>A</figcaption></figure><figure data-side="b"><div class="stage" id="stage-b"></div><figcaption>B</figcaption></figure></div>
<form id="pair-form"><div class="field why"><label for="why">Why? <span>Optional</span></label><input id="why" name="why" maxlength="240" autocomplete="off" enterkeyhint="done"></div>
<div class="v-acts"><button class="btn" type="button" data-pick="a">A is better</button><button class="btn line" type="button" data-pick="tie">Too close to call</button><button class="btn" type="button" data-pick="b">B is better</button></div></form>
</div>
</section>

<section id="results" class="v-results" aria-labelledby="res-title" hidden>
<div class="v-res-head"><div><h2 id="res-title" tabindex="-1">Results, still blind</h2><p id="res-sub"></p></div>
<div class="acts" id="res-acts"><button class="btn" type="button" id="res-reveal">Reveal &amp; send</button><a class="btn" data-send target="_blank" rel="noopener" hidden>Send with GitHub${icon('out')}</a><button class="btn line" type="button" id="copy-md">Copy Markdown table</button></div></div>

<section class="send v-send" id="send-box" aria-labelledby="send-title" hidden>
<div><h3 id="send-title">Send your votes</h3><p id="send-summary"></p>
<p class="acts"><a class="btn" id="send" data-send target="_blank" rel="noopener">Send with GitHub${icon('out')}</a></p>
<p class="hint" id="send-hint"></p></div>
<div><h3>No GitHub account?</h3><p>Copy your votes and send them to whoever gave you this link. They can post them for you. Or sign up, it’s free.</p>
<div class="field"><label for="name">Your name, shown with your votes <span>Optional</span></label><input id="name" name="name" maxlength="40" autocomplete="name"></div>
<p class="acts"><span class="copy"><button class="btn line" type="button" command="--copy" commandfor="text">${icon('copy', ' a')}${icon('check', ' b')}Copy my votes</button><span class="tip" role="status"></span></span><button class="btn line" type="button" id="share" hidden>Share</button></p>
<details><summary>See the text</summary><pre id="text" tabindex="0"></pre></details></div>
</section>

<div id="res-matrix"></div>
<div id="res-picks"></div>
<div id="res-table"></div>
<p class="v-end"><button class="link" type="button" id="reset">Delete my votes from this browser</button></p>
</section>
</div>
</div>

<dialog class="v-dlg" id="smoke-dlg" closedby="any" aria-labelledby="smoke-title">
<h1 id="smoke-title">30-second smoke test</h1>
<ol>
<li>Replay the entrance: staggered, with no flash or jitter.</li>
<li>Switch between Home, Approvals and People &amp; Hub.</li>
<li>On Home, Review Pending should open Approvals filtered to Pending.</li>
<li>Search Approvals for “Denver” or “REQ-202”.</li>
<li>Approve a pending item. The tab count, nav badge and Home KPI should go from 3 to 2, and Undo should restore 3.</li>
<li>Open a drawer, then close it with Esc and by clicking the backdrop.</li>
<li>Filter People by Engineering, send a ping, and click a self-service tile.</li>
</ol>
<form method="dialog"><button class="btn" value="close" autofocus>Close</button></form>
</dialog>`,
});

// Prompt -------------------------------------------------------------------------------------------------------------

export function prompt(site, { prompts, comparisons }) {
  const now = prompts.find(p => p.current);
  return page(site, {
    title: `The prompt · ${site.title}`, path: 'prompt.html', current: 'prompt.html',
    description: 'The exact prompt every design was made from, with every version and what changed.',
    scripts: ['data.js', 'bench.js', 'common.js', 'prompt.js'],
    body: `<section class="hero wrap"><h1>One prompt, word for word</h1>
<div class="intro"><p>Every model gets exactly this text. Any change to it becomes a new version, so designs are only ranked against others made from the same words.</p></div></section>
<section class="wrap prompts">
${prompts.length > 1 ? `<div class="pick" id="versions" role="group" aria-label="Prompt version">${prompts.map(p => `<button type="button" data-p="${p.id}" aria-pressed="${p === now}">${p.id}${p.released ? '' : ' draft'}</button>`).join('')}</div>` : ''}
${prompts.map(p => `<article class="version" id="${p.id}"${p === now ? '' : ' hidden'}>
<div class="v-side"><h2>Prompt ${p.id}</h2><p>${esc(p.summary)}</p>
<dl class="facts"><div><dt>${p.released ? 'Released' : 'Status'}</dt><dd>${p.released ? day(p.released) : 'Draft, still changing'}</dd></div><div><dt>Designs</dt><dd>${p.designs}</dd></div><div><dt>Reviewers</dt><dd>${p.reviewers}</dd></div>${p.basedOn ? `<div><dt>Based on</dt><dd>${esc(p.basedOn)}</dd></div>` : ''}</dl>
${p.changes.length ? `<h3>What changed</h3><ul class="plain">${p.changes.map(c => `<li>${esc(c)}</li>`).join('')}</ul>` : ''}
<p class="acts"><span class="copy"><button class="btn" type="button" command="--copy" commandfor="text-${p.id}">${icon('copy', ' a')}${icon('check', ' b')}Copy the prompt</button><span class="tip" role="status"></span></span></p>
<p class="stack"><a class="go" href="prompts/${p.id}.txt">Plain text</a><a class="go" href="https://github.com/${esc(site.repo)}/issues/new?template=prompt.yml&amp;version=${p.id}">Suggest a change</a>${p.released ? '<a class="go" href="add.html">Add a design made from it</a>' : ''}</p></div>
<div class="v-text">${p.basedOn ? `<label class="tick"><input type="checkbox" data-diff="${p.id}" data-from="${p.basedOn}"> Show what changed since ${p.basedOn}</label>` : ''}<pre id="text-${p.id}" tabindex="0">${esc(p.text)}</pre>${p.basedOn ? `<pre class="diff" id="diff-${p.id}" tabindex="0" hidden></pre>` : ''}</div>
</article>`).join('\n')}
</section>
<section class="sec wrap"><div class="headr"><h2>Did a change help?</h2><p>${comparisons.length ? 'The same model at the same setting, scored blind on both versions.' : 'There’s one version so far. Once the same models have been scored on a second one, this shows how each of them moved.'}</p></div>
${comparisons.map(c => `<h3>${c.from} to ${c.to}: ${c.mean > 0 ? 'up' : c.mean < 0 ? 'down' : 'no change'}${c.mean ? ` ${Math.abs(c.mean).toFixed(2)} on average` : ' on average'}</h3>
<table class="moves"><thead><tr><th scope="col">Model</th><th scope="col">${c.from}</th><th scope="col">${c.to}</th><th scope="col">Change</th></tr></thead><tbody>${c.pairs.map(p => `<tr><th scope="row">${mark(p)}${esc(p.name)}</th><td>${p.before.toFixed(2)}</td><td>${p.after.toFixed(2)}</td><td>${p.after - p.before > 0 ? '+' : p.after - p.before < 0 ? '−' : ''}${Math.abs(p.after - p.before).toFixed(2)}</td></tr>`).join('')}</tbody></table>`).join('\n')}
</section>`,
  });
}

// Add a design -------------------------------------------------------------------------------------------------------

export const add = (site, { prompts, models }) => page(site, {
  title: `Add a design · ${site.title}`, path: 'add.html', current: 'add.html',
  description: 'Run the prompt in any AI tool, check the HTML here and send it in.',
  scripts: ['data.js', 'bench.js', 'common.js', 'add.js'],
  body: `<section class="hero wrap" id="intro"><h1>Add a design</h1>
<div class="intro"><p>Give the prompt to any AI tool, exactly as it is, and take its first answer. Then drop the HTML here to check it and send it in.</p>
<p class="acts"><span class="copy"><button class="btn line" type="button" command="--copy" commandfor="prompt-text">${icon('copy', ' a')}${icon('check', ' b')}Copy the prompt</button><span class="tip" role="status"></span></span></p><pre id="prompt-text" hidden>${esc(prompts.find(p => p.current).text)}</pre></div></section>
<noscript><p class="wrap lead">Checking a design needs JavaScript. You can also <a href="https://github.com/${esc(site.repo)}/issues/new?template=design.yml">send it on GitHub</a>.</p></noscript>
<section class="wrap adder">
<div class="a-in"><div class="drop" id="drop"><label for="html">Your HTML</label><textarea id="html" name="html" rows="9" spellcheck="false" autocomplete="off" placeholder="Paste it here, or drop the file"></textarea><p><label class="btn line file">Choose a file<input type="file" id="file" accept=".html,.htm,text/html" class="sr"></label></p></div>
<div id="result" hidden><h2 id="verdict" tabindex="-1"></h2><ul class="checks" id="checks"></ul></div></div>
<div class="a-out"><div class="stage" id="stage-new"><p>Your design shows up here, live.</p></div>
<form id="add-form" novalidate hidden><h2>Who made it?</h2>
<div class="grid"><div class="field"><label for="model">Model</label><input id="model" name="model" required maxlength="40" list="models" placeholder="Opus 5.6" autocomplete="off"><datalist id="models">${models.map(m => `<option value="${esc(m)}">`).join('')}</datalist><p class="err" id="model-err"></p></div>
<div class="field"><label for="effort">Effort or setting <span>Optional</span></label><input id="effort" name="effort" maxlength="30" placeholder="high" autocomplete="off"></div>
<div class="field"><label for="tool">Made with <span>Optional</span></label><input id="tool" name="tool" maxlength="40" placeholder="Claude Code" autocomplete="off"></div>
<div class="field"><label for="tokens">Output tokens <span>Optional</span></label><input id="tokens" name="tokens" inputmode="numeric" pattern="[0-9 ,.]*" maxlength="12" autocomplete="off"></div>
${prompts.filter(p => p.released).length > 1 ? `<div class="field"><label for="version">Prompt version</label><select id="version" name="version">${prompts.filter(p => p.released).reverse().map(p => `<option${p.current ? ' selected' : ''}>${p.id}</option>`).join('')}</select></div>` : ''}</div>
<button class="btn" type="submit">Copy the HTML and open GitHub${icon('out')}</button>
<p class="hint" id="add-hint">GitHub opens with these details filled in. Paste the HTML into the last box and submit. The design goes up once a maintainer accepts it.</p></form></div>
</section>`,
});

export const missing = site => page(site, {
  title: `Page not found · ${site.title}`, path: '404.html', description: 'There is nothing at this address.', index: false,
  body: `<section class="hero wrap"><h1>There’s nothing here</h1><div class="intro"><p>The link may be old, or the design was taken down.</p><p class="acts"><a class="btn" href="index.html">See all designs</a></p></div></section>`,
}).replaceAll(/(href|src)="(?!https?:|#|data:)/g, `$1="${new URL(site.url).pathname}`);
