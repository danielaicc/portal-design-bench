// GitHub turns an issue form into text: "### Label", then the answer. This reads it back.

export const REVIEW_FIELDS = ['Review'];
export const DESIGN_FIELDS = ['Prompt version', 'Model', 'Effort or setting', 'Made with', 'Output tokens', 'Name to credit', 'Before you submit', 'HTML'];

/** Returns { label: answer }. Labels are looked up in order, so an answer that contains a heading can't take over an earlier field. */
export function readForm(body, labels) {
  const lines = String(body ?? '').replace(/\r\n?/g, '\n').split('\n'), found = [];
  let from = 0;
  for (const label of labels) {
    const at = lines.findIndex((line, i) => i >= from && line.trim() === `### ${label}`);
    if (at < 0) continue;
    found.push({ label, at });
    from = at + 1;
  }
  return Object.fromEntries(found.map(({ label, at }, i) => {
    const text = lines.slice(at + 1, found[i + 1]?.at ?? lines.length).join('\n').trim();
    return [label, text === '_No response_' ? '' : unfence(text)];
  }));
}

/** Takes the text out of a ``` block, if it is in one. */
export function unfence(text) {
  const lines = text.split('\n'), fence = lines[0].match(/^(`{3,}|~{3,})/)?.[1];
  if (!fence) return text;
  const end = lines.findLastIndex((line, i) => i > 0 && line.trim() === fence);
  return lines.slice(1, end > 0 ? end : lines.length).join('\n');
}
