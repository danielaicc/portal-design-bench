// Turns GitHub issues into files: reviews are counted, designs are checked and, once accepted, published.
// .github/workflows/intake.yml runs this whenever an issue is opened, edited or labeled.
//
// Anyone can open an issue, so its text is only ever treated as data. It is read from the event file, checked, and
// written into JSON or HTML files. It never becomes part of a command, a commit message or a reply. This job can write to
// the repo, so it never opens a design either. The site build takes the pictures, and it can only read.
import { execFileSync } from 'node:child_process';
import { appendFileSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { cleanName, mergePicks, parseBallot } from '../lib/ballot.mjs';
import { ROOT, loadBench, reviewerFile, sha256, slug } from '../lib/bench.mjs';
import { checkDesign, failures } from '../lib/checks.mjs';
import { DESIGN_FIELDS, REVIEW_FIELDS, readForm } from '../lib/form.mjs';

const json = value => JSON.stringify(value, null, 2) + '\n';
const count = (n, one, many = one + 's') => n ? [`${n} ${n === 1 ? one : many}`] : [];
const both = items => items.length < 3 ? items.join(' and ') : `${items.slice(0, -1).join(', ')} and ${items.at(-1)}`;
const code = text => '`' + text.replace(/[`\r\n]+/g, ' ').trim() + '`';
/** Short text for a label, such as a model name. */
const cleanLabel = (text, max) => String(text ?? '').replace(/[^\p{L}\p{N} .()+:/_-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, max).trim();

// Reviews --------------------------------------------------------------------------------------------------------------

const entries = r => Object.keys(r.scores).length + r.picks.length + Object.keys(r.notes).length;
const keep = (record, test) => Object.fromEntries(Object.entries(record).filter(([id, entry]) => test(entry, id)));
const reviewPath = r => `reviews/${r.prompt}/${r.file}.json`;
const reviewFile = ({ file, ...r }) => ({ path: reviewPath({ file, ...r }), text: entries(r) ? json(r) : null });

/** A copy of a review without everything that came from one issue. */
const without = (r, issue) => ({
  ...r,
  scores: keep(r.scores, s => s.issue !== issue),
  picks: r.picks.filter(p => p.issue !== issue),
  notes: keep(r.notes, n => n.issue !== issue),
});

function planReview({ issue, bench, today, maintainer, site }) {
  const ballot = parseBallot(readForm(issue.body, REVIEW_FIELDS).Review ?? issue.body, bench.promptOf);
  if (ballot.problems.length) {
    return {
      files: [], add: ['review', 'needs fixes'], remove: ['counted'],
      comment: `Nothing is counted yet. Edit this issue to fix the following, and I’ll check it again:\n\n${ballot.problems.slice(0, 20).map(p => `- ${p}`).join('\n')}`,
    };
  }
  // A maintainer can post a review for someone who has no GitHub account, under that person's name.
  const guest = maintainer && ballot.name && ballot.name.toLowerCase() !== issue.user.login.toLowerCase() ? ballot.name : '';
  const who = guest ? { by: guest, github: null, file: `${slug(guest) || sha256(guest).slice(0, 8)}.guest` } : { by: issue.user.login, github: issue.user.login, file: reviewerFile(issue.user.login) };
  const stamp = { date: today, issue: issue.number };
  const versions = new Set([...Object.keys(ballot.scores), ...Object.keys(ballot.notes), ...ballot.picks.map(p => p.better ?? p.tie[0])].map(bench.promptOf));

  const changed = new Map();
  // An edited issue replaces what it said before, also when it now counts for another person or version.
  for (const r of bench.reviews) if (entries(without(r, issue.number)) !== entries(r)) changed.set(reviewPath(r), without(r, issue.number));
  for (const prompt of versions) {
    const here = id => bench.promptOf(id) === prompt, path = reviewPath({ ...who, prompt });
    const old = changed.get(path) ?? bench.reviews.find(r => reviewPath(r) === path) ?? { scores: {}, picks: [], notes: {} };
    changed.set(path, {
      by: who.by, github: who.github, prompt, file: who.file,
      scores: { ...old.scores, ...Object.fromEntries(Object.entries(ballot.scores).filter(([id]) => here(id)).map(([id, s]) => [id, { ...s, ...stamp }])) },
      picks: mergePicks(old.picks, ballot.picks.filter(p => here(p.better ?? p.tie[0])).map(p => ({ ...p, ...stamp }))),
      notes: { ...old.notes, ...Object.fromEntries(Object.entries(ballot.notes).filter(([id]) => here(id)).map(([id, text]) => [id, { text, ...stamp }])) },
    });
  }
  const what = both([...count(Object.keys(ballot.scores).length, 'score'), ...count(ballot.picks.length, 'pick'), ...count(Object.keys(ballot.notes).length, 'note')]);
  return {
    files: [...changed.values()].map(reviewFile), add: ['review', 'counted'], remove: ['needs fixes'], close: 'completed',
    message: `Count the review in #${issue.number}`,
    comment: `Counted: ${what}. Thank you! It shows up on [the site](${site}) in a few minutes. To change anything, edit this issue.`,
  };
}

// Designs --------------------------------------------------------------------------------------------------------------

export function readDesign(body, bench, site) {
  const f = readForm(body, DESIGN_FIELDS), problems = [];
  const prompt = bench.prompts.find(p => p.id === (f['Prompt version'] || '').trim() && p.released);
  const model = cleanLabel(f.Model, 40), typed = cleanLabel(f['Effort or setting'], 30), tokens = Number((f['Output tokens'] ?? '').replace(/[\s,.]/g, ''));
  const html = (f.HTML ?? '').trim();
  if (!prompt) problems.push(`The prompt version has to be one of ${bench.prompts.filter(p => p.released).map(p => p.id).join(', ')}.`);
  if (!slug(model)) problems.push('The model name needs letters from A to Z, or digits.');
  if (!html) problems.push('The HTML is missing.');
  if (/- \[ \]/.test(f['Before you submit'] ?? '')) problems.push('Both boxes above the HTML need a check mark.');
  const checks = html ? checkDesign(html, { mustInclude: prompt?.mustInclude, lines: prompt?.lines }) : [];
  problems.push(...failures(checks).map(c => `**${c.title}.** ${code(c.detail)}`));
  const twin = html && bench.designs.find(d => d.hash === sha256(html));
  if (twin) problems.push(`This exact file is already here as [${twin.id}](${site}designs/${twin.id}.html).`);
  const effort = bench.config.efforts.includes(typed.toLowerCase()) ? typed.toLowerCase() : typed;
  return {
    html, problems, checks, prompt: prompt?.id, model, effort: effort || null, madeWith: cleanLabel(f['Made with'], 40) || null,
    outputTokens: Number.isInteger(tokens) && tokens > 0 && tokens < 1e8 ? tokens : null, credit: cleanName(f['Name to credit']) || null,
  };
}

/** v1-opus-5.6-max, then v1-opus-5.6-max-2 for the next one with the same model and effort. */
export function newId({ prompt, model, effort }, taken) {
  const base = [prompt, slug(model), effort && slug(effort)].filter(Boolean).join('-');
  for (let n = 1; ; n++) { const id = n === 1 ? base : `${base}-${n}`; if (!taken.has(id)) return id; }
}

function planDesign({ issue, bench, today, accepted, site }) {
  const d = readDesign(issue.body, bench, site);
  if (d.problems.length) {
    return {
      files: [], add: ['design', 'needs fixes'], remove: ['accepted'],
      comment: `This can’t go up yet. Edit this issue to fix the following, and I’ll check it again:\n\n${d.problems.map(p => `- ${p}`).join('\n')}`,
    };
  }
  if (!accepted) {
    const notes = d.checks.filter(c => c.state === 'note' && c.detail).map(c => `\n\nOne thing to know: ${code(c.detail)}`).join('');
    return {
      files: [], add: ['design'], remove: ['needs fixes', 'accepted'],
      comment: `All checks pass. A maintainer takes a look next.${notes}\n\nMaintainers: [try it safely here](${site}add.html?issue=${issue.number}), then add the \`accepted\` label to publish it.`,
    };
  }
  const id = newId(d, new Set(bench.designs.map(x => x.id)));
  const about = { id, prompt: d.prompt, model: d.model, effort: d.effort, madeWith: d.madeWith, outputTokens: d.outputTokens, made: today, addedBy: issue.user.login, ...(d.credit && { credit: d.credit }), issue: issue.number };
  return {
    files: [{ path: `designs/${id}/design.html`, text: d.html + '\n' }, { path: `designs/${id}/about.json`, text: json(about) }],
    add: ['accepted'], remove: ['needs fixes'], close: 'completed', message: `Add ${id} from #${issue.number}`,
    comment: `It’s in, and people can vote on it blind. It shows up as [${id}](${site}designs/${id}.html) in a few minutes. Thank you!`,
  };
}

// Taking something down ----------------------------------------------------------------------------------------------------

function planRemoval({ issue, bench }) {
  const gone = bench.designs.filter(d => d.issue === issue.number), ids = new Set(gone.map(d => d.id)), files = gone.map(d => ({ path: `designs/${d.id}`, text: null }));
  for (const r of bench.reviews) {
    const left = without(r, issue.number);
    left.scores = keep(left.scores, (_, id) => !ids.has(id));
    left.picks = left.picks.filter(p => !(p.tie ?? [p.better, p.than]).some(id => ids.has(id)));
    left.notes = keep(left.notes, (_, id) => !ids.has(id));
    if (entries(left) !== entries(r)) files.push(reviewFile(left));
  }
  return { files, add: [], remove: ['counted', 'accepted'], close: 'not_planned', message: `Take down what came from #${issue.number}`, comment: files.length ? 'Taken down. It disappears from the site in a few minutes.' : 'There was nothing published from this issue.' };
}

// Deciding what to do ------------------------------------------------------------------------------------------------------

const JUST_NOW = 10 * 60000;

/**
 * Works out what one event means, without changing anything. Returns null when there is nothing to do.
 * issue.edited_at says when the text was last edited. It is only known for the `accepted` label.
 */
export function planFor({ event, bench, today, site }) {
  const { action, issue, label, changes } = event;
  if (!issue || issue.pull_request) return null;
  const labels = issue.labels.map(l => l.name), body = issue.body ?? '';
  const kind = labels.includes('review') || /^### Review\s*$/m.test(body) ? 'review' : labels.includes('design') || /^### HTML\s*$/m.test(body) ? 'design' : null;
  if (!kind) return null;
  // Only people who can manage issues can add labels, so a label is a maintainer's decision.
  if (action === 'labeled') {
    if (label.name === 'removed') return planRemoval({ issue, bench });
    if (label.name !== 'accepted') return null;
  }
  if (!issue.user || issue.user.type === 'Bot') return null; // no user: the account was deleted
  if (labels.includes('removed') || !['opened', 'edited', 'reopened', 'labeled'].includes(action)) return null;
  if (action === 'edited' && !changes?.body) return null;
  // The label stands for what a maintainer saw when they added it. Whatever is edited later needs a new look.
  const accepted = action === 'labeled';
  if (accepted && Date.parse(issue.updated_at) - Date.parse(issue.edited_at) < JUST_NOW) {
    return { files: [], add: [], remove: ['accepted'], comment: 'This was edited in the last 10 minutes, maybe after you looked at it. Take another look, then add `accepted` again a few minutes from now.' };
  }
  if (kind === 'review') {
    if (accepted && !bench.config.reviewsNeedApproval) return null;
    if (!accepted && bench.config.reviewsNeedApproval) {
      if (action === 'opened') return { files: [], add: ['review'], remove: [], comment: 'Thank you! A maintainer takes a look, and then it counts.' };
      return labels.includes('accepted') ? { files: [], add: [], remove: ['accepted'], comment: 'A maintainer takes a look at the change. Until then, your earlier votes stay as they are.' } : null;
    }
    return planReview({ issue, bench, today, site, maintainer: ['OWNER', 'MEMBER', 'COLLABORATOR'].includes(issue.author_association) });
  }
  if (bench.designs.some(d => d.issue === issue.number)) return null; // already published
  return planDesign({ issue, bench, today, accepted, site });
}

// Doing it -----------------------------------------------------------------------------------------------------------------

export function writeFiles(files, root = ROOT) {
  for (const { path, text } of files) {
    const file = join(root, path);
    if (text === null) rmSync(file, { recursive: true, force: true });
    else { mkdirSync(dirname(file), { recursive: true }); writeFileSync(file, text); }
  }
}

function commit(message) {
  const git = (...args) => execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] });
  git('add', '--all', 'designs', 'reviews');
  if (!git('status', '--porcelain', 'designs', 'reviews').trim()) return false;
  git('-c', 'user.name=github-actions[bot]', '-c', 'user.email=41898282+github-actions[bot]@users.noreply.github.com', 'commit', '--quiet', '-m', message);
  for (let attempt = 1; ; attempt++) {
    try { git('push', '--quiet'); return true; } catch (e) {
      if (attempt === 5) throw e;
      git('pull', '--rebase', '--quiet');
    }
  }
}

async function main() {
  const { GITHUB_EVENT_PATH, GITHUB_REPOSITORY: repo, GITHUB_TOKEN: token, GITHUB_OUTPUT } = process.env;
  const event = JSON.parse(readFileSync(GITHUB_EVENT_PATH, 'utf8')), number = event.issue.number;
  const [owner, name] = repo.split('/');
  const ask = async (method, url, body) => {
    const r = await fetch(`https://api.github.com/${url}`, {
      method, body: body && JSON.stringify(body),
      headers: { authorization: `Bearer ${token}`, accept: 'application/vnd.github+json', 'content-type': 'application/json' },
    });
    if (!r.ok && !(method === 'DELETE' && r.status === 404)) throw new Error(`GitHub answered ${r.status} to ${method} ${url}`);
    return r.json().catch(() => null);
  };
  const api = (method, path, body) => ask(method, `repos/${repo}/issues/${number}${path}`, body);
  const labels = event.issue.labels.map(l => l.name);
  let plan;
  try {
    if (event.action === 'labeled' && event.label.name === 'accepted') {
      const query = 'query ($owner: String!, $name: String!, $number: Int!) { repository(owner: $owner, name: $name) { issue(number: $number) { lastEditedAt } } }';
      event.issue.edited_at = (await ask('POST', 'graphql', { query, variables: { owner, name, number } })).data.repository.issue.lastEditedAt;
    }
    plan = planFor({ event, bench: loadBench(), today: new Date().toISOString().slice(0, 10), site: process.env.SITE_URL || `https://${owner.toLowerCase()}.github.io/${name}/` });
    if (!plan) return console.log('Nothing to do for this event.');
    writeFiles(plan.files);
    if (plan.files.length) {
      const { problems } = loadBench();
      if (problems.length) throw new Error(`The result would not be valid:\n- ${problems.join('\n- ')}`);
      if (commit(plan.message)) appendFileSync(GITHUB_OUTPUT, 'changed=true\n');
    }
  } catch (e) {
    if (labels.includes('accepted')) await api('DELETE', '/labels/accepted');
    await api('POST', '/comments', { body: 'Something went wrong on my side, so nothing changed yet. A maintainer will look into it.' });
    throw e;
  }
  for (const label of plan.remove) if (labels.includes(label)) await api('DELETE', `/labels/${encodeURIComponent(label)}`);
  const missing = plan.add.filter(l => !labels.includes(l));
  if (missing.length) await api('POST', '/labels', { labels: missing });
  await api('POST', '/comments', { body: plan.comment });
  if (plan.close && event.issue.state === 'open') await api('PATCH', '', { state: 'closed', state_reason: plan.close });
  console.log(plan.message ?? 'Replied on the issue.');
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) await main();
