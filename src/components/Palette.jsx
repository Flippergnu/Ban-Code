import React, { useEffect, useMemo, useRef, useState } from "react";
import { useStore, allFiles, pathIndex } from "../core/store";
import { fuzzyFilter, fuzzyIndices } from "../core/fuzzy";
import { fileIcon } from "../core/languages";
import { collectContributions, createBanApi, executeAction } from "../core/extensions";
import { BUILTIN_THEMES } from "../core/themes";

export default function Palette() {
  const s = useStore();
  const [query, setQuery] = useState(s.palette.query || "");
  const inputRef = useRef(null);
  const listRef = useRef(null);
  const mode = s.palette.mode;

  useEffect(() => inputRef.current?.focus(), []);
  useEffect(() => useStore.setState({ palette: { ...s.palette, query } }), [query]);
  useEffect(() => {
    const el = listRef.current?.querySelector(".pal-item.sel");
    el?.scrollIntoView({ block: "nearest" });
  }, [s.palette?.sel]);

  const items = useMemo(() => {
    if (mode === "file") {
      const files = allFiles(s.files);
      return fuzzyFilter(files, query, (f) => f.name).map((f) => ({
        key: f.id, icon: fileIcon(f.name), text: f.name, sub: pathIndex(s.files).get(f.id) || "",
        run: () => s.openFile(f.id),
      }));
    }
    /* command mode */
    const cmds = [];
    for (const c of [
      { id: "newfile", title: "New File…", run: async () => { const n = await s.promptDialog({ title: "New File", placeholder: "name.js" }); if (n) s.newFile(n); } },
      { id: "newfolder", title: "New Folder…", run: async () => { const n = await s.promptDialog({ title: "New Folder", placeholder: "folder" }); if (n) s.newFolder(n); } },
      { id: "openfolder", title: "Open Folder from Disk…", run: () => s.openProjectFolder() },
      { id: "save", title: "Save File", run: () => s.activeId && s.saveFile(s.activeId) },
      { id: "saveall", title: "Save All", run: () => s.saveAll() },
      { id: "toggleterminal", title: "Toggle Terminal", run: () => s.toggleTerminal() },
      { id: "togglesidebar", title: "Toggle Sidebar", run: () => s.toggleSidebar() },
      { id: "zen", title: "Toggle Zen Mode", run: () => s.toggleZen() },
      { id: "snow", title: "❄️ Toggle Snowfall 🎄", run: () => s.toggleSnow() },
      { id: "format", title: "Format Document", run: () => s.editor?.getAction("editor.action.formatDocument")?.run() },
      { id: "wrap", title: "Toggle Word Wrap", run: () => s.setSetting("wordWrap", !s.settings.wordWrap) },
      { id: "quickopen", title: "Quick Open Files…", run: () => s.openPalette("file") },
      { id: "settings", title: "Open Settings", run: () => s.setSidebarView("settings") },
      { id: "extensions", title: "Open Extensions", run: () => s.setSidebarView("extensions") },
      ...Object.values(BUILTIN_THEMES).map((t) => ({ id: t.label, title: `🎨 Theme: ${t.label}`, run: () => s.setSetting("theme", Object.keys(BUILTIN_THEMES).find((k) => BUILTIN_THEMES[k] === t)) })),
    ]) cmds.push({ key: c.id, icon: "⚡", text: c.title, run: c.run });
    const contrib = collectContributions(s.extensions);
    for (const c of contrib.commands) {
      cmds.push({
        key: c.id, icon: c.icon || "🧩", text: c.title,
        run: () => executeAction(c, c.arg, createBanApi(executeById), executeById),
      });
    }
    return fuzzyFilter(cmds, query, (c) => c.text);
  }, [mode, query, s.files, s.extensions]);

  /* normalize selection into range */
  const sel = Math.min(Math.max(s.palette.sel, 0), Math.max(0, items.length - 1));

  const commit = (idx = sel) => {
    const item = items[idx];
    s.closePalette();
    if (item) setTimeout(() => { try { item.run(); } catch (e) { s.toast(e.message, "err"); } }, 0);
  };

  const executeById = async (id, arg) => {
    const contrib = collectContributions(useStore.getState().extensions);
    const cmd = contrib.commands.find((c) => c.id === id);
    if (cmd) await executeAction(cmd, arg, createBanApi(executeById), executeById);
  };

  return (
    <div className="palette-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) s.closePalette(); }}>
      <div className="palette">
        <input
          ref={inputRef}
          className="pal-input"
          value={query}
          placeholder={mode === "file" ? "Go to file…" : "Run a command… (try “snow” ❄️)"}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") commit();
            else if (e.key === "ArrowDown") { e.preventDefault(); useStore.setState({ palette: { ...s.palette, sel: Math.min(sel + 1, items.length - 1) } }); }
            else if (e.key === "ArrowUp") { e.preventDefault(); useStore.setState({ palette: { ...s.palette, sel: Math.max(0, sel - 1) } }); }
            else if (e.key === "Escape") s.closePalette();
            else return;
            /* the global window handler also reacts to these keys (and would
             * double-step the selection or re-close already-closed overlays) */
            e.stopPropagation();
          }}
        />
        <div className="pal-list" ref={listRef}>
          {items.map((item, i) => {
            const idxs = fuzzyIndices(item.text, query) || [];
            return (
              <div
                key={item.key + i}
                className={`pal-item ${i === sel ? "sel" : ""}`}
                onMouseEnter={() => useStore.setState({ palette: { ...s.palette, sel: i } })}
                onClick={() => commit(i)}
              >
                <span className="pal-icon">{item.icon}</span>
                <span className="pal-text">
                  {item.text.split("").map((ch, ci) => (
                    <span key={ci} className={idxs.includes(ci) ? "pal-hit" : ""}>{ch}</span>
                  ))}
                </span>
                {item.sub && <span className="pal-sub">{item.sub}</span>}
              </div>
            );
          })}
          {!items.length && <div className="pal-empty">No matches</div>}
        </div>
        <div className="pal-foot">↑↓ navigate · Enter run · Esc close {mode === "file" ? "· Quick Open (v5: searches nested folders too)" : ""}</div>
      </div>
    </div>
  );
}
