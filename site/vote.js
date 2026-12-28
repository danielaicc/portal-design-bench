// Multi-design blind review and voting. Votes stay in this browser until the reviewer reveals and sends them.
(() => {
  const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
  const asked = new URLSearchParams(location.search);
  const version = BENCH.designs.find(d => d.prompt === asked.get('prompt'))?.prompt ?? BENCH.current;
  const pool = BENCH.designs.filter(d => d.prompt === version), byId = new Map(pool.map(d => [d.id, d]));
  const criteria = BENCH.criteria, PAIRS = pool.length * (pool.length - 1) / 2, ROUNDS = Math.min(5, PAIRS);
  const KEY = `portal-design-bench:${version}`, EFFORT_ORDER = ['low', 'light', 'medium', 'high', 'xhigh', 'max'];
  const phone = matchMedia('(max-width: 760px)'), still = matchMedia('(prefers-reduced-motion: reduce)');
  const wait = ms => new Promise(done => setTimeout(done, still.matches ? 0 : ms));
  const el = (tag, props = {}, ...children) => {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(props)) {
      if (k === 'className') node.className = v;
      else if (k === 'textContent') node.textContent = v;
      else if (k === 'attrs') for (const [ak, av] of Object.entries(v)) { if (av !== null && av !== undefined) node.setAttribute(ak, String(av)); }
      else node[k] = v;
    }
    node.append(...children);
    return node;
  };
  const capital = text => text ? text.slice(0, 1).toUpperCase() + text.slice(1) : '–';
  const f2 = n => n == null ? '–' : n.toFixed(2);
  const shuffle = list => {
    const out = [...list];
    const rand = n => {
      if (globalThis.crypto?.getRandomValues) {
        const buf = new Uint32Array(1);
        globalThis.crypto.getRandomValues(buf);
        return buf[0] % n;
      }
      return Math.floor(Math.random() * n);
    };
    for (let i = out.length - 1; i > 0; i--) { const j = rand(i + 1); [out[i], out[j]] = [out[j], out[i]]; }
    return out;
  };
  const queue = (list, seen) => shuffle(list).sort((a, b) => seen(a) - seen(b));
  const freshOrder = () => queue(pool, d => d.reviews).map(d => d.id);
  const unscoredSet = new Set(pool.filter(d => !d.reviews).map(d => d.id));
  const hasFilter = unscoredSet.size > 0 && unscoredSet.size < pool.length;
  const defaultBatch = () => phone.matches ? 2 : 4;
  const maxPins = () => ui.vp < 500 && innerWidth >= 1024 ? 6 : 4;

  // Ballot and UI state (stored together under portal-design-bench:<version>, preserving older saved ballots) --------
  const blankBallot = () => ({ name: '', scores: {}, picks: [], notes: {} });
  const blankUi = () => ({
    mode: 'compare', vp: 1366, filter: hasFilter ? 'unscored' : 'all',
    order: freshOrder(), pins: null, cur: null, revealed: false,
  });
  let ballot = blankBallot(), ui = blankUi(), saveFailed = false;
  try {
    const old = JSON.parse(localStorage.getItem(KEY)) ?? {};
    ballot.name = String(old.name ?? '');
    for (const [id, s] of Object.entries(old.scores ?? {})) {
      if (!byId.has(id) || !s || typeof s !== 'object') continue;
      const clean = { note: String(s.note ?? '').slice(0, Bench.NOTE_MAX) };
      let any = !!clean.note;
      for (const c of criteria) {
        const v = Number(s[c.id]);
        clean[c.id] = Number.isInteger(v) && v >= 1 && v <= 5 ? v : 0;
        if (clean[c.id]) any = true;
      }
      if (any) ballot.scores[id] = clean;
    }
    ballot.picks = (old.picks ?? []).filter(p => p && (p.tie ?? [p.better, p.than]).every(id => byId.has(id)));
    for (const [id, text] of Object.entries(old.notes ?? {})) {
      if (byId.has(id) && typeof text === 'string') ballot.notes[id] = text.slice(0, Bench.NOTE_MAX);
    }
    if (old.ui && typeof old.ui === 'object') {
      if (['compare', 'focus', 'pairs', 'results'].includes(old.ui.mode)) ui.mode = old.ui.mode;
      if ([1366, 1024, 390].includes(+old.ui.vp)) ui.vp = +old.ui.vp;
      if (['unscored', 'all'].includes(old.ui.filter)) ui.filter = hasFilter ? old.ui.filter : 'all';
      if (Array.isArray(old.ui.order)) {
        const kept = [...new Set(old.ui.order.filter(id => byId.has(id)))];
        const missing = queue(pool.filter(d => !kept.includes(d.id)), d => d.reviews).map(d => d.id);
        ui.order = [...kept, ...missing];
      }
      if (Array.isArray(old.ui.pins)) ui.pins = [...new Set(old.ui.pins.filter(id => byId.has(id)))];
      if (typeof old.ui.cur === 'string' && byId.has(old.ui.cur)) ui.cur = old.ui.cur;
      ui.revealed = !!old.ui.revealed;
    }
  } catch { /* No saved state, or storage unavailable. */ }

  let orderIndex = new Map();
  const rebuildIndex = () => { orderIndex = new Map(ui.order.map((id, i) => [id, i])); };
  rebuildIndex();
  const labelOf = id => String((orderIndex.get(id) ?? 0) + 1);
  const visibleIds = () => hasFilter && ui.filter === 'unscored' ? ui.order.filter(id => unscoredSet.has(id)) : ui.order;
  const ensureSelections = (allowEmptyPins = false) => {
    const list = visibleIds();
    if (!list.length) { ui.pins = []; ui.cur = null; return; }
    if (!list.includes(ui.cur)) ui.cur = list[0];
    if (ui.pins === null) ui.pins = list.slice(0, Math.min(defaultBatch(), list.length));
    else {
      ui.pins = ui.pins.filter(id => list.includes(id)).slice(0, maxPins());
      if (!ui.pins.length && !allowEmptyPins) ui.pins = list.slice(0, Math.min(defaultBatch(), list.length));
    }
  };
  ensureSelections(false);

  // URL mode override (?mode=compare | score | focus | pairs | results)
  const askedMode = asked.get('mode');
  if (askedMode === 'pairs') ui.mode = PAIRS ? 'pairs' : 'compare';
  else if (askedMode === 'focus') ui.mode = 'focus';
  else if (askedMode === 'results') ui.mode = 'results';
  else if (askedMode === 'score' || askedMode === 'compare') ui.mode = 'compare';
  if (ui.mode === 'pairs' && !PAIRS) ui.mode = 'compare';

  const save = () => {
    try {
      localStorage.setItem(KEY, JSON.stringify({ ...ballot, ui }));
      saveFailed = false;
    } catch { saveFailed = true; }
  };

  // Score helpers ---------------------------------------------------------------------------------------------------
  const rec = id => ballot.scores[id] ??= { ...Object.fromEntries(criteria.map(c => [c.id, 0])), note: '' };
  const full = id => { const s = ballot.scores[id]; return !!s && criteria.every(c => s[c.id] >= 1 && s[c.id] <= 5); };
  const partial = id => { const s = ballot.scores[id]; return !!s && !full(id) && criteria.some(c => s[c.id] >= 1 && s[c.id] <= 5); };
  const avg = id => {
    const s = ballot.scores[id];
    if (!s) return null;
    const vals = criteria.map(c => s[c.id]).filter(v => v >= 1 && v <= 5);
    return vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
  };
  const fullScores = () => Object.fromEntries(
    Object.entries(ballot.scores)
      .filter(([id]) => byId.has(id) && full(id))
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([id, s]) => [id, { ...Object.fromEntries(criteria.map(c => [c.id, s[c.id]])), note: Bench.cleanNote(s.note) }]),
  );
  const cleanNotes = () => Object.fromEntries(
    Object.entries(ballot.notes)
      .filter(([id, text]) => byId.has(id) && Bench.cleanNote(text))
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([id, text]) => [id, Bench.cleanNote(text)]),
  );
  const designLabel = id => {
    const num = labelOf(id);
    if (!ui.revealed) return `Design ${num}`;
    const d = byId.get(id);
    return `Design ${num} · ${d.model}${d.effort ? ` · ${d.effort}` : ''}`;
  };

  // Status hint -----------------------------------------------------------------------------------------------------
  function hint(message) {
    const list = visibleIds(), done = list.filter(full).length;
    const base = `${done} of ${list.length} scored`
      + (ui.mode === 'compare' ? ` · ${ui.pins.length} shown (max ${maxPins()})` : '')
      + (saveFailed ? ' · browser not saving; copy your votes' : '');
    $('#hint').textContent = message || base;
    if (message) $('#said').textContent = message;
  }

  // Sandboxed srcdoc frame mounting & ResizeObserver viewport scaling -----------------------------------------------
  const frameTokens = new WeakMap();
  const ro = new ResizeObserver(entries => entries.forEach(e => fit(e.target)));
  function fit(view) {
    const frame = view.querySelector('iframe'), size = view.firstElementChild;
    if (!frame || !size) return;
    const W = +ui.vp, vw = view.clientWidth;
    if (!vw) return;
    const s = Math.min(1, vw / W);
    const H = Math.max(W < 500 ? 844 : 760, Math.floor(view.clientHeight / s));
    frame.style.width = `${W}px`;
    frame.style.height = `${H}px`;
    frame.style.transform = `scale(${s})`;
    size.style.width = `${Math.floor(W * s)}px`;
    size.style.height = `${Math.floor(H * s)}px`;
  }
  function mountFrame(view, size, id) {
    const token = Symbol();
    frameTokens.set(view, token);
    size.style.width = '';
    size.style.height = '';
    size.replaceChildren(el('p', { className: 'v-loading', textContent: 'Loading…' }));
    Site.load(id).then(html => {
      if (frameTokens.get(view) !== token || !view.isConnected) return;
      const frame = document.createElement('iframe');
      frame.title = `Design ${labelOf(id)}, live`;
      frame.setAttribute('sandbox', Bench.SANDBOX);
      frame.referrerPolicy = 'no-referrer';
      size.replaceChildren(frame);
      fit(view);
      Bench.startDesign(frame, html);
    }).catch(() => {
      if (frameTokens.get(view) !== token || !view.isConnected) return;
      size.replaceChildren(el('p', { className: 'v-loading', textContent: 'This design didn’t load. Check your connection and reload the page.' }));
    });
  }

  // Compare & Focus panes -------------------------------------------------------------------------------------------
  const mounted = new Map(); // id -> { node, view, size }
  function updateGrid(count) {
    const stage = $('#stage');
    const cols = !count ? 1 : ui.vp < 500 ? (phone.matches ? 1 : count) : (phone.matches ? 1 : Math.min(2, count));
    stage.style.setProperty('--cols', String(cols));
    stage.style.setProperty('--col-min', ui.vp < 500 && !phone.matches && count > 1 ? '240px' : '0px');
    stage.style.setProperty('--row-min', ui.vp < 500 ? '520px' : count > 2 ? '360px' : '440px');
  }
  function buildPane(id) {
    const size = el('div', { className: 'size' });
    const view = el('div', { className: 'view' }, size);
    const title = el('b', {}, designLabel(id));
    if (ui.revealed) {
      const d = byId.get(id);
      title.prepend(el('span', { className: `m ${d.shape} ${d.family}`, attrs: { 'aria-hidden': 'true' } }));
    }
    const replayBtn = el('button', {
      type: 'button', textContent: 'Replay', attrs: { 'aria-label': `Replay Design ${labelOf(id)}` },
      onclick() { mountFrame(view, size, id); },
    });
    const headControls = [title, replayBtn];
    if (ui.mode === 'compare') {
      headControls.push(
        el('button', {
          type: 'button', textContent: 'Focus', attrs: { 'aria-label': `Focus Design ${labelOf(id)}` },
          onclick() { ui.mode = 'focus'; ui.cur = id; draw(); },
        }),
        el('button', {
          type: 'button', className: 'p-close', textContent: '×', attrs: { 'aria-label': `Remove Design ${labelOf(id)} from comparison` },
          onclick() { unpin(id); },
        }),
      );
    } else {
      headControls.push(el('button', {
        type: 'button', textContent: 'Compare',
        onclick() {
          ui.mode = 'compare';
          if (!ui.pins.includes(id)) {
            if (ui.pins.length >= maxPins()) ui.pins = [...ui.pins.slice(0, maxPins() - 1), id];
            else ui.pins = [...ui.pins, id];
          }
          draw();
        },
      }));
    }
    const head = el('div', { className: 'phead' }, ...headControls);

    const sc = el('div', { className: 'score' });
    const currentScore = ballot.scores[id];
    for (const c of criteria) {
      const fs = el('fieldset', {}, el('legend', { textContent: c.name, title: c.ask }));
      for (let n = 1; n <= 5; n++) {
        const b = el('button', {
          type: 'button', textContent: String(n), disabled: ui.revealed,
          attrs: { 'aria-pressed': String((currentScore?.[c.id] ?? 0) === n), 'aria-label': `${c.name} ${n} of 5 for Design ${labelOf(id)}` },
          onclick() {
            if (ui.revealed) return;
            const r = rec(id);
            r[c.id] = r[c.id] === n ? 0 : n;
            if (criteria.every(x => !r[x.id]) && !r.note) delete ballot.scores[id];
            save();
            const val = ballot.scores[id]?.[c.id] ?? 0;
            [...fs.querySelectorAll('button')].forEach((btn, idx) => btn.setAttribute('aria-pressed', String(idx + 1 === val)));
            renderRail(false);
          },
        });
        fs.append(b);
      }
      sc.append(fs);
    }
    const note = el('input', {
      type: 'text', className: 'note-in', maxLength: Bench.NOTE_MAX,
      value: currentScore?.note ?? '', placeholder: ui.revealed ? 'No blind comment' : 'Blind comment', readOnly: ui.revealed,
      attrs: { 'aria-label': `Blind comment for Design ${labelOf(id)}` },
    });
    note.addEventListener('input', () => {
      if (ui.revealed) return;
      const text = note.value.slice(0, Bench.NOTE_MAX);
      if (ballot.scores[id] || text) {
        const r = rec(id);
        r.note = text;
        if (criteria.every(x => !r[x.id]) && !r.note) delete ballot.scores[id];
        save();
      }
    });
    note.addEventListener('blur', () => {
      if (ui.revealed) return;
      const cleaned = Bench.cleanNote(note.value);
      note.value = cleaned;
      if (ballot.scores[id] || cleaned) {
        const r = rec(id);
        r.note = cleaned;
        if (criteria.every(x => !r[x.id]) && !r.note) delete ballot.scores[id];
        save();
      }
    });
    sc.append(note);

    const node = el('article', { className: 'pane' }, head, view, sc);
    ro.observe(view);
    mountFrame(view, size, id);
    mounted.set(id, { node, view, size });
    return node;
  }

  function renderEmptyStage() {
    updateGrid(0);
    const list = visibleIds();
    const msg = !pool.length
      ? el('p', { textContent: 'There’s nothing to vote on yet.' })
      : el('div', { className: 'v-empty' },
        el('p', { textContent: `Pick up to ${maxPins()} design numbers above to compare them side by side.` }),
        el('button', {
          type: 'button', className: 'btn', textContent: 'Show next batch',
          onclick() { ui.pins = list.slice(0, Math.min(defaultBatch(), list.length)); draw(); },
        }),
      );
    $('#stage').replaceChildren(msg);
  }

  function pin(id) {
    if (ui.pins.includes(id)) return;
    if (ui.pins.length >= maxPins()) {
      return hint(`At most ${maxPins()} side by side${ui.vp >= 500 && innerWidth >= 1024 ? ' (up to 6 in Mobile 390)' : ''}. Click a selected number to remove it.`);
    }
    const wasEmpty = ui.pins.length === 0;
    ui.pins = [...ui.pins, id];
    save();
    if (wasEmpty) $('#stage').replaceChildren();
    $('#stage').append(buildPane(id));
    updateGrid(ui.pins.length);
    renderRail();
  }

  function unpin(id) {
    if (!ui.pins.includes(id)) return;
    ui.pins = ui.pins.filter(x => x !== id);
    save();
    const item = mounted.get(id);
    if (item) {
      ro.unobserve(item.view);
      item.node.remove();
      mounted.delete(id);
    }
    if (!ui.pins.length) renderEmptyStage();
    else updateGrid(ui.pins.length);
    renderRail();
  }

  function stepFocus(dir) {
    const list = visibleIds();
    if (list.length < 2) return;
    const i = list.indexOf(ui.cur);
    ui.cur = list[(i + dir + list.length) % list.length];
    draw();
  }

  function stepBatch(dir) {
    const list = visibleIds();
    if (!list.length) return;
    const size = Math.max(1, Math.min(list.length, ui.pins.length > defaultBatch() ? ui.pins.length : defaultBatch()));
    if (list.length <= size) { ui.pins = [...list]; draw(); return; }
    const idxs = ui.pins.map(id => list.indexOf(id)).filter(i => i >= 0).sort((a, b) => a - b);
    let start;
    if (!idxs.length) {
      start = dir > 0 ? 0 : Math.floor((list.length - 1) / size) * size;
    } else if (dir > 0) {
      const next = idxs.at(-1) + 1;
      start = next >= list.length ? 0 : next;
    } else {
      const prev = idxs[0] - size;
      start = idxs[0] === 0 ? Math.floor((list.length - 1) / size) * size : Math.max(0, prev);
    }
    ui.pins = list.slice(start, start + size);
    draw();
  }

  function renderRail(scrollActive = false) {
    const list = visibleIds();
    const filterBox = $('#filter');
    filterBox.hidden = !hasFilter;
    if (hasFilter) {
      const uBtn = filterBox.querySelector('[data-filter="unscored"]'), aBtn = filterBox.querySelector('[data-filter="all"]');
      uBtn.textContent = `Unscored only (${unscoredSet.size})`;
      aBtn.textContent = `All (${pool.length})`;
      Site.press(filterBox, filterBox.querySelector(`[data-filter="${ui.filter}"]`));
    }
    const rail = $('#rail'), scroller = rail.parentElement, prevScroll = scroller.scrollLeft;
    rail.replaceChildren(...list.map(id => {
      const on = ui.mode === 'compare' ? ui.pins.includes(id) : ui.mode === 'focus' && ui.cur === id;
      const cls = full(id) ? 'done' : partial(id) ? 'part' : '';
      const b = el('button', {
        type: 'button', textContent: labelOf(id), className: cls,
        attrs: { 'aria-pressed': String(on), 'aria-label': `${designLabel(id)}${full(id) ? ', scored' : partial(id) ? ', partially scored' : ''}` },
        onclick() {
          if (ui.mode === 'compare') { on ? unpin(id) : pin(id); }
          else { ui.mode = 'focus'; ui.cur = id; draw(); }
        },
      });
      return b;
    }));
    scroller.scrollLeft = prevScroll;
    if (scrollActive) {
      const active = rail.querySelector('[aria-pressed="true"]');
      if (active && scroller.scrollWidth > scroller.clientWidth) active.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    }
    hint();
  }

  // Head-to-head (pairs) mode — preserved pairwise A-vs-B comparison flow -------------------------------------------
  const pairOf = p => p.tie ?? [p.better, p.than], same = (a, b) => [a, b].sort().join(' ');
  const votesOf = d => d.reviews + d.duels + ballot.picks.filter(p => pairOf(p).includes(d.id)).length;
  const scoredPool = pool.filter(d => d.score), poolAvg = scoredPool.reduce((sum, d) => sum + d.score.overall, 0) / (scoredPool.length || 1);
  const gap = (a, b) => Math.abs((a.score?.overall ?? poolAvg) - (b.score?.overall ?? poolAvg)) + (a.score || b.score ? 0 : 1);
  let shownNow = new Set(), round = 0, pair = null, upNext, pairBusy = false, pairSession = 0;
  const pairBox = $('#pair');

  function choosePair() {
    const done = new Set(ballot.picks.map(p => same(...pairOf(p)))), fresh = pool.filter(d => !shownNow.has(d.id));
    const list = queue(fresh.length > 1 ? fresh : pool, votesOf);
    for (const a of list) {
      const rivals = list.filter(b => b !== a && !done.has(same(a.id, b.id)));
      if (!rivals.length) continue;
      const near = rivals.sort((x, y) => gap(a, x) - gap(a, y)).slice(0, 5), b = near[Math.floor(Math.random() * near.length)];
      shownNow.add(a.id).add(b.id);
      return shuffle([a, b]);
    }
    return null;
  }
  function setPairView(v) {
    pairBox.dataset.view = v;
    Site.press($('#view'), $(`#view [data-v="${v}"]`));
    for (const s of ['a', 'b']) $(`#stage-${s}`).classList.toggle('real', v !== 'both');
  }
  function fitPairView() {
    if (phone.matches && pairBox.dataset.view === 'both') setPairView('a');
    if (!phone.matches && pairBox.dataset.view !== 'both') setPairView('both');
  }
  function stepBar(text, filled) {
    const p = $('#step');
    p.textContent = text;
    if (filled && ROUNDS) {
      const bar = document.createElement('i');
      bar.className = 'seg';
      bar.style.setProperty('--n', filled * 5 / ROUNDS);
      p.append(bar);
    }
  }
  function nextPair() {
    if (ui.revealed) {
      $('#pairs-locked').hidden = false;
      $('#pairs-play').hidden = true;
      $('#pairs-done').hidden = false;
      stepBar(`${ballot.picks.length} ${ballot.picks.length === 1 ? 'pick' : 'picks'} saved`, 0);
      return;
    }
    $('#pairs-locked').hidden = true;
    $('#pairs-play').hidden = false;
    pair = upNext === undefined ? choosePair() : upNext;
    if (!pair) {
      ui.mode = 'results';
      draw();
      return;
    }
    round++;
    $('#pairs-ask').textContent = 'Which one is better?';
    $('#how').textContent = `Both are live, so click around.${round === 1 ? ' Open Results whenever you are ready to reveal models and send your votes.' : ''}`;
    stepBar(`Round ${round} of ${ROUNDS}`, round);
    $('#pairs-done').hidden = !pairSession && !ballot.picks.length;
    $('#why').value = '';
    pairBox.classList.remove('over');
    $$('.v-pair .chosen').forEach(f => f.classList.remove('chosen'));
    if (phone.matches) setPairView('a');
    Site.show($('#stage-a'), pair[0].id, 'Design A, live');
    Site.show($('#stage-b'), pair[1].id, 'Design B, live');
    upNext = round < ROUNDS ? choosePair() : undefined;
    upNext?.forEach(d => Site.load(d.id).catch(() => {}));
  }
  $('#view').addEventListener('click', e => { const v = e.target.closest('button')?.dataset.v; if (v) setPairView(v); });
  $('#pair-form').addEventListener('submit', e => e.preventDefault());
  $('#pair-form').addEventListener('click', async e => {
    const choice = e.target.closest('[data-pick]')?.dataset.pick;
    if (!choice || pairBusy || ui.revealed || !pair) return;
    pairBusy = true;
    const [a, b] = pair.map(d => d.id), note = Bench.cleanNote($('#why').value);
    const pick = choice === 'tie' ? { tie: [a, b], note } : choice === 'a' ? { better: a, than: b, note } : { better: b, than: a, note };
    ballot.picks = Bench.mergePicks(ballot.picks, [pick]);
    pairSession++;
    save();
    if (choice !== 'tie') { $(`[data-side="${choice}"]`).classList.add('chosen'); pairBox.classList.add('over'); }
    await wait(420);
    pairBusy = false;
    if (round >= ROUNDS) { ui.mode = 'results'; draw(); return; }
    nextPair();
    $('#v-body').scrollTo({ top: 0 });
    $('#pairs-ask').focus({ preventScroll: true });
    $('#said').textContent = $('#step').textContent;
  });
  $('#pairs-done').addEventListener('click', () => { ui.mode = 'results'; draw(); });

  // Results, Reveal, Model x Effort matrix, and Ballot export -------------------------------------------------------
  const guest = `Guest ${1000 + Math.floor(Math.random() * 9000)}`;
  const countText = (n, one, many) => n ? [`${n} ${n === 1 ? one : many}`] : [];
  const sends = $$('[data-send]');

  function resultIds() {
    const set = new Set(visibleIds());
    for (const id of Object.keys(ballot.scores)) if (byId.has(id)) set.add(id);
    for (const id of Object.keys(ballot.notes)) if (byId.has(id) && Bench.cleanNote(ballot.notes[id])) set.add(id);
    for (const p of ballot.picks) for (const id of pairOf(p)) if (byId.has(id)) set.add(id);
    return ui.order.filter(id => set.has(id));
  }
  const rankedIds = ids => [...ids].sort((a, b) => (avg(b) ?? -1) - (avg(a) ?? -1) || (orderIndex.get(a) ?? 0) - (orderIndex.get(b) ?? 0));

  function updateBallotOutputs() {
    const copyVotesBtn = $('#send-box button[command="--copy"]');
    if (!ui.revealed) {
      $('#send-box').hidden = true;
      $('#text').textContent = '';
      if (copyVotesBtn) copyVotesBtn.disabled = true;
      $('#share').hidden = true;
      for (const a of sends) { a.hidden = true; a.removeAttribute('href'); a.dataset.copy = ''; }
      return;
    }
    const scores = fullScores(), notes = cleanNotes();
    const nScores = Object.keys(scores).length, nPicks = ballot.picks.length, nNotes = Object.keys(notes).length;
    const submittable = nScores + nPicks + nNotes > 0;
    $('#send-box').hidden = false;
    if (copyVotesBtn) copyVotesBtn.disabled = !submittable;
    $('#share').hidden = !navigator.share || !submittable;
    if (!submittable) {
      $('#send-summary').textContent = 'No completed 3-criterion scores, head-to-head picks, or post-reveal notes yet. Add a post-reveal note below or delete browser votes to score blind.';
      $('#send-hint').textContent = '';
      $('#text').textContent = '';
      for (const a of sends) { a.hidden = true; a.removeAttribute('href'); a.dataset.copy = ''; }
      return;
    }
    const parts = [...countText(nScores, 'score', 'scores'), ...countText(nPicks, 'pick', 'picks'), ...countText(nNotes, 'note', 'notes')];
    $('#send-summary').textContent = `Ready to send ${parts.join(', ')}. Scores go into each design’s average, and picks go into its head-to-head record.`;
    const text = Bench.formatBallot({ name: '', scores, picks: ballot.picks, notes });
    const title = `Review: ${parts.join(' and ')}`;
    const link = Site.issueLink('review.yml', { title, review: text }), fits = link.length <= Site.LINK_MAX;
    $('#text').textContent = Bench.formatBallot({ name: ballot.name || guest, scores, picks: ballot.picks, notes });
    for (const a of sends) {
      a.hidden = false;
      a.href = fits ? link : Site.issueLink('review.yml', { title });
      a.dataset.copy = fits ? '' : text;
    }
    $('#send-hint').textContent = fits
      ? 'A GitHub form opens with your votes filled in. Submit it there and they count within a few minutes under your GitHub name.'
      : 'There are too many votes for one URL, so the button copies them. Paste them into the GitHub box that opens and submit.';
  }

  function makeTable(captionId, captionText, heads, rows) {
    const thead = el('thead', {}, el('tr', {}, ...heads.map(([label, cls]) => el('th', { scope: 'col', className: cls || '', textContent: label }))));
    const tbody = el('tbody', {}, ...rows);
    return el('div', { className: 'v-tbl-wrap', attrs: { tabindex: '0', role: 'region', 'aria-labelledby': captionId } },
      el('table', { className: 'v-tbl' }, el('caption', { className: 'sr', id: captionId, textContent: captionText }), thead, tbody),
    );
  }

  function renderMatrix(ids) {
    const box = $('#res-matrix');
    if (!ui.revealed) { box.replaceChildren(); return; }
    const designs = ids.map(id => byId.get(id)).filter(Boolean);
    const models = [...new Set(designs.map(d => d.model))].sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
    const rawEfforts = [...new Set(designs.map(d => d.effort ?? ''))];
    const efforts = rawEfforts.sort((a, b) => {
      if (!a || !b) return (!a) - (!b);
      const ia = EFFORT_ORDER.indexOf(a), ib = EFFORT_ORDER.indexOf(b);
      if (ia >= 0 && ib >= 0) return ia - ib;
      if (ia >= 0 || ib >= 0) return ia >= 0 ? -1 : 1;
      return a.localeCompare(b, 'en', { numeric: true });
    });
    const at = (m, e) => designs.filter(d => d.model === m && (d.effort ?? '') === e);
    const meanIds = list => {
      const vals = list.map(d => avg(d.id)).filter(v => v !== null);
      return vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
    };
    const cellVals = [];
    for (const m of models) for (const e of efforts) { const v = meanIds(at(m, e)); if (v !== null) cellVals.push(v); }
    const best = cellVals.length ? Math.max(...cellVals) : -1;

    const heads = [['Model', ''], ...efforts.map(e => [e ? capital(e) : 'Default', 'n']), ['Model avg', 'n']];
    const rows = [
      ...models.map(m => el('tr', {},
        el('th', { scope: 'row', textContent: m }),
        ...efforts.map(e => {
          const runs = at(m, e), v = meanIds(runs);
          const nums = runs.map(d => labelOf(d.id)).join(', ');
          const win = v !== null && Math.abs(v - best) < 1e-9;
          return el('td', { className: `n${win ? ' win' : ''}`, textContent: runs.length ? `${f2(v)} (${nums})` : '–' });
        }),
        el('td', { className: 'n', textContent: f2(meanIds(designs.filter(d => d.model === m))) }),
      )),
      el('tr', { className: 'v-sum-row' },
        el('th', { scope: 'row', textContent: 'Effort avg' }),
        ...efforts.map(e => el('td', { className: 'n', textContent: f2(meanIds(designs.filter(d => (d.effort ?? '') === e))) })),
        el('td', { className: 'n', textContent: f2(meanIds(designs)) }),
      ),
    ];
    box.replaceChildren(
      el('h3', { className: 'v-subhead', textContent: 'Average score by model and effort' }),
      makeTable('matrix-cap', 'Average blind score by model and effort', heads, rows),
      el('p', { className: 'hint v-note-below', textContent: 'Each cell is a single run (or mean of runs), so treat small gaps as noise.' }),
    );
  }

  function renderPicks() {
    const box = $('#res-picks');
    if (!ballot.picks.length) { box.replaceChildren(); return; }
    const record = d => d.score ? `${d.score.overall.toFixed(2)} avg from ${d.reviews} ${d.reviews === 1 ? 'person' : 'people'}` : d.duels ? `Won ${d.duel.won + d.duel.tied / 2} of ${d.duels} so far` : 'No votes before yours';
    const who = (id, lost) => {
      if (!ui.revealed) return el('div', { className: `who v-blind-who${lost ? ' lost' : ''}` }, el('strong', { textContent: `Design ${labelOf(id)}` }));
      const d = byId.get(id), img = el('img', { src: `shots/${id}-thumb.webp`, width: 288, height: 180, alt: '' });
      const name = el('a', { className: 'name', href: `designs/${id}.html` }, el('span', { className: `m ${d.shape} ${d.family}`, attrs: { 'aria-hidden': 'true' } }), d.name);
      return el('div', { className: `who${lost ? ' lost' : ''}` }, img, el('div', {}, name, el('small', { textContent: record(d) })));
    };
    const items = [...ballot.picks].reverse().map(p => {
      const [a, b] = pairOf(p), li = el('li', {}, who(a, false), el('span', { className: 'verb', textContent: p.tie ? 'tied with' : 'beat' }), who(b, !p.tie));
      if (p.note) li.append(el('p', { className: 'why-said', textContent: `“${p.note}”` }));
      return li;
    });
    box.replaceChildren(
      el('h3', { className: 'v-subhead', textContent: `Head-to-head picks (${ballot.picks.length})` }),
      el('ol', { className: `reveal${ui.revealed ? ' shown' : ''}` }, ...items),
    );
  }

  function renderRankedTable(ids) {
    const box = $('#res-table'), ranked = rankedIds(ids);
    const heads = [
      ['Design', ''],
      ...(ui.revealed ? [['Model', ''], ['Effort', '']] : []),
      ...criteria.map(c => [c.name, 'n']),
      ['Average', 'n'],
      ['Blind comment', ''],
      ...(ui.revealed ? [['Comment after reveal', ''], ['Lines', 'n'], ['Output tokens', 'n']] : []),
    ];
    const rows = ranked.map(id => {
      const d = byId.get(id), s = ballot.scores[id];
      const openBtn = el('button', {
        type: 'button', className: 'v-btn', textContent: labelOf(id),
        attrs: { 'aria-label': `Open Design ${labelOf(id)}` },
        onclick() { ui.mode = 'focus'; ui.cur = id; draw(); },
      });
      const cells = [el('th', { scope: 'row' }, openBtn)];
      if (ui.revealed) {
        const link = el('a', { className: 'v-mod-link', href: `designs/${id}.html` },
          el('span', { className: `m ${d.shape} ${d.family}`, attrs: { 'aria-hidden': 'true' } }),
          d.model + (d.run ? ` (run ${d.run})` : ''),
        );
        cells.push(el('td', {}, link), el('td', { textContent: d.effort ? capital(d.effort) : '–' }));
      }
      for (const c of criteria) cells.push(el('td', { className: 'n', textContent: s?.[c.id] ? String(s[c.id]) : '–' }));
      cells.push(
        el('td', { className: 'n', textContent: f2(avg(id)) }),
        el('td', { textContent: Bench.cleanNote(s?.note) || '–' }),
      );
      if (ui.revealed) {
        const after = el('textarea', {
          maxLength: Bench.NOTE_MAX, value: ballot.notes[id] ?? '', placeholder: 'Optional note after reveal',
          attrs: { 'aria-label': `Comment after reveal for Design ${labelOf(id)}` },
        });
        after.addEventListener('input', () => {
          const text = after.value.slice(0, Bench.NOTE_MAX);
          if (text) ballot.notes[id] = text; else delete ballot.notes[id];
          save();
          updateBallotOutputs();
        });
        after.addEventListener('blur', () => {
          const cleaned = Bench.cleanNote(after.value);
          after.value = cleaned;
          if (cleaned) ballot.notes[id] = cleaned; else delete ballot.notes[id];
          save();
          updateBallotOutputs();
        });
        cells.push(
          el('td', {}, after),
          el('td', { className: 'n', textContent: d.lines ? d.lines.toLocaleString('en-US') : '–' }),
          el('td', { className: 'n', textContent: d.outputTokens ? d.outputTokens.toLocaleString('en-US') : '–' }),
        );
      }
      return el('tr', {}, ...cells);
    });
    box.replaceChildren(
      el('h3', { className: 'v-subhead', textContent: `All designs, ranked (${ranked.length})` }),
      makeTable('ranked-cap', 'All designs ranked by your blind average score', heads, rows),
    );
  }

  function clearResults() {
    $('#res-title').textContent = 'Results, still blind';
    $('#res-sub').textContent = '';
    $('#res-reveal').hidden = false;
    $('#name').value = '';
    $('#res-matrix').replaceChildren();
    $('#res-picks').replaceChildren();
    $('#res-table').replaceChildren();
    updateBallotOutputs();
  }

  function renderResults() {
    const ids = resultIds();
    const partials = ids.filter(partial).length;
    $('#res-title').textContent = ui.revealed ? 'Results, models revealed' : 'Results, still blind';
    let sub = ui.revealed
      ? 'Your blind scores and comments are locked. Your votes don’t count on the leaderboard until you send them.'
      : 'Ranked by your average blind score. Model names stay hidden until you choose Reveal & send.';
    if (ui.revealed && ballot.picks.length) {
      const clear = ballot.picks.filter(p => !p.tie && byId.get(p.better)?.score && byId.get(p.than)?.score && byId.get(p.better).score.overall !== byId.get(p.than).score.overall);
      const agreed = clear.filter(p => byId.get(p.better).score.overall > byId.get(p.than).score.overall).length;
      if (clear.length) sub += ` Your head-to-head pick also has the higher score so far in ${agreed} of ${clear.length} ${clear.length === 1 ? 'pair' : 'pairs'}.`;
    }
    if (partials) {
      sub += ui.revealed
        ? ` (${partials} ${partials === 1 ? 'design has' : 'designs have'} partial scores and won’t be included because blind scores are locked.)`
        : ` (${partials} ${partials === 1 ? 'design has' : 'designs have'} partial scores and won’t be sent until all ${criteria.length} criteria are rated.)`;
    }
    $('#res-sub').textContent = sub;
    $('#res-reveal').hidden = ui.revealed;
    $('#name').value = ballot.name;
    renderMatrix(ids);
    renderPicks();
    renderRankedTable(ids);
    updateBallotOutputs();
  }

  function markdownTable() {
    const cell = s => (Bench.cleanNote(s) || '–').replace(/\|/g, '/');
    const ranked = rankedIds(resultIds());
    const heads = ['Design', ...(ui.revealed ? ['Model', 'Effort'] : []), ...criteria.map(c => c.name), 'Average', 'Blind comment', ...(ui.revealed ? ['After reveal', 'Output tokens'] : [])];
    const lines = [`| ${heads.join(' | ')} |`, `|${heads.map(() => ' --- |').join('')}`];
    for (const id of ranked) {
      const d = byId.get(id), s = ballot.scores[id];
      const cols = [
        labelOf(id),
        ...(ui.revealed ? [d.model, d.effort || '–'] : []),
        ...criteria.map(c => s?.[c.id] ? String(s[c.id]) : '–'),
        f2(avg(id)),
        cell(s?.note),
        ...(ui.revealed ? [cell(ballot.notes[id]), d.outputTokens ? d.outputTokens.toLocaleString('en-US') : '–'] : []),
      ];
      lines.push(`| ${cols.join(' | ')} |`);
    }
    return lines.join('\n');
  }

  async function copyText(text, okMsg) {
    let ok = false;
    try { await navigator.clipboard.writeText(text); ok = true; } catch {
      const area = el('textarea', { value: text });
      document.body.append(area);
      area.select();
      try { ok = document.execCommand('copy'); } catch { ok = false; }
      area.remove();
    }
    hint(ok ? okMsg : 'Couldn’t copy. Select the text instead.');
  }

  function revealModels() {
    if (ui.revealed) { ui.mode = 'results'; draw(); return; }
    const list = visibleIds(), left = list.filter(id => !full(id)).length;
    const msg = (left ? `${left} of ${list.length} ${list.length === 1 ? 'design is' : 'designs are'} not fully scored. ` : '')
      + 'Reveal the models? This locks your blind scores and comments.';
    if (!confirm(msg)) return;
    ui.revealed = true;
    ui.mode = 'results';
    save();
    draw();
  }

  // Main render loop ------------------------------------------------------------------------------------------------
  function draw() {
    save();
    ro.disconnect();
    mounted.clear();
    const isCompare = ui.mode === 'compare', isFocus = ui.mode === 'focus', isPairs = ui.mode === 'pairs', isResults = ui.mode === 'results';
    const isStage = isCompare || isFocus;

    Site.press($('#modes'), $(`#modes [data-mode="${ui.mode}"]`));
    $('#modes [data-mode="pairs"]').hidden = !PAIRS;
    $$('#vps button').forEach(b => { b.setAttribute('aria-pressed', String(+b.dataset.vp === ui.vp)); b.disabled = !isStage; });
    const list = visibleIds();
    $('#prev').textContent = isCompare ? 'Prev batch' : 'Previous';
    $('#next').textContent = isCompare ? 'Next batch' : 'Next';
    $('#prev').disabled = $('#next').disabled = !isStage || list.length < 2;
    $('#replay').disabled = !isStage;
    $('#reveal').hidden = ui.revealed;
    $('#rail-bar').hidden = isPairs;

    $('#stage').hidden = !isStage;
    $('#pairs').hidden = !isPairs;
    $('#results').hidden = !isResults;

    // Tear down inactive mode iframes (and stale unrevealed results DOM) so hidden frames don't keep running or leaking
    if (!isStage) $('#stage').replaceChildren();
    if (!isPairs) { Site.clear($('#stage-a')); Site.clear($('#stage-b')); }
    if (!isResults && !ui.revealed) clearResults();

    if (isStage) {
      const ids = isFocus ? (ui.cur ? [ui.cur] : []) : ui.pins;
      if (!ids.length) renderEmptyStage();
      else {
        updateGrid(ids.length);
        $('#stage').replaceChildren(...ids.map(buildPane));
      }
      renderRail(true);
    } else if (isPairs) {
      round = 0;
      upNext = undefined;
      shownNow = new Set();
      fitPairView();
      nextPair();
    } else if (isResults) {
      renderRail(false);
      renderResults();
      $('#v-body').scrollTo({ top: 0 });
    }
  }

  // Controls & events -----------------------------------------------------------------------------------------------
  $('#modes').addEventListener('click', e => {
    const next = e.target.closest('button')?.dataset.mode;
    if (!next || next === ui.mode) return;
    ui.mode = next;
    if (next === 'compare') ensureSelections(false);
    draw();
  });
  $('#vps').addEventListener('click', e => {
    const vp = +e.target.closest('button')?.dataset.vp;
    if (!vp || vp === ui.vp) return;
    ui.vp = vp;
    if (ui.pins.length > maxPins()) ui.pins = ui.pins.slice(0, maxPins());
    draw();
  });
  $('#filter').addEventListener('click', e => {
    const next = e.target.closest('button')?.dataset.filter;
    if (!next || next === ui.filter) return;
    ui.filter = next;
    ensureSelections(false);
    draw();
  });
  $('#prev').addEventListener('click', () => (ui.mode === 'compare' ? stepBatch(-1) : stepFocus(-1)));
  $('#next').addEventListener('click', () => (ui.mode === 'compare' ? stepBatch(1) : stepFocus(1)));
  $('#replay').addEventListener('click', () => {
    for (const [id, item] of mounted) mountFrame(item.view, item.size, id);
  });
  $('#reveal').addEventListener('click', revealModels);
  $('#res-reveal').addEventListener('click', revealModels);
  $('#copy-md').addEventListener('click', () => copyText(markdownTable(), 'Markdown table copied'));

  for (const a of sends) a.addEventListener('click', () => { if (a.dataset.copy) navigator.clipboard?.writeText(a.dataset.copy).catch(() => {}); });
  $('#name').addEventListener('input', e => { ballot.name = Bench.cleanName(e.target.value); save(); updateBallotOutputs(); });
  if (navigator.share) {
    $('#share').hidden = false;
    $('#share').addEventListener('click', () => navigator.share({ title: 'My votes', text: $('#text').textContent }).catch(() => {}));
  }
  $('#reset').addEventListener('click', () => {
    if (!confirm('Delete your votes from this browser? Votes you already sent stay counted.')) return;
    ballot = blankBallot();
    ui = blankUi();
    rebuildIndex();
    ensureSelections(false);
    pairSession = 0;
    clearResults();
    save();
    draw();
    hint('Browser votes deleted');
  });

  // Smoke test <dialog> progressive-enhancement fallbacks (Modern Web Guidance) -------------------------------------
  const dlg = $('#smoke-dlg');
  dlg.addEventListener('close', () => { dlg.returnValue = ''; });
  if (!('commandForElement' in HTMLButtonElement.prototype)) {
    $('#smoke').addEventListener('click', () => dlg.showModal());
  }
  if (!('closedBy' in HTMLDialogElement.prototype)) {
    const outside = e => {
      const r = dlg.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    let pressedOutside = false;
    dlg.addEventListener('pointerdown', e => { pressedOutside = outside(e); });
    dlg.addEventListener('pointerup', e => { if (pressedOutside && outside(e)) dlg.close(); });
  }

  document.addEventListener('keydown', e => {
    if (ui.mode !== 'focus' || dlg.open || /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
    if (e.key === 'ArrowRight') stepFocus(1);
    else if (e.key === 'ArrowLeft') stepFocus(-1);
  });
  phone.addEventListener('change', () => {
    if (ui.mode === 'pairs') fitPairView();
    else if (ui.mode === 'compare' || ui.mode === 'focus') updateGrid(mounted.size);
  });

  $('#booth').hidden = false;
  draw();
})();
