/* === src/core/extensions.js — JSON extension runtime + the `ban` API (v5) === */

/*
 * Manifest shape (v4-compatible):
 * {
 *   id, name, version, publisher, description, icon,
 *   activationEvents: ["onStartup"], startupCommands: ["cmd.id"],
 *   contributes: {
 *     themes: [{ id, label, kind, colors, monaco }],
 *     ui: { colors, radius, fonts, brand, css, hide },
 *     snippets: { language: [{ prefix, body, description }] },
 *     commands: [{ id, title, action: "javascript"|"multi"|"theme"|"setSetting"|"copy"|"openUrl"|"zenMode"|"format"|"newFile"|"save"|"toggleSnow"|"toggleTerminal", arg }],
 *     languages: [{ id, extensions: [] }],
 *     fileIcons: { ext: "emoji" },
 *     menus: { "file": [...], "edit": [...], "view": [...], "help": [...] },
 *     statusBarItems: [{ id, text, tooltip, command, alignment }],
 *     terminalCommands: [{ name, description, output | command }],
 *     keybindings: [{ key, command, title }],
 *     settingsDefaults: { setting: value },
 *   }
 * }
 */

import { useStore } from "./store";
import { allFiles as allFilesSt, findNodeByPath as findNodeByPathSt } from "./store";

export function validateManifest(m) {
  if (!m || typeof m !== "object") return "Manifest is not an object";
  if (!m.name) return "Missing `name`";
  if (!m.contributes || typeof m.contributes !== "object") return "Missing `contributes` — nothing to install";
  if (m.contributes.files) {
    return "This looks like a legacy project file, not an extension (use File → Import Legacy Project)";
  }
  return null;
}

export function normalizeManifest(raw) {
  return {
    id: raw.id || raw.name?.toLowerCase().replace(/\s+/g, "-") || `ext-${Date.now()}`,
    name: raw.name,
    version: raw.version || "1.0.0",
    publisher: raw.publisher || "unknown",
    description: raw.description || "",
    icon: raw.icon || "🧩",
    activationEvents: raw.activationEvents || [],
    startupCommands: raw.startupCommands || [],
    contributes: raw.contributes || {},
  };
}

/* Aggregate contributions across installed extensions. */
export function collectContributions(extensions) {
  const out = {
    themes: [], commands: [], snippets: {}, languages: [], fileIcons: {},
    menus: {}, statusBarItems: [], terminalCommands: [], keybindings: [],
    views: [], activityBarButtons: [], uiColors: {}, uiList: [], css: [],
    settingsDefaults: {},
  };
  for (const e of extensions) {
    const c = e.contributes || {};
    (c.themes || []).forEach((t) => out.themes.push({ ...t, extId: e.id }));
    (c.commands || []).forEach((cmd) => out.commands.push({ ...cmd, extId: e.id }));
    Object.entries(c.snippets || {}).forEach(([lang, snips]) => {
      out.snippets[lang] = [...(out.snippets[lang] || []), ...(Array.isArray(snips) ? snips : [])];
    });
    (c.languages || []).forEach((l) => out.languages.push(l));
    Object.assign(out.fileIcons, c.fileIcons || {});
    /* v4 manifests ship menus two ways: {file:[…], view:[…]} or
     * [{menu:"view", items:[…]}, {label:"🎨 Studio", items:[…]}] — normalize. */
    if (Array.isArray(c.menus)) {
      for (const entry of c.menus) {
        const key = entry.menu ? String(entry.menu).toLowerCase() : String(entry.label || "custom");
        out.menus[key] = [...(out.menus[key] || []), ...(entry.items || []).map((i) => ({ ...i, extId: e.id }))];
      }
    } else {
      Object.entries(c.menus || {}).forEach(([menu, items]) => {
        out.menus[menu] = [...(out.menus[menu] || []), ...items.map((i) => ({ ...i, extId: e.id }))];
      });
    }
    (c.statusBarItems || []).forEach((i) => out.statusBarItems.push({ ...i, extId: e.id }));
    /* v4 manifests ship terminalCommands as an object map too:
     * {"git-status": "Clean ✓"} or {"name": {output}} — normalize. */
    if (Array.isArray(c.terminalCommands)) {
      c.terminalCommands.forEach((t) => out.terminalCommands.push({ ...t, extId: e.id }));
    } else {
      Object.entries(c.terminalCommands || {}).forEach(([name, v]) => {
        if (typeof v === "string") out.terminalCommands.push({ name, output: v, extId: e.id });
        else out.terminalCommands.push({ name, ...v, extId: e.id });
      });
    }
    (c.keybindings || []).forEach((k) => out.keybindings.push({ ...k, extId: e.id }));
    (c.views || []).forEach((v) => out.views.push({ ...v, extId: e.id }));
    (c.activityBarButtons || []).forEach((b) => out.activityBarButtons.push({ ...b, extId: e.id }));
    Object.assign(out.uiColors, c.ui?.colors || {});
    if (c.ui) out.uiList.push({ extId: e.id, ui: c.ui });
    if (c.ui?.css) out.css.push(c.ui.css);
    Object.assign(out.settingsDefaults, c.settingsDefaults || {});
  }
  return out;
}

/* ---- The `ban` API exposed to extension JavaScript commands ---- */

export function createBanApi(runCommand) {
  const s = useStore;
  const getState = () => s.getState();
  const activeFile = () => {
    const st = getState();
    return st.files && findFileIn(st.files, st.activeId);
  };
  return {
    version: "5.0.2",
    toast: (msg, kind) => getState().toast(String(msg), kind || "info"),
    state: () => {
      const st = getState();
      return {
        project: st.projectName,
        fsMode: st.fsMode,
        openFiles: st.tabs.length,
        activeFile: activeFile()?.name || null,
        theme: st.settings.theme,
        snow: st.snow,
        zen: st.zen,
        extensions: st.extensions.map((e) => e.name),
        settings: { ...st.settings },
      };
    },
    activeFile: () => {
      const f = activeFile();
      return f ? { name: f.name, content: f.content ?? "" } : null;
    },
    getText: () => activeFile()?.content ?? "",
    getSelection: () => {
      const ed = getState().editor;
      if (!ed) return "";
      const sel = ed.getSelection();
      return ed.getModel()?.getValueInRange(sel) ?? "";
    },
    insert: (text) => {
      const ed = getState().editor;
      if (!ed) return false;
      const sel = ed.getSelection();
      ed.executeEdits("ban", [{ range: sel, text: String(text), forceMoveMarkers: true }]);
      return true;
    },
    replaceText: (text) => {
      const f = activeFile();
      if (!f) return false;
      getState().setContent(f.id, String(text));
      return true;
    },
    openFile: (name) => {
      const st = getState();
      const node = findNodeByPathSt(st.files, name) || allFilesSt(st.files).find((f) => f.name === name);
      if (node) { st.openFile(node.id); return true; }
      return false;
    },
    newFile: (name, content) => { getState().newFile(name, content || ""); return true; },
    save: () => { const f = activeFile(); if (f) getState().saveFile(f.id); },
    setTheme: (themeId) => getState().setSetting("theme", themeId),
    theme: (themeId) => {
      if (themeId === undefined) return getState().settings.theme;
      getState().setSetting("theme", themeId);
      return true;
    },
    setSetting: (key, value) => getState().setSetting(key, value),
    setting: (key, value) => (value === undefined ? getState().settings[key] : (getState().setSetting(key, value), true)),
    getSetting: (key) => getState().settings[key],
    setUiColor: (key, value) => { /* runtime ui override */ getState().toast(`ui color ${key} requires an extension manifest`, "info"); },
    files: () => {
      const st = getState();
      return allFilesSt(st.files).map((f) => ({ name: f.name, binary: !!f.binary }));
    },
    copy: (text) => { navigator.clipboard?.writeText(String(text)); return true; },
    openUrl: (url) => { window.open(url, "_blank", "noopener"); return true; },
    zenMode: (on) => getState().setSetting("zenMode", on != null ? !!on : !getState().settings.zenMode),
    toggleSnow: () => { getState().toggleSnow(); return getState().snow; },
    terminal: {
      print: (text, cls) => getState().termPrint(String(text), cls || "t-out"),
      clear: () => useStore.setState({ termLines: [] }),
      setVisible: (v) => useStore.setState({ terminalVisible: !!v }),
    },
    exec: (commandId, arg) => runCommand(commandId, arg),
  };
}

function findFileIn(nodes, id) {
  for (const n of nodes) {
    if (n.id === id) return n;
    if (n.children) {
      const f = findFileIn(n.children, id);
      if (f) return f;
    }
  }
  return null;
}

/* Run an extension/built-in command by id. */
export async function runCommandById(commands, id, arg) {
  const cmd = commands.find((c) => c.id === id);
  if (!cmd) return false;
  const ban = createBanApi((cid, carg) => runCommandById(commands, cid, carg));
  await executeAction(cmd, arg, ban, (cid, carg) => runCommandById(commands, cid, carg));
  return true;
}

export async function executeAction(cmd, arg, ban, runCommand) {
  const action = cmd.action || "javascript";
  const a = arg !== undefined ? arg : cmd.arg;
  switch (action) {
    case "javascript":
      try {
        const fn = new Function("ban", String(a ?? ""));
        await fn(ban);
      } catch (err) {
        useStore.getState().toast(`Extension "${cmd.title}" failed: ${err.message}`, "err");
      }
      break;
    case "multi": {
      for (const step of Array.isArray(a) ? a : []) {
        if (typeof step === "string") await runCommand(step);
        else if (step?.command) await runCommand(step.command, step.arg);
      }
      break;
    }
    case "theme": useStore.getState().setSetting("theme", a); break;
    case "setSetting": {
      const [k, v] = Array.isArray(a) ? a : [a, true];
      useStore.getState().setSetting(k, v);
      break;
    }
    case "copy": navigator.clipboard?.writeText(String(a ?? "")); break;
    case "openUrl": window.open(a, "_blank", "noopener"); break;
    case "zenMode": useStore.getState().toggleZen(); break;
    case "format": useStore.getState().editor?.getAction("editor.action.formatDocument")?.run(); break;
    case "newFile": useStore.getState().newFile(a || "untitled.txt", ""); break;
    case "save": useStore.getState().saveAll(); break;
    case "toggleSnow": useStore.getState().toggleSnow(); break;
    case "toggleTerminal": useStore.getState().toggleTerminal(); break;
    default:
      useStore.getState().toast(`Unknown action "${action}" in command "${cmd.id}"`, "err");
  }
}
