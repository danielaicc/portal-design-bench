// The wall on the home page: every design hangs from a scale at the height of its score.
// This decides which column each one hangs in, so that no two overlap.

export const ENOUGH = 3; // picks a design needs before its head-to-head record says anything

/** How high a design hangs, from 1 to 5: one of its scores, or its share of won picks. Null when there is too little to go on. */
export const height = (d, by) => by === 'duel' ? (d.duels >= ENOUGH ? 1 + 4 * d.winRate : null) : d.score?.[by] ?? null;

/** values: scores from high to low. reach: how far apart two scores must be to share a column. Returns a column for each. */
export function hang(values, reach = 1) {
  const lowest = [];
  return values.map(value => {
    let column = lowest.findIndex(low => low - value >= reach - 1e-6);
    if (column < 0) column = lowest.length;
    lowest[column] = value;
    return column;
  });
}

/** One picture size that works for every way of sorting. A crowded wall gets a longer scale before it gets smaller pictures. */
export function planWall(lists, wanted = 10) {
  const plans = [1, 2 / 3, 1 / 2, 1 / 3].map(reach => ({ reach, columns: Math.max(1, ...lists.map(l => Math.max(0, ...hang([...l].sort((a, b) => b - a), reach)) + 1)) }));
  return plans.find(p => p.columns <= wanted) ?? plans.reduce((a, b) => b.columns < a.columns ? b : a);
}
