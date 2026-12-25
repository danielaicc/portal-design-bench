// A small text comparison for prompt versions: whole lines first, then words inside lines that changed.

function lcs(a, b, same) {
  const t = Array.from({ length: a.length + 1 }, () => new Uint16Array(b.length + 1));
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) t[i][j] = same(a[i], b[j]) ? t[i + 1][j + 1] + 1 : Math.max(t[i + 1][j], t[i][j + 1]);
  const out = [];
  let i = 0, j = 0;
  while (i < a.length || j < b.length) {
    if (i < a.length && j < b.length && same(a[i], b[j])) out.push(['same', a[i++], b[j++]]);
    else if (j >= b.length || (i < a.length && t[i + 1][j] >= t[i][j + 1])) out.push(['del', a[i++]]);
    else out.push(['add', b[j++]]);
  }
  return out;
}

const words = s => s.match(/\s+|[^\s]+/g) ?? [];

/** Returns lines of parts: [{ kind: 'same' | 'add' | 'del' | 'change', parts: [[kind, text], …] }] */
export function diffText(before, after) {
  const steps = lcs(before.split('\n'), after.split('\n'), (x, y) => x === y);
  const out = [];
  for (let k = 0; k < steps.length;) {
    if (steps[k][0] === 'same') { out.push({ kind: 'same', parts: [['same', steps[k][1]]] }); k++; continue; }
    const del = [], add = [];
    while (k < steps.length && steps[k][0] !== 'same') { (steps[k][0] === 'del' ? del : add).push(steps[k][1]); k++; }
    const paired = Math.min(del.length, add.length);
    for (let n = 0; n < paired; n++) {
      const parts = [];
      for (const [kind, text] of lcs(words(del[n]), words(add[n]), (x, y) => x === y)) {
        const last = parts.at(-1);
        if (last?.[0] === kind) last[1] += text; else parts.push([kind, text]);
      }
      out.push({ kind: 'change', parts });
    }
    for (const text of del.slice(paired)) out.push({ kind: 'del', parts: [['del', text]] });
    for (const text of add.slice(paired)) out.push({ kind: 'add', parts: [['add', text]] });
  }
  return out;
}
