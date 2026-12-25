// Adding a design: check it here with the same rules GitHub uses, try it live, then hand it over.
(() => {
  const $ = s => document.querySelector(s);
  const make = (tag, textContent, more) => Object.assign(document.createElement(tag), { textContent, ...more });
  const box = $('#html'), form = $('#add-form'), stage = $('#stage-new'), version = $('#version'), drop = $('#drop');
  const promptId = () => version?.value ?? BENCH.current;
  let failed = true, timer;

  /** Lists the rules and which of them the page breaks. */
  function check(html, fine) {
    const any = Boolean(html.trim());
    $('#result').hidden = form.hidden = !any;
    if (!any) return;
    const { mustInclude, lines } = BENCH.prompts.find(p => p.id === promptId());
    const list = Bench.checkDesign(html, { mustInclude, lines }), bad = Bench.failures(list).length;
    failed = bad > 0;
    $('#verdict').textContent = bad ? `${bad} ${bad === 1 ? 'thing' : 'things'} to fix` : fine;
    $('#checks').replaceChildren(...list.map(c => {
      const li = make('li', ''), icon = { pass: 'check', fail: 'cross', note: 'note' }[c.state];
      li.dataset.state = c.state;
      li.innerHTML = `<svg class="i" role="img" aria-label="${{ pass: 'Passed', fail: 'Needs fixing', note: 'For your information' }[c.state]}"><use href="#i-${icon}"/></svg>`;
      li.append(make('span', c.title));
      if (c.detail) li.append(make('p', c.detail));
      return li;
    }));
  }

  /** Your own design runs as soon as it's in the box. */
  function ownDesign() {
    const update = () => { check(box.value, 'Ready to send'); if (box.value.trim()) Site.run(stage, box.value, 'Your design, live'); };
    /** Chat answers often come with a sentence or a code fence around the file. Take just the page. */
    const pageOnly = text => text.match(/```[a-z]*[ \t]*\n(\s*<!doctype html[\s\S]*?<\/html>)\s*```/i)?.[1] ?? text;
    const put = text => { box.value = pageOnly(text).trim(); update(); };

    box.addEventListener('input', () => { clearTimeout(timer); timer = setTimeout(update, 400); });
    box.addEventListener('paste', () => setTimeout(() => put(box.value)));
    $('#file').addEventListener('change', async e => { const [file] = e.target.files; if (file) put(await file.text()); e.target.value = ''; });
    for (const type of ['dragenter', 'dragover']) drop.addEventListener(type, e => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); drop.classList.add('over'); } });
    for (const type of ['dragleave', 'drop']) drop.addEventListener(type, () => drop.classList.remove('over'));
    drop.addEventListener('drop', async e => { const [file] = e.dataTransfer.files; if (file) { e.preventDefault(); put(await file.text()); } });
    version?.addEventListener('change', update);

    $('#model').addEventListener('input', () => { $('#model-err').textContent = ''; });
    form.addEventListener('submit', async e => {
      e.preventDefault();
      clearTimeout(timer);
      check(box.value, 'Ready to send');
      if (failed) return $('#verdict').focus();
      if (!form.model.value.trim()) { $('#model-err').textContent = 'Say which model made it.'; return form.model.focus(); }
      const model = form.model.value.trim(), effort = form.effort.value.trim();
      const link = Site.issueLink('design.yml', {
        title: `Design: ${model}${effort ? `, ${effort}` : ''}`, version: promptId(), model, effort, tool: form.tool.value.trim(), tokens: form.tokens.value.replace(/\D/g, ''),
      });
      let copied = true;
      try { await navigator.clipboard.writeText(box.value); } catch { copied = false; }
      const page = window.open(link, '_blank');
      if (page) page.opener = null;
      const hint = $('#add-hint');
      hint.textContent = copied ? 'The HTML is copied. On GitHub, paste it into the last box and submit.' : 'The HTML couldn’t be copied for you. Copy it from the box above, then paste it into the last box on GitHub.';
      if (!page) hint.append(' ', make('a', 'Open GitHub', { href: link, target: '_blank', rel: 'noopener' }));
    });
  }

  /**
   * add.html?issue=12 opens a design that was sent in, so a maintainer can try it before accepting it. Anyone can share
   * such a link. So the page says where the design comes from, waits for a click, and only runs one that keeps the rules.
   */
  async function submission(issue) {
    const text = $('#intro .intro p');
    $('#intro h1').textContent = `Submission #${issue}`;
    $('#intro .acts').hidden = true;
    $('.adder').hidden = true;
    text.textContent = 'Loading it from GitHub.';
    let sent;
    try {
      const r = await fetch(`https://api.github.com/repos/${BENCH.repo}/issues/${issue}`, { headers: { accept: 'application/vnd.github+json' } });
      if (!r.ok) throw new Error(r.status);
      sent = await r.json();
    } catch {
      text.textContent = 'This submission couldn’t be loaded. Check the number, or try again in a few minutes.';
      return;
    }
    const link = make('a', 'Open the issue', { href: sent.html_url }), has = label => sent.labels.some(l => l.name === label);
    const answers = Bench.readForm(sent.body, Bench.DESIGN_FIELDS), html = (answers.HTML ?? '').trim(); // what gets published, to the letter
    if (has('removed') || !html) return text.replaceChildren(has('removed') ? 'This one was taken down. ' : 'There’s no design in this issue. ', link);
    text.replaceChildren(`Sent in by ${sent.user?.login ?? 'a deleted account'}. ${has('accepted') ? 'It’s part of the bench.' : 'Not accepted yet. A maintainer can publish it by adding the “accepted” label.'} `, link);

    if (version && [...version.options].some(o => o.value === answers['Prompt version'])) version.value = answers['Prompt version'];
    for (const [name, label] of [['model', 'Model'], ['effort', 'Effort or setting'], ['tool', 'Made with'], ['tokens', 'Output tokens']]) form[name].value = answers[label] ?? '';
    for (const field of form.elements) Object.assign(field, { disabled: true, placeholder: '' });
    form.querySelector('.btn').hidden = true;
    $('#add-hint').textContent = '';
    drop.querySelector('label').textContent = 'The HTML';
    drop.querySelector('p').hidden = true;
    box.readOnly = true;
    box.value = html;
    check(html, 'It follows the rules');
    const ask = make('div', '', { className: 'ask' });
    if (failed) ask.append(make('p', 'It breaks a rule, so it doesn’t run here.'));
    else ask.append(make('p', has('accepted') ? 'This runs the version in the issue.' : 'Nobody has looked at this design yet. Don’t type anything private into it.'), make('button', 'Run it', { type: 'button', className: 'btn', onclick: () => Site.run(stage, html, `Submission ${issue}, live`) }));
    stage.replaceChildren(ask);
    $('.adder').hidden = false;
  }

  const issue = new URLSearchParams(location.search).get('issue');
  /^\d+$/.test(issue ?? '') ? submission(issue) : ownDesign();
})();
