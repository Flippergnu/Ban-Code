/* === src/core/persistence.js — settings / extensions / workspace snapshots (localStorage) === */

const K_SETTINGS = "ban.settings";
const K_EXT = "ban.extensions";
const K_WORKSPACE = "ban.workspace.v5";

function read(ls, key, fallback = null) {
  try {
    const raw = ls.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}
function write(ls, key, value) {
  try {
    ls.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false; // quota exceeded — snapshots may be big
  }
}

export const loadSettings = (ls) => read(ls, K_SETTINGS);
export const saveSettings = (ls, s) => write(ls, K_SETTINGS, s);
export const loadExtensions = (ls) => read(ls, K_EXT, []);
export const saveExtensions = (ls, e) => write(ls, K_EXT, e);

export function saveWorkspace(ls, snap) {
  if (!snap) { ls.removeItem(K_WORKSPACE); return; }
  write(ls, K_WORKSPACE, snap);
}

export function loadWorkspace(ls) {
  return read(ls, K_WORKSPACE);
}

export function clearWorkspace(ls) {
  ls.removeItem(K_WORKSPACE);
}
