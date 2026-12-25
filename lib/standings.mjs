// The ranking. Every reviewer counts once per design, and only blind scores count.
import { CRITERIA } from './ballot.mjs';

const mean = list => list.reduce((a, b) => a + b, 0) / list.length;
const round = n => Math.round(n * 1e4) / 1e4;

/** Adds scores, head-to-head results, notes and ranks to each design of one prompt version. Best first, unscored last. */
export function standings(designs, reviews) {
  const rows = designs.map(d => {
    const given = reviews.filter(r => r.scores[d.id]).map(r => ({ by: r.by, github: r.github, ...r.scores[d.id] }));
    const score = {};
    if (given.length) {
      for (const c of CRITERIA) score[c] = round(mean(given.map(g => g[c])));
      score.overall = round(mean(CRITERIA.map(c => score[c])));
    }
    const duel = { won: 0, lost: 0, tied: 0 };
    const said = given.filter(g => g.note).map(g => ({ by: g.by, github: g.github, date: g.date, text: g.note, blind: true }));
    for (const r of reviews) {
      const who = { by: r.by, github: r.github };
      for (const p of r.picks) {
        if (p.tie?.includes(d.id)) duel.tied++;
        else if (p.better === d.id) duel.won++;
        else if (p.than === d.id) duel.lost++;
        if (p.note && p.better === d.id) said.push({ ...who, date: p.date, text: p.note, blind: true });
      }
      if (r.notes[d.id]) said.push({ ...who, date: r.notes[d.id].date, text: r.notes[d.id].text, blind: false });
    }
    said.sort((a, b) => b.date.localeCompare(a.date));
    const duels = duel.won + duel.lost + duel.tied;
    return { ...d, reviews: given.length, given, score: given.length ? score : null, duel, duels, winRate: duels ? round((duel.won + duel.tied / 2) / duels) : null, said };
  });
  rows.sort((a, b) =>
    (b.score?.overall ?? -1) - (a.score?.overall ?? -1) || (b.winRate ?? -1) - (a.winRate ?? -1) || b.reviews - a.reviews || a.id.localeCompare(b.id, 'en', { numeric: true }));
  let rank = 0;
  rows.forEach((row, i) => {
    if (!row.score) return void Object.assign(row, { rank: null, shared: false });
    if (!i || rows[i - 1].score.overall !== row.score.overall) rank = i + 1;
    row.rank = rank;
  });
  for (const row of rows) if (row.rank) row.shared = rows.filter(r => r.rank === row.rank).length > 1;
  return rows;
}
