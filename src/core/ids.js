/* === src/core/ids.js — tiny random id helper === */
const CHARS = "abcdefghijklmnopqrstuvwxyz0123456789";
export function nanoid(len = 6) {
  let out = "";
  for (let i = 0; i < len; i++) out += CHARS[Math.floor(Math.random() * CHARS.length)];
  return out;
}
