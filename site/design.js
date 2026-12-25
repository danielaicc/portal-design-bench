// One design: run it live, switch between desktop and phone width, leave a note.
(() => {
  const stage = document.getElementById('stage'), id = stage.dataset.id, width = document.getElementById('width');
  const d = BENCH.designs.find(x => x.id === id);
  const show = size => { Site.press(width, width.querySelector(`[data-w="${size}"]`)); stage.classList.toggle('phone', size === 'phone'); };
  if (matchMedia('(max-width: 760px)').matches) show('phone');
  width.addEventListener('click', e => { const size = e.target.closest('button')?.dataset.w; if (size) show(size); });
  Site.load(id).then(html => Site.run(stage, html, `Live design by ${d.name}`)).catch(() => {});
  document.getElementById('note-form').addEventListener('submit', e => {
    e.preventDefault();
    const review = Bench.formatBallot({ notes: { [id]: e.target.note.value } });
    const page = window.open(Site.issueLink('review.yml', { title: `Note on ${d.name}`, review }), '_blank');
    if (page) page.opener = null;
  });
})();
