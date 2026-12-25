// How a review travels from the voting page to GitHub: plain lines that a person can read and edit.
//
//   score v1-opus-5.6-medium 4 4 4 | original look and feel
//   pick v1-opus-5.6-medium over v1-sonnet-5.6-low | calmer layout
//   tie v1-opus-5.6-low with v1-fable-5.2-low
//   note v1-opus-5.6-max | the phone view is the best part
//
// Text from someone without a GitHub account starts with one more line, `name` and their name.
// The website writes this text and the GitHub intake reads it, so both use this file.

export const CRITERIA = ['visual', 'motion', 'ux'];
export const NOTE_MAX = 240;
export const HEADER = 'Portal design bench review';

const INVISIBLE = /[\u00ad\u200b-\u200f\u202a-\u202e\u2060-\u206f\ufeff]/g;
const CONTROL = /[\u0000-\u001f\u007f-\u009f\u2028\u2029]+/g;

/** One tidy line of plain text. Links are dropped, because notes are published without a human reading them first. */
export function cleanNote(text, max = NOTE_MAX) {
  const line = String(text ?? '').slice(0, 4000)
    .replace(CONTROL, ' ')
    .replace(INVISIBLE, '')
    .replace(/(?:[a-z][a-z0-9+.-]*:\/\/|www\.)\S+/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
  return [...line].slice(0, max).join('').trim();
}

export function cleanName(text) {
  return cleanNote(text, 40).replace(/[^\p{L}\p{N} .'_-]/gu, '').replace(/\s+/g, ' ').trim();
}

const tail = note => {
  const text = cleanNote(note);
  return text ? ' | ' + text : '';
};

/** ballot: { name, scores: { id: { visual, motion, ux, note } }, picks: [{ better, than, note } or { tie: [id, id], note }], notes: { id: text } } */
export function formatBallot({ name = '', scores = {}, picks = [], notes = {} }) {
  const lines = [HEADER];
  if (cleanName(name)) lines.push('name ' + cleanName(name));
  for (const [id, s] of Object.entries(scores)) lines.push(`score ${id} ${CRITERIA.map(c => s[c]).join(' ')}${tail(s.note)}`);
  for (const p of picks) lines.push((p.tie ? `tie ${p.tie[0]} with ${p.tie[1]}` : `pick ${p.better} over ${p.than}`) + tail(p.note));
  for (const [id, text] of Object.entries(notes)) if (cleanNote(text)) lines.push(`note ${id}${tail(text)}`);
  return lines.join('\n');
}

const pairKey = p => (p.tie ?? [p.better, p.than]).slice().sort().join(' ');

/** Adds picks to a list. A newer pick for the same pair replaces the older one. */
export function mergePicks(older, newer) {
  const byPair = new Map(older.map(p => [pairKey(p), p]));
  for (const p of newer) byPair.set(pairKey(p), p);
  return [...byPair.values()];
}

/**
 * Reads review text. promptOf(id) says which prompt version a design belongs to, or undefined if there is no such design.
 * Anything it cannot read is listed in `problems`, in words a reviewer can act on.
 */
export function parseBallot(text, promptOf) {
  const out = { name: '', scores: {}, picks: [], notes: {}, problems: [] };
  const lines = String(text ?? '').slice(0, 40000).split(/\r?\n/);
  if (lines.length > 600) out.problems.push('The review is too long. Send it in parts of up to 600 lines.');
  let begun = false;
  const known = (id, n) => {
    if (promptOf(id)) return true;
    out.problems.push(`Line ${n}: there is no design called \`${id.replace(/[^\w.-]/g, '').slice(0, 60) || '?'}\`.`);
    return false;
  };
  lines.slice(0, 600).forEach((raw, i) => {
    const line = raw.trim(), n = i + 1;
    if (!line || line.startsWith('#') || line === HEADER) return;
    const first = !begun;
    begun = true;
    let m;
    if ((m = line.match(/^name\s+(.+)$/i))) {
      // A second name further down could go unnoticed by the maintainer who posts the text
      if (!first) return void out.problems.push(`Line ${n}: a name can only be the first line.`);
      out.name = cleanName(m[1]);
    } else if ((m = line.match(/^score\s+(\S+)\s+(\S+)\s+(\S+)\s+(\S+)(?:\s*\|(.*))?$/i))) {
      const values = m.slice(2, 5);
      if (!known(m[1], n)) return;
      if (!values.every(v => /^[1-5]$/.test(v))) return void out.problems.push(`Line ${n}: scores must be whole numbers from 1 to 5.`);
      const [visual, motion, ux] = values.map(Number);
      out.scores[m[1]] = { visual, motion, ux, note: cleanNote(m[5]) };
    } else if ((m = line.match(/^(pick|tie)\s+(\S+)\s+(over|with)\s+(\S+)(?:\s*\|(.*))?$/i))) {
      const [, kind, a, , b] = m;
      if (!known(a, n) || !known(b, n)) return;
      if (a === b) return void out.problems.push(`Line ${n}: a pick needs two different designs.`);
      if (promptOf(a) !== promptOf(b)) return void out.problems.push(`Line ${n}: those two designs come from different prompt versions, so they can't be compared.`);
      const note = cleanNote(m[5]);
      out.picks = mergePicks(out.picks, [kind.toLowerCase() === 'tie' ? { tie: [a, b], note } : { better: a, than: b, note }]);
    } else if ((m = line.match(/^note\s+(\S+)\s*\|(.*)$/i))) {
      if (!known(m[1], n)) return;
      if (cleanNote(m[2])) out.notes[m[1]] = cleanNote(m[2]);
    } else {
      out.problems.push(`Line ${n} isn't in a format I know. Lines start with score, pick, tie or note.`);
    }
  });
  if (!out.problems.length && !Object.keys(out.scores).length && !out.picks.length && !Object.keys(out.notes).length) {
    out.problems.push('There are no scores, picks or notes in this review.');
  }
  return out;
}
