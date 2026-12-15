import React, { useEffect, useRef, useState } from "react";
import { useStore } from "../core/store";
import { collectContributions, createBanApi, executeAction } from "../core/extensions";
import { BUILTIN_THEMES } from "../core/themes";
import { daysUntilChristmas } from "../core/xmas";
import { zipFiles } from "../core/zip";
import { pathIndex } from "../core/store";

/* Built-in menu structure. Extension `menus` contributions are merged in. */
function buildMenus(contrib, s, runCmd) {
  const themeItems = Object.entries(BUILTIN_THEMES).map(([id, t]) => ({
    label: `${s.settings.theme === id ? "● " : "   "}${t.label}`,
    run: () => s.setSetting("theme", id),
  }));
  const extThemes = contrib.themes.map((t) => ({
    label: `${s.settings.theme === t.id ? "● " : "   "}${t.label}`,
    run: () => s.setSetting("theme", t.id),
  }));
  const cmdItem = (c) => ({
    label: `${c.icon || "🧩"} ${c.title}`,
    run: () => executeAction(c, c.arg, createBanApi(runCmd), runCmd),
  });
  const menus = {
    file: [
      { label: "New File…        Ctrl+N", run: async () => { const name = await s.promptDialog({ title: "New File", placeholder: "name.js" }); if (name) s.newFile(name); } },
      { label: "New Folder…", run: async () => { const name = await s.promptDialog({ title: "New Folder", placeholder: "folder" }); if (name) s.newFolder(name); } },
      { sep: true },
      { label: "Open Folder…     (Chrome/Edge)", run: () => s.openProjectFolder() },
      { label: "Import Files…", run: () => pickFiles().then((fl) => fl && s.importFileList(fl, {})) },
      { sep: true },
      { label: "Save             Ctrl+S", run: () => s.activeId && s.saveFile(s.activeId) },
      { label: "Save All         Ctrl+Shift+S", run: () => s.saveAll() },
      { sep: true },
      { label: "Export Project (.zip)", run: () => exportProject() },
      { sep: true },
      { label: "Close Session", run: () => s.confirmDialog({ title: "Close Session", message: "Close the current project and clear the saved session?" }).then((ok) => ok && s.clearSession()) },
    ],
    edit: [
      { label: "Undo", run: () => s.editor?.trigger("menu", "undo") },
      { label: "Redo", run: () => s.editor?.trigger("menu", "redo") },
      { sep: true },
      { label: "Find             Ctrl+F", run: () => s.editor?.getAction("actions.find")?.run() },
      { label: "Replace          Ctrl+H", run: () => s.editor?.getAction("editor.action.startFindReplaceAction")?.run() },
      { sep: true },
      { label: "Format Document  Shift+Alt+F", run: () => s.editor?.getAction("editor.action.formatDocument")?.run() },
      { label: "Toggle Word Wrap  Alt+Z", run: () => s.setSetting("wordWrap", !s.settings.wordWrap) },
    ],
    view: [
      { label: `${s.sidebarVisible ? "✓ " : "  "}Sidebar         Ctrl+B`, run: () => s.toggleSidebar() },
      { label: `${s.terminalVisible ? "✓ " : "  "}Terminal        Ctrl+\``, run: () => s.toggleTerminal() },
      { label: `${s.zen ? "✓ " : "  "}Zen Mode        Ctrl+Alt+Z`, run: () => s.toggleZen() },
      { sep: true },
      { label: "Command Palette  Ctrl+Shift+P", run: () => s.openPalette("cmd") },
      { label: "Quick Open       Ctrl+P", run: () => s.openPalette("file") },
      { sep: true },
      { label: `${s.snow ? "❄️ ✓ " : "❄️   "}Snowfall         Ctrl+Shift+.`, run: () => s.toggleSnow() },
      ...themeItems,
      ...extThemes,
    ],
    help: [
      { label: "Welcome File", run: () => { const w = allFilesFlat(s.files).find((f) => f.name === "welcome.md"); if (w) s.openFile(w.id); else s.newFile("welcome.md", WELCOME); } },
      { label: "Terminal → `help`", run: () => { s.toggleTerminal(); s.termPrint("type `help` and press Enter", "t-sys"); } },
      { sep: true },
      { label: "About Ban Code 5.0 🎄", run: () => s.alertDialog({ title: "About", message: "Ban Code 5.0 — Christmas Edition\nReact GUI · Monaco · JSON extensions\nMerry Christmas! 🎄🎅" }) },
    ],
  };
  /* extension menu contributions */
  for (const [menu, items] of Object.entries(contrib.menus || {})) {
    const key = menu.toLowerCase();
    if (!menus[key]) menus[key] = [];
    for (const item of items) {
      if (item.command) {
        const cmd = contrib.commands.find((c) => c.id === item.command);
        menus[key].push({ label: item.label || cmd?.title || item.command, run: () => cmd && executeAction(cmd, item.arg ?? cmd.arg, createBanApi(runCmd), runCmd) });
      } else {
        menus[key].push({ label: item.label || "item", run: () => {} });
      }
    }
  }
  return menus;
}

function allFilesFlat(nodes, out = []) {
  for (const n of nodes) {
    if (n.type === "file") out.push(n);
    if (n.children) allFilesFlat(n.children, out);
  }
  return out;
}

function pickFiles() {
  return new Promise((resolve) => {
    const input = document.createElement("input");
    input.type = "file";
    input.multiple = true;
    input.onchange = () => resolve(input.files);
    input.oncancel = () => resolve(null);
    input.click();
  });
}

async function exportProject() {
  const s = useStore.getState();
  const paths = pathIndex(s.files);
  const files = [];
  for (const n of allFilesFlat(s.files)) {
    if (n.binary) continue; // text export; binary files are skipped in zip export v1
    files.push({ path: paths.get(n.id) || n.name, content: n.content ?? "" });
  }
  const bytes = zipFiles(files);
  const blob = new Blob([bytes], { type: "application/zip" });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `${s.projectName.replace(/\s+/g, "-").toLowerCase()}.zip`;
  a.click();
  URL.revokeObjectURL(a.href);
  s.toast(`Exported ${files.length} files to ${a.download}`, "ok");
}

const WELCOME = "# New project\n\nStart typing…\n";

export default function TitleBar() {
  const s = useStore();
  const [open, setOpen] = useState(null);
  const ref = useRef(null);
  const contrib = collectContributions(s.extensions);
  const runCmd = async (id, arg) => {
    const cmd = contrib.commands.find((c) => c.id === id);
    if (cmd) await executeAction(cmd, arg, createBanApi(runCmd), runCmd);
  };
  const menus = buildMenus(contrib, s, runCmd);

  useEffect(() => {
    if (!open) return;
    const close = (e) => { if (!ref.current?.contains(e.target)) setOpen(null); };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close); // registered once per open, cleaned up — no leak
  }, [open]);

  const active = s.tabs.length;
  const activeNode = s.files && s.activeId;
  return (
    <div className="titlebar" ref={ref}>
      <div className="brand">
        <span className="logo">&lt;/&gt;</span>
        <span className="brand-name">Ban Code</span>
        <span className="brand-sep">/</span>
        <span className="docname">
          {s.projectName}
          {s.fsMode ? " (disk)" : ""}
        </span>
      </div>
      <div className="menubar" onMouseLeave={() => setOpen(null)}>
        {Object.entries(menus).map(([key, items]) => (
          <div key={key} className="menu-wrap">
            <button
              className={`menu-btn ${open === key ? "on" : ""}`}
              onClick={() => setOpen(open === key ? null : key)}
              onMouseEnter={() => open && setOpen(key)}
            >
              {key[0].toUpperCase() + key.slice(1)}
            </button>
            {open === key && (
              <div className="menu-drop">
                {items.map((item, i) =>
                  item.sep ? (
                    <div key={i} className="menu-sep" />
                  ) : (
                    <button
                      key={i}
                      className="menu-item"
                      onClick={() => { setOpen(null); try { item.run(); } catch (e) { s.toast(e.message, "err"); } }}
                    >
                      {item.label}
                    </button>
                  )
                )}
              </div>
            )}
          </div>
        ))}
      </div>
      <div className="winbtns">
        <span className="pillow">{s.extensions.length} ext</span>
        <span className="pillow xmas">{xmasBadge()}</span>
      </div>
    </div>
  );
}

function xmasBadge() {
  const d = daysUntilChristmas();
  if (d === 0) return "🎅 Christmas!";
  if (d === 1) return "🎄 Christmas Eve!";
  return `🎄 ${d}d`;
}
