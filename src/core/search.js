/* === src/core/search.js — project-wide search (v5: correct highlight escaping) === */
import { useStore } from "./store";
import { allFiles, pathIndex } from "./store";
import { isBinaryName } from "./languages";

export function escRegex(s) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/*
 * v4 bug #19 fixed: we locate matches on the RAW line, then escape both
 * parts for display, so HTML entities in code (like `&amp;`) highlight right.
 * Returns display-safe segments: [{ text, hit }].
 */
export function segmentsFor(rawLine, query, caseSensitive = false) {
  if (!query) return [{ text: rawLine, hit: false }];
  const flags = caseSensitive ? "g" : "gi";
  const re = new RegExp(escRegex(query), flags);
  const segs = [];
  let last = 0;
  for (const m of rawLine.matchAll(re)) {
    if (m.index > last) segs.push({ text: rawLine.slice(last, m.index), hit: false });
    segs.push({ text: m[0], hit: true });
    last = m.index + m[0].length;
    if (m[0].length === 0) break; // safety for empty query
  }
  if (last < rawLine.length) segs.push({ text: rawLine.slice(last), hit: false });
  return segs;
}

export async function runProjectSearch(query, { max = 400 } = {}) {
  const s = useStore.getState();
  if (!query.trim()) return [];
  const q = query.toLowerCase();
  const paths = pathIndex(s.files);
  const results = [];
  for (const f of allFiles(s.files)) {
    if (f.binary || typeof f.content !== "string") continue;
    if (results.length >= max) break;
    const lines = f.content.split("\n");
    for (let i = 0; i < lines.length && results.length < max; i++) {
      const line = lines[i];
      const idx = line.toLowerCase().indexOf(q);
      if (idx !== -1) {
        results.push({
          fileId: f.id, path: paths.get(f.id) || f.name, line: i + 1, text: line,
        });
      }
    }
  }
  return results;
}
