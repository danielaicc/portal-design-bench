// Shared by every page: live designs, copy buttons and links to GitHub.
window.Site = (() => {
  const root = document.currentScript.src.replace(/common\.js.*$/, '');
  const loading = new Map();

  /** Gets the HTML of a design. Designs are published as text inside a script, which also works from a folder on disk. */
  function load(id) {
    if (window.__design?.[id]) return Promise.resolve(window.__design[id]);
    if (!loading.has(id)) {
      loading.set(id, new Promise((done, fail) => {
        const script = document.createElement('script');
        script.src = `${root}designs/${id}.js`;
        script.onload = () => done(window.__design[id]);
        script.onerror = () => { loading.delete(id); fail(new Error('The design did not load.')); };
        document.head.append(script);
      }));
    }
    return loading.get(id);
  }

  const sizes = new ResizeObserver(entries => entries.forEach(e => e.target.style.setProperty('--k', e.contentRect.width / 1280)));

  /** Runs a design inside a box, locked in its frame. */
  function run(box, html, title) {
    const frame = document.createElement('iframe');
    frame.title = title;
    frame.setAttribute('sandbox', Bench.SANDBOX);
    frame.referrerPolicy = 'no-referrer';
    box.replaceChildren(frame);
    sizes.observe(box);
    Bench.startDesign(frame, html);
  }

  const wants = new WeakMap();

  /** Stops showing a design inside a box and cancels any pending load for it. */
  function clear(box) {
    wants.delete(box);
    sizes.unobserve(box);
    box.replaceChildren();
  }

  /** Loads a design and runs it, unless the box is wanted for another one by then. */
  async function show(box, id, title) {
    wants.set(box, id);
    box.replaceChildren();
    try {
      const html = await load(id);
      if (wants.get(box) === id && box.isConnected) run(box, html, title);
    } catch {
      if (wants.get(box) !== id || !box.isConnected) return;
      const p = document.createElement('p');
      p.textContent = 'This design didn’t load. Check your connection and reload the page.';
      box.replaceChildren(p);
    }
  }

  // GitHub refuses very long links, so anything bigger has to be pasted.
  const LINK_MAX = 5500;
  const issueLink = (template, fields) => `https://github.com/${BENCH.repo}/issues/new?${new URLSearchParams({ template, ...fields })}`;

  // Copy buttons: <button command="--copy" commandfor="id"> followed by a role="status" bubble.
  const timers = new WeakMap();
  let last = '';
  function report(button, ok) {
    const tip = button.nextElementSibling;
    let message = ok ? 'Copied' : 'Couldn’t copy. Select the text instead';
    if (message === last) message += '\u00a0'; // VoiceOver skips a message that is the same as the one before
    last = message;
    clearTimeout(timers.get(button));
    button.removeAttribute('data-copied');
    button.removeAttribute('data-failed');
    tip.textContent = '';
    void button.offsetWidth;
    button.setAttribute(ok ? 'data-copied' : 'data-failed', '');
    requestAnimationFrame(() => { tip.textContent = message; });
    timers.set(button, setTimeout(() => {
      button.removeAttribute('data-copied');
      button.removeAttribute('data-failed');
      tip.textContent = '';
    }, 2400));
  }
  async function copy(button, target) {
    const text = target.matches('input, textarea') ? target.value : target.textContent;
    try {
      await navigator.clipboard.writeText(text);
      report(button, true);
    } catch {
      report(button, false);
    }
  }
  if ('CommandEvent' in window) {
    document.addEventListener('command', e => { if (e.command === '--copy') copy(e.source, e.target); }, true);
  } else {
    document.addEventListener('click', e => {
      const button = e.target.closest('button[command="--copy"]');
      if (button) copy(button, document.getElementById(button.getAttribute('commandfor')));
    });
  }

  /** Marks one button of a group as the chosen one. */
  const press = (group, button) => {
    group.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b === button));
    if (button && group.scrollWidth > group.clientWidth) button.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  };

  return { load, run, show, clear, issueLink, LINK_MAX, press };
})();
