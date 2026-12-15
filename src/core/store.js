/* === src/core/store.js — central zustand store: file tree, tabs, settings, UI === */
import { create } from "zustand";
import { nanoid } from "./ids";
import {
  isBinaryName, mediaKind, mimeFor,
} from "./languages";
import { DEFAULT_SETTINGS } from "./defaults";
import { loadSettings, saveSettings, loadExtensions, saveExtensions, loadWorkspace, saveWorkspace, clearWorkspace } from "./persistence";
import { disk } from "./fs";

/* ---------- pure tree helpers (exported for tests) ---------- */

let counter = 0;
export const newId = () => `n${Date.now().toString(36)}${(counter++).toString(36)}${nanoid()}`;

export function walk(nodes, fn) {
  for (const n of nodes) {
    fn(n);
    if (n.children) walk(n.children, fn);
  }
}

export function allFiles(nodes) {
  const out = [];
  walk(nodes, (n) => { if (n.type === "file") out.push(n); });
  return out;
}

export function findNode(nodes, id) {
  for (const n of nodes) {
    if (n.id === id) return n;
    if (n.children) {
      const f = findNode(n.children, id);
      if (f) return f;
    }
  }
  return null;
}

export function findNodeByPath(nodes, path) {
  const parts = String(path).split("/").filter(Boolean);
  let list = nodes;
  let node = null;
  for (const part of parts) {
    node = (list || []).find((n) => n.name.toLowerCase() === part.toLowerCase());
    if (!node) return null;
    list = node.children;
  }
  return node || null;
}

export function nodePath(node, parents = new Map()) {
  if (node._path) return node._path;
  const parent = parents.get(node.id);
  return parent ? `${nodePath(parent, parents)}/${node.name}` : node.name;
}

/* Build a path map (id → path) over the whole tree. Cheap enough per render. */
export function pathIndex(nodes) {
  const parents = new Map();
  const paths = new Map();
  const visit = (list, prefix) => {
    for (const n of list) {
      parents.set(n.id, null);
      const p = prefix ? `${prefix}/${n.name}` : n.name;
      paths.set(n.id, p);
      if (n.children) {
        for (const c of n.children) parents.set(c.id, n);
        visit(n.children, p);
      }
    }
  };
  visit(nodes, "");
  return paths;
}

export function flattenTree(nodes) {
  /* Serialization for persistence: paths + contents. (Fixes v4 bug #2 —
   * treeToFlatSkipLazy never existed.) */
  const paths = pathIndex(nodes);
  const files = [];
  walk(nodes, (n) => {
    if (n.type !== "file") return;
    files.push({
      path: paths.get(n.id),
      content: n.binary || !n.loaded ? null : (n.content ?? ""),
      binary: !!n.binary, mime: n.mime || null,
    });
  });
  return files;
}

/* Rebuild a tree from a flat file list. (Fixes v4 bug #1 — buildNodeTree
 * was called but never defined, killing workspace restore.) */
export function buildTreeFromFlat(files, opts = {}) {
  const root = [];
  const folders = new Map(); // path → node
  const ensureFolder = (dirPath) => {
    if (!dirPath) return null;
    if (folders.has(dirPath)) return folders.get(dirPath);
    const parts = dirPath.split("/");
    const name = parts[parts.length - 1];
    const parentPath = parts.slice(0, -1).join("/") || null;
    const parent = parentPath ? ensureFolder(parentPath) : null;
    const node = { id: newId(), type: "folder", name, children: [] };
    if (parent) parent.children.push(node);
    else root.push(node);
    folders.set(dirPath, node);
    return node;
  };
  for (const f of files || []) {
    if (!f || !f.path) continue;
    const parts = f.path.split("/");
    const name = parts.pop();
    const parent = parts.length ? ensureFolder(parts.join("/")) : null;
    const node = {
      id: newId(), type: "file", name,
      content: f.content ?? "", loaded: f.content != null || !f.path,
      binary: !!f.binary, mime: f.mime || mimeFor(name),
    };
    if (parent) parent.children.push(node);
    else root.push(node);
  }
  return root;
}

export function uniqueName(children, name) {
  const taken = new Set((children || []).map((c) => c.name.toLowerCase()));
  if (!taken.has(name.toLowerCase())) return name;
  const dot = name.lastIndexOf(".");
  const base = dot > 0 ? name.slice(0, dot) : name;
  const ext = dot > 0 ? name.slice(dot) : "";
  let i = 2;
  while (taken.has(`${base} ${i}${ext}`.toLowerCase())) i++;
  return `${base} ${i}${ext}`;
}

export function sortNodes(list) {
  return [...list].sort((a, b) => {
    if (a.type !== b.type) return a.type === "folder" ? -1 : 1;
    return a.name.localeCompare(b.name, undefined, { numeric: true });
  });
}

/* ---------- store ---------- */

const ls = typeof localStorage !== "undefined" ? localStorage : {
  getItem: () => null, setItem: () => {}, removeItem: () => {},
};

const storedSettings = (() => {
  try { return loadSettings(ls) || {}; } catch { return {}; }
})();

export const useStore = create((set, get) => ({
  /* --- project tree --- */
  files: [],
  projectName: "Workspace",
  fsMode: false,
  rootHandle: null,
  expanded: new Set(),

  /* --- tabs --- */
  tabs: [],          // file node ids
  activeId: null,
  viewModes: {},     // fileId → "editor" | "media" | "htmlcode" | "htmlprev"

  /* --- settings / extensions --- */
  settings: { ...DEFAULT_SETTINGS, ...storedSettings },
  extensions: (() => { try { return loadExtensions(ls) || []; } catch { return []; } })(),

  /* --- ui state --- */
  sidebarView: "explorer",
  sidebarVisible: true,
  terminalVisible: false,
  termLines: [{ cls: "t-sys", text: "Ban Code terminal — type `help` for commands. 🎄 v5.0" }],
  termHistory: [],
  toasts: [],
  dialog: null,           // {kind:'prompt'|'confirm'|'alert', ...}
  palette: null,          // {mode:'cmd'|'file'|'line', query, sel}
  contextMenu: null,      // {x, y, items}
  snow: !!storedSettings.snow,   // restored from settings so the overlay survives reloads
  zen: !!storedSettings.zenMode,
  search: { query: "", results: [], busy: false },
  cursor: { line: 1, col: 1, sel: 0 },
  monaco: null,
  editor: null,
  booted: false,
  bootToast: null,

  /* ================= project / tree ops ================= */

  async openProjectFolder() {
    const handle = await disk.pickFolder();
    if (!handle) return false;
    await get().loadDirectoryHandle(handle);
    return true;
  },

  async loadDirectoryHandle(handle) {
    try {
      const tree = await disk.readTree(handle);
      set({
        files: tree,
        projectName: handle.name,
        fsMode: true,
        rootHandle: handle,
        tabs: [], activeId: null, viewModes: {}, expanded: new Set([tree[0]?.id].filter(Boolean)),
      });
      get().toast(`Opened folder "${handle.name}" from disk`, "ok");
      saveWorkspace(ls, null); // disk projects don't need a content snapshot
      return true;
    } catch (err) {
      get().toast(`Could not open folder: ${err.message}`, "err");
      return false;
    }
  },

  /* In-memory project (fixes v4 bug #11: dropped folders now load fully) */
  loadFilesTree(tree, name = "Workspace") {
    set({ files: tree, projectName: name, fsMode: false, rootHandle: null, tabs: [], activeId: null, viewModes: {}, expanded: new Set() });
  },

  async importFileList(fileList, { intoId = null, name } = {}) {
    /* Reads every file up-front — never creates empty placeholders, so the
     * v4 data-loss bug (#9: lazy import writing empty files to disk) is gone. */
    const MAX_FILES = 5000;
    const MAX_BYTES = 2 * 1024 * 1024;
    const files = [...fileList].slice(0, MAX_FILES);
    const skipped = Math.max(0, fileList.length - MAX_FILES);
    const items = [];
    for (const f of files) {
      const rel = f.webkitRelativePath || f.name;
      const parts = rel.split("/").slice(name ? 1 : 0); // strip wrapper folder name
      if (isBinaryName(f.name)) {
        if (f.size > MAX_BYTES) { items.push({ path: parts.join("/"), binary: true, content: null }); continue; }
        const buf = await f.arrayBuffer();
        items.push({ path: parts.join("/"), binary: true, mime: mimeFor(f.name), data: new Uint8Array(buf), content: null });
      } else {
        const text = await f.text();
        items.push({ path: parts.join("/"), content: text });
      }
    }
    const tree = buildTreeFromFlat(items);
    if (intoId) {
      const parent = findNode(get().files, intoId);
      if (!parent || parent.type !== "folder") return { count: 0, skipped };
      const nodes = tree;
      for (const n of nodes) {
        n.name = uniqueName(parent.children, n.name);
        parent.children.push(n);
      }
      await disk.syncAll(get().files, get().rootHandle);
      return { count: items.length, skipped };
    }
    set({
      files: tree, projectName: name || "Imported Project", fsMode: false,
      rootHandle: null, tabs: [], activeId: null, viewModes: {}, expanded: new Set(),
    });
    return { count: items.length, skipped };
  },

  newFile(name, content = "", folderId = null) {
    const { files, fsMode } = get();
    let parentList = files;
    let parent = null;
    if (folderId) {
      parent = findNode(files, folderId);
      if (!parent || parent.type !== "folder") return null;
      parentList = parent.children;
    }
    const finalName = uniqueName(parentList, name || `untitled-${new Date().toISOString().slice(0, 10)}.txt`);
    const node = {
      id: newId(), type: "file", name: finalName,
      content, loaded: true,
      binary: isBinaryName(finalName), mime: mimeFor(finalName),
    };
    parentList.push(node);
    set({ files: [...files] });
    if (fsMode && disk.writable(get().rootHandle)) {
      disk.writeTree(get().files, get().rootHandle).catch(() => {});
    }
    get().openFile(node.id);
    get().schedulePersist();
    return node;
  },

  newFolder(name, folderId = null) {
    const { files, fsMode } = get();
    let parentList = files;
    if (folderId) {
      const parent = findNode(files, folderId);
      if (!parent || parent.type !== "folder") return null;
      parentList = parent.children;
    }
    const node = { id: newId(), type: "folder", name: uniqueName(parentList, name || "New Folder"), children: [] };
    parentList.push(node);
    set({ files: [...files] });
    if (fsMode && disk.writable(get().rootHandle)) disk.writeTree(get().files, get().rootHandle).catch(() => {});
    get().schedulePersist();
    return node;
  },

  renameNode(id, newName) {
    const node = findNode(get().files, id);
    if (!node || !newName || node.name === newName) return;
    const siblings = getSiblingList(get().files, id);
    node.name = uniqueName(siblings.filter((s) => s.id !== id), newName.trim() || node.name);
    if (node.type === "file") {
      node.binary = isBinaryName(node.name);
      node.mime = mimeFor(node.name);
    }
    set({ files: [...get().files] });
    if (get().fsMode && disk.writable(get().rootHandle)) disk.writeTree(get().files, get().rootHandle).catch(() => {});
    get().schedulePersist();
  },

  async deleteNode(id) {
    const { files, tabs, activeId, fsMode } = get();
    const node = findNode(files, id);
    if (!node) return;
    const doomed = new Set();
    walk([node], (n) => doomed.add(n.id));
    const removeRec = (list) => list.filter((n) => {
      if (doomed.has(n.id)) return false;
      if (n.children) n.children = removeRec(n.children);
      return true;
    });
    const nextTabs = tabs.filter((t) => !doomed.has(t));
    set({
      files: removeRec([...files]),
      tabs: nextTabs,
      activeId: doomed.has(activeId) ? (nextTabs[nextTabs.length - 1] || null) : activeId,
    });
    if (fsMode && disk.writable(get().rootHandle)) {
      try { await disk.deletePath(node); } catch { /* deleted in memory only */ }
    }
    get().schedulePersist();
  },

  /* v4 bug #6 fix: duplicate + copy path now exist and work. */
  async duplicateNode(id) {
    const { files } = get();
    const node = findNode(files, id);
    if (!node) return;
    const copy = deepCopy(node);
    renameAllIds(copy);
    const siblings = getSiblingList(files, id);
    copy.name = uniqueName(siblings, node.type === "folder" ? `${node.name} copy` : withSuffix(node.name, " copy"));
    siblings.push(copy);
    set({ files: [...files] });
    if (get().fsMode && disk.writable(get().rootHandle)) {
      await disk.writeTree(get().files, get().rootHandle).catch(() => {});
    }
    get().toast(`Duplicated ${node.name}`, "ok");
    get().schedulePersist();
  },

  copyNodePath(id) {
    const paths = pathIndex(get().files);
    const p = paths.get(id);
    if (p) navigator.clipboard?.writeText(p).catch(() => {});
    get().toast(`Copied path: ${p}`, "ok");
  },

  toggleFolder(id) {
    const exp = new Set(get().expanded);
    exp.has(id) ? exp.delete(id) : exp.add(id);
    set({ expanded: exp });
  },

  /* ================= tabs & editor ================= */

  openFile(id) {
    const node = findNode(get().files, id);
    if (!node || node.type !== "file") return;
    const { tabs } = get();
    const next = tabs.includes(id) ? tabs : [...tabs, id];
    let viewModes = get().viewModes;
    if (mediaKind(node.name) && !viewModes[id]) {
      viewModes = { ...viewModes, [id]: "media" };
    } else if (extOfName(node.name) === "html" && !viewModes[id]) {
      viewModes = { ...viewModes, [id]: "htmlprev" };
    }
    set({ tabs: next, activeId: id, viewModes });
    get().schedulePersist();
  },

  closeTab(id) {
    const { tabs, activeId } = get();
    const idx = tabs.indexOf(id);
    const next = tabs.filter((t) => t !== id);
    set({
      tabs: next,
      activeId: activeId === id ? (next[Math.min(idx, next.length - 1)] || null) : activeId,
    });
    get().schedulePersist();
  },

  closeOthers(id) { set({ tabs: [id], activeId: id }); get().schedulePersist(); },
  closeAllTabs() { set({ tabs: [], activeId: null }); get().schedulePersist(); },

  setViewMode(fileId, mode) {
    set({ viewModes: { ...get().viewModes, [fileId]: mode } });
    get().schedulePersist();
  },

  setContent(id, content) {
    const node = findNode(get().files, id);
    if (!node || node.content === content) return;
    node.content = content;
    node.loaded = true;
    node.dirty = !get().fsMode; // disk mode saves on the fly; memory marks dirty
    set({ files: [...get().files] });
    if (get().settings.autoSave) get().saveFile(id, { silent: true });
  },

  markSaved(id) {
    const node = findNode(get().files, id);
    if (node?.dirty) { node.dirty = false; set({ files: [...get().files] }); }
  },

  async saveFile(id, { silent = false } = {}) {
    const { files, fsMode, rootHandle, settings } = get();
    const node = findNode(files, id);
    if (!node || node.type !== "file") return false;
    if (settings.trimTrailingWhitespace && typeof node.content === "string") {
      node.content = node.content.replace(/[ \t]+$/gm, "");
    }
    if (settings.formatOnSave && !node.binary) {
      try { get().editor?.getAction("editor.action.formatDocument")?.run(); } catch { /* no formatter */ }
    }
    if (fsMode && disk.writable(rootHandle)) {
      const ok = await disk.writeFile(node, rootHandle).catch(() => false);
      if (!ok && !silent) { get().toast(`Failed saving ${node.name} to disk`, "err"); return false; }
    }
    get().schedulePersist();
    if (!silent) get().toast(`Saved ${node.name}`, "ok");
    return true;
  },

  async saveAll() {
    const ids = allFiles(get().files).filter((n) => n.dirty).map((n) => n.id);
    for (const id of ids) await get().saveFile(id, { silent: true });
    get().toast("Saved all files", "ok");
  },

  /* ================= persistence ================= */

  _persistTimer: null,
  schedulePersist() {
    if (!get().settings.restoreSession) return;
    clearTimeout(get()._persistTimer);
    get()._persistTimer = setTimeout(() => {
      const { files, tabs, activeId, projectName, fsMode, rootHandle } = get();
      if (fsMode) {
        // Disk mode: persist only UI state (open tab paths), never contents.
        const paths = pathIndex(files);
        saveWorkspace(ls, {
          fsMode: true, rootName: rootHandle?.name || projectName,
          tabs: tabs.map((id) => paths.get(id)).filter(Boolean),
          activePath: paths.get(activeId) || null,
        });
      } else {
        saveWorkspace(ls, {
          fsMode: false, projectName, files: flattenTree(files),
          tabs: tabs.map((id) => pathIndex(files).get(id)).filter(Boolean),
          activePath: pathIndex(files).get(activeId) || null,
        });
      }
    }, 600);
  },

  restoreWorkspace() {
    /* (Fixes v4 bugs #1 & #4: restore actually works now, tab paths resolve.) */
    const snap = loadWorkspace(ls);
    if (!snap) return false;
    try {
      if (snap.fsMode) {
        set({ projectName: snap.rootName || "Workspace" });
        // Real handle re-pick happens on boot; show a hint instead.
        get().toast(`Last session used disk folder "${snap.rootName}" — use File → Open Folder to reopen it`, "info");
        return false;
      }
      const tree = buildTreeFromFlat(snap.files || []);
      const paths = pathIndex(tree); // id → path; build the reverse map for restore
      const byPath = new Map([...paths.entries()].map(([id, p]) => [p.toLowerCase(), id]));
      const tabs = (snap.tabs || []).map((p) => byPath.get(String(p).toLowerCase())).filter(Boolean);
      const activeId = snap.activePath ? (byPath.get(String(snap.activePath).toLowerCase()) || null) : (tabs[0] || null);
      set({
        files: tree, projectName: snap.projectName || "Workspace",
        fsMode: false, rootHandle: null,
        tabs, activeId: activeId && tabs.includes(activeId) ? activeId : (tabs[0] || null),
        expanded: new Set(),
      });
      return tabs.length > 0 || (snap.files || []).length > 0;
    } catch {
      return false;
    }
  },

  clearSession() { clearWorkspace(ls); set({ files: [], tabs: [], activeId: null, projectName: "Workspace", fsMode: false, rootHandle: null }); },

  /* ================= settings & extensions ================= */

  setSetting(key, value) {
    const settings = { ...get().settings, [key]: value };
    const patch = { settings };
    /* zenMode / snow live as UI flags (store.zen / store.snow) — keep them in
     * sync so the Settings checkboxes and ban.zenMode() actually take effect. */
    if (key === "zenMode") patch.zen = !!value;
    if (key === "snow") patch.snow = !!value;
    set(patch);
    saveSettings(ls, settings);
    get().schedulePersist();
  },
  resetSettings() {
    set({ settings: { ...DEFAULT_SETTINGS }, zen: false, snow: false });
    saveSettings(ls, DEFAULT_SETTINGS);
  },

  installExtension(manifest) {
    const list = get().extensions.filter((e) => e.id !== manifest.id);
    list.push({ ...manifest, installedAt: Date.now() });
    set({ extensions: list });
    saveExtensions(ls, list);
    /* v4 parity: a manifest's settingsDefaults take effect on install, but
     * only for keys the user has NOT customized away from the built-ins. */
    const declared = manifest.contributes?.settingsDefaults || {};
    const settings = { ...get().settings };
    let changed = false;
    for (const [k, v] of Object.entries(declared)) {
      if (settings[k] === DEFAULT_SETTINGS[k] && settings[k] !== v) { settings[k] = v; changed = true; }
    }
    if (changed) { set({ settings }); saveSettings(ls, settings); }
  },
  uninstallExtension(id) {
    const list = get().extensions.filter((e) => e.id !== id);
    set({ extensions: list });
    saveExtensions(ls, list);
    // If its theme is active, fall back to a built-in.
    if (!list.some((e) => e.contributes?.themes?.some((t) => t.id === get().settings.theme)) &&
        !Object.keys(BUILTIN_KEYS).includes(get().settings.theme)) {
      get().setSetting("theme", "ban-dark");
    }
  },

  /* ================= ui actions ================= */

  toast(text, kind = "info", ms = 3200) {
    const id = newId();
    const k = kind === "success" ? "ok" : kind; // v4 extensions use "success"
    set({ toasts: [...get().toasts, { id, text, kind: k }] });
    setTimeout(() => set({ toasts: get().toasts.filter((t) => t.id !== id) }), ms);
  },

  setSidebarView(v) {
    const s = get();
    if (s.sidebarView === v && s.sidebarVisible) set({ sidebarVisible: false });
    else set({ sidebarView: v, sidebarVisible: true });
  },
  toggleSidebar() { set({ sidebarVisible: !get().sidebarVisible }); },
  toggleTerminal() { set({ terminalVisible: !get().terminalVisible }); },
  toggleZen() {
    const zen = !get().zen;
    const settings = { ...get().settings, zenMode: zen }; // keep the Settings checkbox in sync
    set({ zen, settings });
    saveSettings(ls, settings);
  },
  toggleSnow() {
    const snow = !get().snow;
    const settings = { ...get().settings, snow }; // keep the Settings checkbox in sync
    set({ snow, settings });
    saveSettings(ls, settings);
  },
  termPrint(text, cls = "t-out") {
    set({ termLines: [...get().termLines, { cls, text }] });
  },
  cursorMove(cursor) { set({ cursor }); },

  promptDialog(opts) {
    return new Promise((resolve) => set({ dialog: { ...opts, kind: "prompt", resolve } }));
  },
  confirmDialog(opts) {
    return new Promise((resolve) => set({ dialog: { ...opts, kind: "confirm", resolve } }));
  },
  alertDialog(opts) {
    return new Promise((resolve) => set({ dialog: { ...opts, kind: "alert", resolve } }));
  },
  closeDialog(result) {
    const d = get().dialog;
    set({ dialog: null });
    d?.resolve?.(result);
  },
  openPalette(mode, initial = "") { set({ palette: { mode, query: initial, sel: 0 } }); },
  closePalette() { set({ palette: null }); },
  openContextMenu(x, y, items) { set({ contextMenu: { x, y, items } }); },
  closeContextMenu() { set({ contextMenu: null }); },
}));

/* ---------- helpers ---------- */

const BUILTIN_KEYS = { "ban-dark": 1, "ban-light": 1, "ban-contrast": 1, "ban-frost": 1 };

function getSiblingList(files, id) {
  const paths = pathIndex(files);
  // find parent children array containing id
  const findList = (list) => {
    if (list.some((n) => n.id === id)) return list;
    for (const n of list) {
      if (n.children) {
        const f = findList(n.children);
        if (f) return f;
      }
    }
    return null;
  };
  return findList(files) || files;
}

function withSuffix(name, suffix) {
  const dot = name.lastIndexOf(".");
  return dot > 0 ? `${name.slice(0, dot)}${suffix}${name.slice(dot)}` : `${name}${suffix}`;
}

function deepCopy(node) {
  const copy = { ...node };
  if (copy.data instanceof Uint8Array) copy.data = new Uint8Array(copy.data);
  copy.children = node.children ? node.children.map(deepCopy) : undefined;
  return copy;
}

function renameAllIds(node) {
  node.id = newId();
  for (const c of node.children || []) renameAllIds(c);
}

export const extOfName = (name) => {
  const i = String(name).lastIndexOf(".");
  return i > 0 ? name.slice(i + 1).toLowerCase() : String(name).toLowerCase();
};
