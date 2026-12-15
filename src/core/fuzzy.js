/* === src/core/fuzzy.js — fuzzy matcher used by the command palette & quick open === */

/*
 * Scores a candidate string against a query. Returns null when the candidate
 * does not match. Higher is better. Case-insensitive; subsequence matching with
 * bonuses for consecutive and word-boundary hits.
 */
export function fuzzyScore(candidate, query) {
  if (!query) return 0;
  const c = candidate.toLowerCase();
  const q = query.toLowerCase();
  let score = 0;
  let ci = 0;
  let prevHit = -2;
  for (let qi = 0; qi < q.length; qi++) {
    const ch = q[qi];
    if (ch === " ") { score += 4; continue; } // spaced query chars rank lower
    const idx = c.indexOf(ch, ci);
    if (idx === -1) return null;
    score += 10;
    if (idx === prevHit + 1) score += 8; // consecutive
    if (idx === 0 || "/\\-_. ".includes(c[idx - 1])) score += 6; // boundary
    if (idx === ci && qi > 0 && q[qi - 1] !== " ") score += 2;
    prevHit = idx;
    ci = idx + 1;
  }
  // Prefer shorter candidates and matches that start early.
  score -= Math.min(candidate.length, 40) * 0.05;
  score -= c.indexOf(q[0].toLowerCase()) === -1 ? 0 : c.indexOf(q[0].toLowerCase()) * 0.1;
  return score;
}

/*
 * Returns character index positions of query chars in candidate (for
 * underline highlighting) or null when there is no match.
 */
export function fuzzyIndices(candidate, query) {
  if (!query) return [];
  const c = candidate.toLowerCase();
  const q = query.toLowerCase();
  const idxs = [];
  let ci = 0;
  for (const ch of q) {
    if (ch === " ") continue;
    const idx = c.indexOf(ch, ci);
    if (idx === -1) return null;
    idxs.push(idx);
    ci = idx + 1;
  }
  return idxs;
}

export function fuzzyFilter(items, query, getText, limit = 200) {
  const q = (query || "").trim();
  const out = [];
  for (const item of items) {
    const text = getText(item);
    const score = fuzzyScore(text, q);
    if (score === null) continue;
    out.push({ item, score });
  }
  out.sort((a, b) => b.score - a.score);
  return out.slice(0, limit).map((e) => e.item);
}
