import React, { useEffect, useMemo, useRef } from "react";
import { useStore } from "./core/store";
import { cssVarsFor, registerMonacoTheme, themeDef, monacoThemeName } from "./core/themes";
import { collectContributions, createBanApi, executeAction, normalizeManifest, validateManifest } from "./core/extensions";
import { handleGlobalShortcut } from "./core/shortcuts";
import { runProjectSearch } from "./core/search";
import TitleBar from "./components/TitleBar.jsx";
import ActivityBar from "./components/ActivityBar.jsx";
import Sidebar from "./components/Sidebar.jsx";
import EditorArea from "./components/EditorArea.jsx";
import Terminal from "./components/Terminal.jsx";
import StatusBar from "./components/StatusBar.jsx";
import Palette from "./components/Palette.jsx";
import Dialog from "./components/Dialog.jsx";
import Toasts from "./components/Toasts.jsx";
import ContextMenu from "./components/ContextMenu.jsx";
import Snow from "./components/Snow.jsx";
import { unzipFiles } from "./core/zip";
import { isBinaryName } from "./core/languages";
import { FESTIVE_GREETINGS } from "./core/xmas";

export default function App() {
  const s = useStore();
  const dropCounter = useRef(0); // v4 bug #12 fixed: enter/leave pairing
  const dragVisible = useStore((st) => st._dragging);
  const ctx = useMemo(() => ({ save: () => s.activeId && s.saveFile(s.activeId), newFile: () => s.newFile("untitled.js", "") }), [s.activeId]);

  /* ---------- theme: apply CSS vars + register Monaco themes ---------- */
  useEffect(() => {
    const vars = cssVarsFor(s.settings.theme, s.extensions);
    const root = document.documentElement;
    const setVar = (k, v) => { if (v) root.style.setProperty(k, v); };
    for (const [k, v] of Object.entries(vars)) setVar(k, v);

    /* Extension `ui` reskinning applies ONLY while that extension's theme is
     * active (v4 rule — prevents colors leaking into built-in themes). */
    const activeExt = s.extensions.find((e) =>
      e.contributes?.themes?.some((t) => t.id === s.settings.theme)
    );
    const ui = activeExt?.contributes?.ui;
    const semantic = { accent: "--accent", titlebar: "--title-bg", sidebar: "--side-bg", activity: "--act-bg", background: "--bg", foreground: "--fg" };
    for (const [key, cssVar] of Object.entries(semantic)) {
      setVar(cssVar, ui?.[key]);
      setVar(cssVar, ui?.colors?.[key]);
      setVar(cssVar, ui?.colors?.[cssVar]);
    }
    setVar("--radius", ui?.radius ? `${ui.radius}px` : null);

    /* inject extension custom css */
    let style = document.getElementById("ext-css");
    const cssText = (activeExt?.contributes?.ui?.css ? [activeExt.contributes.ui.css] : []).join("\n");
    if (cssText) {
      if (!style) {
        style = document.createElement("style");
        style.id = "ext-css";
        document.head.appendChild(style);
      }
      style.textContent = cssText;
    } else if (style) style.remove();

    const def = themeDef(s.settings.theme, s.extensions);
    if (s.monaco) {
      registerMonacoTheme(s.monaco, s.settings.theme, def);
      // Re-apply: @monaco-editor/react may have mounted before the theme was defined.
      try { s.monaco.editor.setTheme(monacoThemeName(s.settings.theme)); } catch { /* not mounted yet */ }
    }
  }, [s.settings.theme, s.extensions, s.monaco]);

  /* ---------- global shortcuts ---------- */
  useEffect(() => {
    const onKey = (e) => {
      if (handleGlobalShortcut(e, ctx)) return;
      // extension keybindings
      const contrib = collectContributions(s.extensions);
      for (const kb of contrib.keybindings) {
        const normalized = kb.key.replace("Ctrl+", "Mod+").replace("Cmd+", "Mod+");
        const parts = normalized.split("+");
        const needMod = parts.includes("Mod");
        const key = parts[parts.length - 1];
        if (needMod === (e.ctrlKey || e.metaKey) && key.toLowerCase() === e.key.toLowerCase()) {
          e.preventDefault();
          const cmd = contrib.commands.find((c) => c.id === kb.command);
          if (cmd) executeAction(cmd, kb.arg, createBanApi(runCmd), runCmd);
          return;
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [s.extensions, ctx]);

  /* ---------- stop browser defaults ---------- */
  useEffect(() => {
    const stop = (e) => {
      if ((e.ctrlKey || e.metaKey) && ["s", "n", "w", "p"].includes(e.key.toLowerCase())) e.preventDefault();
    };
    window.addEventListener("keydown", stop);
    return () => window.removeEventListener("keydown", stop);
  }, []);

  /* ---------- drag & drop import (fixed counter logic) ---------- */
  const onDragEnter = (e) => {
    e.preventDefault();
    dropCounter.current++;
    useStore.setState({ _dragging: true });
  };
  const onDragOver = (e) => e.preventDefault();
  const onDragLeave = (e) => {
    e.preventDefault();
    dropCounter.current = Math.max(0, dropCounter.current - 1);
    if (dropCounter.current === 0) useStore.setState({ _dragging: false });
  };
  const onDrop = async (e) => {
    e.preventDefault();
    dropCounter.current = 0;
    useStore.setState({ _dragging: false });
    try {
      /* extension JSON? */
      const jsonFile = [...(e.dataTransfer.files || [])].find((f) => f.name.endsWith(".json"));
      if (jsonFile && e.dataTransfer.files.length === 1) {
        const text = await jsonFile.text();
        const raw = JSON.parse(text);
        if (raw.contributes) {
          const err = validateManifest(raw);
          if (err) return s.toast(`Not an extension: ${err}`, "err");
          s.installExtension(normalizeManifest(raw));
          s.toast(`Installed extension "${raw.name}" 🧩`, "ok");
          return;
        }
      }
      /* zip project import */
      const zipFile = [...(e.dataTransfer.files || [])].find((f) => f.name.endsWith(".zip"));
      if (zipFile) {
        await importZip(zipFile);
        return;
      }
      /* folders & files */
      const entries = [...(e.dataTransfer.items || [])]
        .map((it) => (it.webkitGetAsEntry ? it.webkitGetAsEntry() : null)) // null-safe (v4 bug #13 fixed)
        .filter(Boolean);
      const dirEntry = entries.find((en) => en.isDirectory);
      if (dirEntry) {
        s.toast(`Reading folder "${dirEntry.name}" …`);
        const flat = await readEntryTree(dirEntry, dirEntry.name);
        await s.importFileList(flat.map(makeFileLike), {});
        s.toast(`Imported ${flat.length} file(s) from ${dirEntry.name}`, "ok");
        return;
      }
      const files = [...(e.dataTransfer.files || [])];
      if (files.length) {
        await s.importFileList(files, { name: "Imported Files" });
        s.toast(`Imported ${files.length} file(s)`, "ok");
      }
    } catch (err) {
      s.toast(`Import failed: ${err.message}`, "err");
    }
  };

  async function importZip(zipFile) {
    const buf = new Uint8Array(await zipFile.arrayBuffer());
    const entries = unzipFiles(buf);
    const skipped = entries.filter((en) => en.data === null).length;
    const files = [];
    for (const en of entries) {
      if (!en.data || en.path.endsWith("/")) continue;
      const name = en.path.split("/").pop();
      if (isBinaryName(name)) {
        files.push({ name, webkitRelativePath: en.path, arrayBuffer: async () => en.data.buffer, size: en.data.length, text: async () => "" });
      } else {
        const text = new TextDecoder().decode(en.data);
        files.push({ name, webkitRelativePath: en.path, text: async () => text, size: en.data.length, arrayBuffer: async () => en.data.buffer });
      }
    }
    await s.importFileList(files, { name: zipFile.name.replace(/\.zip$/i, "") });
    s.toast(`Imported ${files.length} file(s)${skipped ? ` (${skipped} compressed entries skipped)` : ""}`, "ok");
  }

  function readEntryTree(dirEntry, prefix) {
    return new Promise((resolve, reject) => {
      const reader = dirEntry.createReader();
      const all = [];
      const readBatch = () => {
        reader.readEntries(async (entries) => {
          if (!entries.length) return resolve(all);
          for (const en of entries) {
            if (en.isDirectory) {
              const sub = await readEntryTree(en, `${prefix}/${en.name}`);
              all.push(...sub);
            } else {
              const file = await new Promise((res, rej) => en.file(res, rej));
              Object.defineProperty(file, "webkitRelativePath", { value: `${prefix}/${en.name}` });
              all.push(file);
            }
          }
          readBatch();
        }, reject);
      };
      readBatch();
    });
  }
  function makeFileLike(f) {
    return {
      name: f.name,
      webkitRelativePath: f.webkitRelativePath || f.name,
      size: f.size,
      text: () => f.text(),
      arrayBuffer: () => f.arrayBuffer(),
    };
  }

  /* ---------- snippet completion providers (v4 console-snippets parity) ---------- */
  const snippetDisposables = useRef([]);
  useEffect(() => {
    if (!s.monaco) return;
    snippetDisposables.current.forEach((d) => d.dispose());
    snippetDisposables.current = [];
    const contrib = collectContributions(s.extensions);
    for (const [lang, snips] of Object.entries(contrib.snippets)) {
      const disposable = s.monaco.languages.registerCompletionItemProvider(lang, {
        provideCompletionItems: () => ({
          suggestions: (snips || []).map((snip) => ({
            label: snip.prefix,
            kind: s.monaco.languages.CompletionItemKind.Snippet,
            insertText: Array.isArray(snip.body) ? snip.body.join("\n") : String(snip.body ?? ""),
            insertTextRules: s.monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
            documentation: snip.description || "",
            detail: `${snip.prefix} — extension snippet`,
          })),
        }),
      });
      snippetDisposables.current.push(disposable);
    }
    return () => snippetDisposables.current.forEach((d) => d.dispose());
  }, [s.monaco, s.extensions]);

  /* ---------- boot: restore session or blank project ---------- */
  const booted = useRef(false);
  useEffect(() => {
    if (booted.current) return;
    booted.current = true;
    const restored = s.settings.restoreSession ? s.restoreWorkspace() : false;
    // Start with a blank project (no auto welcome file).
    if (!restored) {
      // Nothing to open — user starts with an empty workspace.
    }
    if (s.settings.festiveBoot) {
      const g = FESTIVE_GREETINGS[Math.floor(Math.random() * FESTIVE_GREETINGS.length)];
      setTimeout(() => s.toast(`🎄 ${g} — type \`christmas\` in the terminal or press Ctrl+Shift+. for snow`, "ok", 6000), 800);
    }
  }, []);

  return (
    <div
      className={`app-root ${s.zen ? "zen" : ""}`}
      onDragEnter={onDragEnter}
      onDragOver={onDragOver}
      onDragLeave={onDragLeave}
      onDrop={onDrop}
    >
      <TitleBar />
      <div className="main">
        <ActivityBar />
        {s.sidebarVisible && !s.zen && <Sidebar />}
        <div className="editor-column">
          <EditorArea />
          {s.terminalVisible && <Terminal />}
        </div>
      </div>
      <StatusBar />
      {s.palette && <Palette />}
      {s.dialog && <Dialog />}
      <Toasts />
      {s.contextMenu && <ContextMenu />}
      {s.snow && <Snow />}
      {dragVisible && (
        <div className="dropmask">
          <div className="dropmask-txt">📦 Drop files, a folder, a .zip project, or an extension .json to import</div>
        </div>
      )}
    </div>
  );
}

/* Command runner shared by menus, palette, extensions. */
export async function runCmd(commandId, arg) {
  const s = useStore.getState();
  const contrib = collectContributions(s.extensions);
  const cmd = contrib.commands.find((c) => c.id === commandId);
  if (!cmd) return false;
  await executeAction(cmd, arg, createBanApi(runCmd), runCmd);
  return true;
}


