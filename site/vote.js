// Voting without names. Votes stay in this browser until the person sends them.
(() => {
  const $ = s => document.querySelector(s);
  const asked = new URLSearchParams(location.search), version = BENCH.designs.find(d => d.prompt === asked.get('prompt'))?.prompt ?? BENCH.current;
  const pool = BENCH.designs.filter(d => d.prompt === version), byId = new Map(pool.map(d => [d.id, d])), PAIRS = pool.length * (pool.length - 1) / 2;
  const criteria = BENCH.criteria, ROUNDS = Math.min(5, PAIRS), KEY = `portal-design-bench:${version}`;
  const phone = matchMedia('(max-width: 760px)'), still = matchMedia('(prefers-reduced-motion: reduce)');
  const wait = ms => new Promise(done => setTimeout(done, still.matches ? 0 : ms));

  // The ballot ----------------------------------------------------------------------------------------------------
  const blank = () => ({ name: '', scores: {}, picks: [] });
  let ballot = blank();
  try {
    const old = JSON.parse(localStorage.getItem(KEY)) ?? {};
    ballot.name = String(old.name ?? '');
    for (const [id, s] of Object.entries(old.scores ?? {})) if (byId.has(id) && criteria.every(c => s[c.id] >= 1 && s[c.id] <= 5)) ballot.scores[id] = s;
    ballot.picks = (old.picks ?? []).filter(p => (p.tie ?? [p.better, p.than]).every(id => byId.has(id)));
  } catch { /* No saved votes, or this browser doesn't allow saving. Both are fine. */ }
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(ballot)); } catch { /* Kept in memory only */ } };
  const total = () => ballot.picks.length + Object.keys(ballot.scores).length;

  // What to show next: designs with the fewest votes come first, and equal ones in a random order --------------------
  const pairOf = p => p.tie ?? [p.better, p.than], same = (a, b) => [a, b].sort().join(' ');
  const votes = d => d.reviews + d.duels + ballot.picks.filter(p => pairOf(p).includes(d.id)).length;
  const shuffle = list => {
    for (let i = list.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; }
    return list;
  };
  const queue = (list, seen) => shuffle([...list]).sort((a, b) => seen(a) - seen(b));
  let shownNow = new Set();
  // Close calls tell the most, so a design meets one that did about as well. Without a score it counts as average, and two of those say little about each other.
  const scored = pool.filter(d => d.score), average = scored.reduce((sum, d) => sum + d.score.overall, 0) / (scored.length || 1);
  const gap = (a, b) => Math.abs((a.score?.overall ?? average) - (b.score?.overall ?? average)) + (a.score || b.score ? 0 : 1);
  function choosePair() {
    const done = new Set(ballot.picks.map(p => same(...pairOf(p)))), fresh = pool.filter(d => !shownNow.has(d.id));
    const list = queue(fresh.length > 1 ? fresh : pool, votes);
    for (const a of list) {
      const rivals = list.filter(b => b !== a && !done.has(same(a.id, b.id)));
      if (!rivals.length) continue;
      const near = rivals.sort((x, y) => gap(a, x) - gap(a, y)).slice(0, 5), b = near[Math.floor(Math.random() * near.length)];
      shownNow.add(a.id).add(b.id);
      return shuffle([a, b]);
    }
    return null;
  }

  // Two at a time ---------------------------------------------------------------------------------------------------
  let mode = asked.get('mode') === 'score' || !PAIRS ? 'score' : 'pairs';
  let round = 0, pair = null, upNext, busy = false, session = [];
  const pairBox = $('#pair');
  function view(v) {
    pairBox.dataset.view = v;
    Site.press($('#view'), $(`#view [data-v="${v}"]`));
    for (const s of ['a', 'b']) $(`#stage-${s}`).classList.toggle('real', v !== 'both');
  }
  const fitView = () => {
    $('#stage-one').classList.toggle('real', phone.matches);
    if (phone.matches && pairBox.dataset.view === 'both') view('a');
    if (!phone.matches && pairBox.dataset.view !== 'both') view('both');
  };
  function nextPair() {
    pair = upNext === undefined ? choosePair() : upNext;
    if (!pair) return finish();
    round++;
    $('#ask').textContent = 'Which one is better?';
    $('#how').textContent = `Both are live, so click around.${round === 1 ? ' At the end you see who made them, and can send your votes with GitHub.' : ''}`;
    step(`Round ${round} of ${ROUNDS}`, round);
    $('#why').value = '';
    pairBox.classList.remove('over');
    document.querySelectorAll('.v-pair .chosen').forEach(f => f.classList.remove('chosen'));
    if (phone.matches) view('a');
    Site.show($('#stage-a'), pair[0].id, 'Design A, live');
    Site.show($('#stage-b'), pair[1].id, 'Design B, live');
    upNext = round < ROUNDS ? choosePair() : undefined;
    upNext?.forEach(d => Site.load(d.id).catch(() => {}));
  }
  $('#view').addEventListener('click', e => { const v = e.target.closest('button')?.dataset.v; if (v) view(v); });
  $('#pair-form').addEventListener('submit', e => e.preventDefault());
  $('#pair-form').addEventListener('click', async e => {
    const choice = e.target.closest('[data-pick]')?.dataset.pick;
    if (!choice || busy) return;
    busy = true;
    const [a, b] = pair.map(d => d.id), note = Bench.cleanNote($('#why').value);
    const pick = choice === 'tie' ? { tie: [a, b], note } : choice === 'a' ? { better: a, than: b, note } : { better: b, than: a, note };
    ballot.picks = Bench.mergePicks(ballot.picks, [pick]);
    session.push(pick);
    save();
    if (choice !== 'tie') { $(`[data-side="${choice}"]`).classList.add('chosen'); pairBox.classList.add('over'); }
    await wait(420);
    busy = false;
    if (round >= ROUNDS) return finish();
    nextPair();
    again();
  });

  // One by one ------------------------------------------------------------------------------------------------------
  let one = null;
  const skipped = new Set(), inputs = [...document.querySelectorAll('.blocks input')];
  const blocksOf = input => [...input.previousElementSibling.children];
  function paint(input) {
    const n = +input.value;
    blocksOf(input).forEach((b, i) => { b.classList.toggle('on', i < n); b.classList.toggle('now', i === n - 1); b.classList.remove('may'); });
    input.setAttribute('aria-valuetext', n ? `${n} out of 5` : 'No score yet');
    document.getElementById(`o-${input.name}`).textContent = n ? `${n} of 5` : '';
  }
  for (const input of inputs) {
    const clear = () => blocksOf(input).forEach(b => b.classList.remove('may'));
    input.addEventListener('input', () => { paint(input); if (inputs.every(i => +i.value)) $('#score-err').textContent = ''; });
    input.addEventListener('pointermove', e => {
      if (e.pointerType === 'touch') return;
      const r = input.parentElement.getBoundingClientRect(), n = Math.ceil((e.clientX - r.left) / r.width * 5);
      blocksOf(input).forEach((b, i) => b.classList.toggle('may', i < n && !b.classList.contains('on')));
    });
    for (const type of ['pointerleave', 'pointercancel', 'blur']) input.addEventListener(type, clear);
  }
  function nextOne() {
    const left = pool.filter(d => !ballot.scores[d.id]), next = list => queue(list, d => d.reviews)[0];
    one = next(left.filter(d => !skipped.has(d.id))) ?? next(left);
    if (!one) return finish();
    const done = pool.length - left.length;
    $('#ask').textContent = 'How good is this one?';
    $('#how').textContent = `It’s live, so click around.${session.length ? '' : ' At the end you see who made it, and can send your scores with GitHub.'}`;
    step(`Design ${done + 1} of ${pool.length}`, 0);
    $('#score-form').reset();
    inputs.forEach(i => { i.value = 0; paint(i); });
    $('#score-err').textContent = '';
    Site.show($('#stage-one'), one.id, 'Design to score, live');
  }
  $('#score-form').addEventListener('submit', e => {
    e.preventDefault();
    const missing = inputs.filter(i => !+i.value);
    if (missing.length) {
      $('#score-err').textContent = missing.length === inputs.length ? 'Give each of the three a score from 1 to 5.' : `${missing.map(i => criteria.find(c => c.id === i.name).name).join(' and ')} still ${missing.length > 1 ? 'need' : 'needs'} a score.`;
      return missing[0].focus();
    }
    ballot.scores[one.id] = { ...Object.fromEntries(inputs.map(i => [i.name, +i.value])), note: Bench.cleanNote($('#say').value) };
    session.push({ score: one.id });
    save();
    nextOne();
    if (!$('#booth').hidden) again();
  });
  $('#skip').addEventListener('click', () => { skipped.add(one.id); nextOne(); again(); });

  // Moving between the parts ----------------------------------------------------------------------------------------
  function step(text, filled) {
    const p = $('#step');
    p.textContent = text;
    if (filled) {
      const bar = document.createElement('i');
      bar.className = 'seg';
      bar.style.setProperty('--n', filled * 5 / ROUNDS);
      p.append(bar);
    }
  }
  /** After each vote: back to the top, and tell screen readers where they are. */
  function again() {
    scrollTo({ top: 0 });
    $('#ask').focus({ preventScroll: true });
    $('#said').textContent = $('#step').textContent;
    $('#end').hidden = !session.length;
  }
  function start(next) {
    mode = next;
    round = 0;
    upNext = undefined;
    shownNow = new Set();
    $('#done').hidden = true;
    $('#booth').hidden = false;
    $('#pairs').hidden = mode !== 'pairs';
    $('#single').hidden = mode !== 'score';
    $('#end').hidden = !session.length;
    Site.press($('#mode'), $(`#mode [data-mode="${mode}"]`));
    mode === 'pairs' ? nextPair() : nextOne();
  }
  $('#mode').addEventListener('click', e => { const next = e.target.closest('button')?.dataset.mode; if (next && next !== mode) start(next); });
  $('#finish').addEventListener('click', () => finish());

  // The reveal ------------------------------------------------------------------------------------------------------
  const el = (tag, className, ...children) => { const e = document.createElement(tag); if (className) e.className = className; e.append(...children); return e; };
  const record = d => d.score ? `${d.score.overall.toFixed(2)} average from ${d.reviews} ${d.reviews === 1 ? 'person' : 'people'}` : d.duels ? `Won ${d.duel.won + d.duel.tied / 2} of ${d.duels} so far` : 'No votes before yours';
  let order = 0;
  function who(id, lost) {
    const d = byId.get(id), box = el('div', `who${lost ? ' lost' : ''}`), img = el('img');
    Object.assign(img, { src: `shots/${id}-thumb.webp`, width: 288, height: 180, alt: '' });
    const name = el('a', 'name', el('span', `m ${d.shape} ${d.family}`), d.name);
    name.href = `designs/${id}.html`;
    name.style.setProperty('--i', Math.min(order++, 14));
    box.append(img, el('div', '', name, el('small', '', record(d))));
    return box;
  }
  function finish() {
    if (!total()) { // Nothing left to compare and nothing voted: there is no result to show
      $('#ask').textContent = 'There’s nothing to vote on yet';
      return;
    }
    order = 0;
    const mine = new Set(session.flatMap(s => s.score ?? same(...pairOf(s))));
    const picks = [...ballot.picks].reverse().sort((x, y) => mine.has(same(...pairOf(y))) - mine.has(same(...pairOf(x))));
    const scores = Object.entries(ballot.scores).reverse().sort((x, y) => mine.has(y[0]) - mine.has(x[0]));
    const items = [
      ...picks.map(p => {
        const [a, b] = pairOf(p), li = el('li', '', who(a), el('span', 'verb', p.tie ? 'tied with' : 'beat'), who(b, !p.tie));
        if (p.note) li.append(el('p', 'why-said', `“${p.note}”`));
        return li;
      }),
      ...scores.map(([id, s]) => {
        const li = el('li', 'solo', who(id), el('dl', '', ...criteria.map(c => el('div', '', el('dt', '', c.name), el('dd', '', String(s[c.id]))))));
        if (s.note) li.append(el('p', 'why-said', `“${s.note}”`));
        return li;
      }),
    ];
    const clear = picks.filter(p => !p.tie && byId.get(p.better).score && byId.get(p.than).score && byId.get(p.better).score.overall !== byId.get(p.than).score.overall);
    const agreed = clear.filter(p => byId.get(p.better).score.overall > byId.get(p.than).score.overall).length;
    $('#agree').textContent = clear.length ? `Your pick also has the higher score so far in ${agreed} of ${clear.length} ${clear.length === 1 ? 'pair' : 'pairs'}.` : '';
    $('#reveal').classList.remove('shown');
    $('#reveal').replaceChildren(...items);
    $('#more').textContent = mode === 'pairs' ? 'Compare more' : 'Score another one';
    $('#more').hidden = mode === 'pairs' ? ballot.picks.length >= PAIRS : Object.keys(ballot.scores).length >= pool.length;
    $('#name').value = ballot.name;
    write();
    $('#booth').hidden = true;
    $('#done').hidden = false;
    scrollTo({ top: 0 });
    $('#done-title').focus({ preventScroll: true });
    requestAnimationFrame(() => requestAnimationFrame(() => $('#reveal').classList.add('shown')));
  }

  // Sending ---------------------------------------------------------------------------------------------------------
  // Someone else posts these votes, so without a name they would count as that person's own.
  const sends = document.querySelectorAll('[data-send]'), guest = `Guest ${1000 + Math.floor(Math.random() * 9000)}`;
  const count = (n, one, many) => n ? [`${n} ${n === 1 ? one : many}`] : [];
  function write() {
    const text = Bench.formatBallot({ ...ballot, name: '' }); // on GitHub, the account is the name
    const title = `Review: ${[...count(ballot.picks.length, 'pick', 'picks'), ...count(Object.keys(ballot.scores).length, 'score', 'scores')].join(' and ')}`;
    const full = Site.issueLink('review.yml', { title, review: text }), fits = full.length <= Site.LINK_MAX;
    $('#text').textContent = Bench.formatBallot({ ...ballot, name: ballot.name || guest });
    for (const a of sends) { a.href = fits ? full : Site.issueLink('review.yml', { title }); a.dataset.copy = fits ? '' : text; }
    $('#send-hint').textContent = fits
      ? 'A form opens with your votes filled in. Submit it there and they count within a few minutes, under your GitHub name.'
      : 'There are too many votes for one link, so the button copies them. Paste them into the box that opens and submit.';
  }
  for (const a of sends) a.addEventListener('click', () => { if (a.dataset.copy) navigator.clipboard?.writeText(a.dataset.copy).catch(() => {}); });
  $('#name').addEventListener('input', e => { ballot.name = Bench.cleanName(e.target.value); save(); write(); });
  if (navigator.share) {
    $('#share').hidden = false;
    $('#share').addEventListener('click', () => navigator.share({ title: 'My votes', text: $('#text').textContent }).catch(() => {}));
  }
  $('#more').addEventListener('click', () => { session = []; start(mode); again(); });
  $('#reset').addEventListener('click', () => {
    if (!confirm('Delete your votes from this browser? Votes you already sent stay counted.')) return;
    ballot = blank();
    session = [];
    save();
    start(mode);
    again();
  });

  $('#mode').hidden = !PAIRS;
  phone.addEventListener('change', fitView);
  fitView();
  start(mode);
})();
