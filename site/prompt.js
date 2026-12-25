// The prompt: switch versions and show what changed between them.
(() => {
  const versions = document.getElementById('versions'), articles = [...document.querySelectorAll('.version')];
  const text = id => BENCH.prompts.find(p => p.id === id).text;
  function open(id) {
    if (!versions || !articles.some(a => a.id === id)) return;
    articles.forEach(a => { a.hidden = a.id !== id; });
    Site.press(versions, versions.querySelector(`[data-p="${CSS.escape(id)}"]`));
  }
  versions?.addEventListener('click', e => {
    const id = e.target.closest('button')?.dataset.p;
    if (!id) return;
    open(id);
    history.replaceState(null, '', `#${id}`);
  });
  addEventListener('hashchange', () => open(location.hash.slice(1)));
  open(location.hash.slice(1));

  for (const box of document.querySelectorAll('[data-diff]')) {
    const { diff, from } = box.dataset, plain = document.getElementById(`text-${diff}`), marked = document.getElementById(`diff-${diff}`);
    box.addEventListener('change', () => {
      if (!marked.childNodes.length) {
        // Only the changes and two lines around each. The rest is counted, so a small change is easy to find.
        const lines = Bench.diffText(text(from), text(diff)), near = i => lines.slice(Math.max(0, i - 2), i + 3).some(l => l.kind !== 'same');
        const make = (tag, textContent) => Object.assign(document.createElement(tag), { textContent });
        let quiet = 0;
        const skip = () => { if (quiet) marked.append(make('i', `${quiet} ${quiet === 1 ? 'line' : 'lines'} without changes`)); quiet = 0; };
        lines.forEach((line, i) => {
          if (!near(i)) return void quiet++;
          skip();
          for (const [kind, part] of line.parts) marked.append(kind === 'same' ? part : make(kind === 'add' ? 'ins' : 'del', part || ' '));
          marked.append('\n');
        });
        skip();
      }
      plain.hidden = box.checked;
      marked.hidden = !box.checked;
    });
  }
})();
