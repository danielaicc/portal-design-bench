// Home: re-hanging the wall, highlighting a model, a closer look on hover, and sorting the table.
(() => {
  const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
  const designs = new Map(BENCH.designs.map((d, i) => [d.id, { ...d, place: i }]));
  const of = el => designs.get(el.dataset.id);
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const move = Object.hasOwn(Element.prototype, 'moveBefore') ? (box, el) => box.moveBefore(el, null) : (box, el) => box.append(el);

  // The wall
  const wall = $('.wall'), frames = $$('.frames li'), reach = +wall.style.getPropertyValue('--reach');
  const value = Bench.height, ask = $('#tray-box p a');
  const text = (d, by) => by === 'duel' ? `${Math.round(d.winRate * 100)}%` : by === 'overall' || !Number.isInteger(d.score[by]) ? d.score[by].toFixed(2) : String(d.score[by]);

  function hangBy(by, name) {
    const before = new Map(frames.map(li => [li, li.getBoundingClientRect()]));
    for (const li of frames) li.getAnimations().forEach(a => a.cancel());
    const up = frames.filter(li => value(of(li), by) !== null).sort((a, b) => value(of(b), by) - value(of(a), by) || of(a).place - of(b).place);
    const down = frames.filter(li => value(of(li), by) === null).sort((a, b) => of(a).place - of(b).place);
    const columns = Bench.hang(up.map(li => value(of(li), by)), reach);
    up.forEach((li, i) => {
      const d = of(li);
      li.style.setProperty('--s', value(d, by));
      li.style.setProperty('--col', columns[i]);
      li.querySelector('b').textContent = text(d, by);
      li.firstElementChild.setAttribute('aria-label', `${d.name}, ${name.toLowerCase()} ${text(d, by)}`);
      move($('#hang'), li);
    });
    down.forEach(li => {
      li.removeAttribute('style');
      li.querySelector('b').textContent = '';
      move($('#tray'), li);
    });
    $('#tray-box').hidden = !down.length;
    $('#tray-title').textContent = by === 'duel' ? 'Not compared enough yet' : 'Not scored yet';
    const link = new URL(ask.href);
    by === 'duel' ? link.searchParams.delete('mode') : link.searchParams.set('mode', 'score');
    Object.assign(ask, { textContent: by === 'duel' ? 'Compare two designs' : 'Your score could be the first', href: link.href });
    $$('.rails b').forEach(b => { b.textContent = by === 'duel' ? `${(b.dataset.n - 1) * 25}%` : b.dataset.n; });
    $('#top').hidden = by === 'duel' || Math.max(0, ...up.map(li => value(of(li), by))) >= 4.67;
    $('#said').textContent = `Hung by ${name.toLowerCase()}, best first. ${up.length} designs.`;
    if (still.matches) return;
    [...up, ...down].forEach((li, i) => {
      const a = before.get(li), b = li.getBoundingClientRect(), x = a.left - b.left, y = a.top - b.top;
      if (x || y) li.animate([{ transform: `translate(${x}px, ${y}px)` }, { transform: 'none' }], { duration: 760, delay: i * 16, easing: 'cubic-bezier(.22, 1, .36, 1)', fill: 'backwards' });
    });
  }
  $('#by')?.addEventListener('click', e => {
    const button = e.target.closest('button');
    if (!button || button.getAttribute('aria-pressed') === 'true') return;
    Site.press($('#by'), button);
    close();
    hangBy(button.dataset.m, button.textContent);
  });

  // Highlight one model
  $('#key').addEventListener('click', e => {
    const button = e.target.closest('button');
    if (!button) return;
    const on = button.getAttribute('aria-pressed') !== 'true';
    Site.press($('#key'), on ? button : null);
    wall.classList.toggle('dim', on);
    frames.forEach(li => li.classList.toggle('lit', on && of(li).family === button.dataset.f));
  });

  // A closer look at the design under the pointer or focus. It stays open while the pointer is on it, and Escape closes it.
  const peek = $('#peek');
  let timer, shown;
  const el = (tag, content, extra) => Object.assign(document.createElement(tag), content && { textContent: content }, extra);
  function open(link) {
    const d = of(link.parentElement), r = link.getBoundingClientRect();
    const img = el('img', '', { src: `shots/${d.id}-card.webp`, width: 960, height: 600, alt: '' });
    img.style.background = `url("shots/${d.id}-thumb.webp") top/cover`;
    const box = el('div'), title = el('h3', d.name);
    title.prepend(el('span', '', { className: `m ${d.shape} ${d.family}` }));
    box.append(title);
    if (d.score) box.append(el('b', d.score.overall.toFixed(2)), el('p', BENCH.criteria.map(c => `${c.name} ${text(d, c.id)}`).join(', ')));
    if (d.said[0]) box.append(el('p', `“${d.said[0].text}”`));
    peek.replaceChildren(img, box);
    peek.hidden = false;
    const w = peek.offsetWidth, h = peek.offsetHeight;
    peek.style.left = `${r.right + 14 + w < innerWidth - 12 ? r.right + 14 : Math.max(12, r.left - 14 - w)}px`;
    peek.style.top = `${Math.max(12, Math.min(r.top - 60, innerHeight - h - 12))}px`;
    shown = link;
  }
  function close() { clearTimeout(timer); peek.hidden = true; shown = null; }
  const roomy = () => innerWidth >= 1000;
  wall.addEventListener('pointerover', e => {
    const link = e.pointerType !== 'touch' && roomy() && e.target.closest('.frames a');
    if (!link) return;
    clearTimeout(timer);
    if (link !== shown) timer = setTimeout(open, shown ? 60 : 160, link);
  });
  for (const area of [wall, peek]) {
    area.addEventListener('pointerout', e => {
      if (e.relatedTarget?.closest?.('#peek')) return clearTimeout(timer);
      if (e.relatedTarget?.closest?.('.frames a')) return;
      clearTimeout(timer);
      timer = setTimeout(close, 160);
    });
  }
  wall.addEventListener('focusin', e => { if (roomy() && e.target.matches('.frames a:focus-visible')) open(e.target); });
  wall.addEventListener('focusout', close);
  document.addEventListener('keydown', e => { if (e.key === 'Escape') close(); });
  addEventListener('scroll', close, { passive: true });

  // The table
  const body = $('#rank tbody'), rows = [...body.rows], heads = $$('#rank thead button'), select = $('#ss');
  const EFFORTS = ['low', 'light', 'medium', 'high', 'xhigh', 'max'];
  const key = {
    model: d => d.model, tokens: d => d.outputTokens, duel: d => d.duels ? d.winRate : null,
    effort: d => EFFORTS.indexOf(d.effort) < 0 ? null : EFFORTS.indexOf(d.effort),
  };
  const read = (d, k) => key[k] ? key[k](d) : d.score?.[k] ?? null;
  const upFirst = k => ['model', 'effort', 'tokens'].includes(k);
  function sort(k, up) {
    const compare = (a, b) => typeof a === 'string' ? a.localeCompare(b, 'en', { numeric: true }) : a - b;
    rows.sort((x, y) => {
      const a = read(of(x), k), b = read(of(y), k);
      if (a === null || b === null) return (a === null) - (b === null) || of(x).place - of(y).place; // no value goes last, either way round
      return (up ? 1 : -1) * compare(a, b) || of(x).place - of(y).place;
    });
    for (const row of rows) move(body, row);
    for (const h of heads) h.dataset.k === k ? h.parentElement.setAttribute('aria-sort', up ? 'ascending' : 'descending') : h.parentElement.removeAttribute('aria-sort');
    select.value = k;
    $('#said').textContent = `Sorted by ${select.selectedOptions[0].textContent.toLowerCase()}, ${k === 'model' ? (up ? 'A to Z' : 'Z to A') : up ? 'lowest first' : 'highest first'}`;
  }
  for (const h of heads) h.addEventListener('click', () => {
    const now = h.parentElement.getAttribute('aria-sort');
    sort(h.dataset.k, now ? now === 'descending' : upFirst(h.dataset.k));
  });
  select.addEventListener('change', () => sort(select.value, upFirst(select.value)));
})();
