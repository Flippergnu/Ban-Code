import React, { useEffect, useMemo, useRef, useState } from "react";
import Editor, { useMonaco } from "@monaco-editor/react";
import { useStore, allFiles, pathIndex, extOfName } from "../core/store";
import { fileIcon, mediaKind, mimeFor, bytesToDataUrl } from "../core/languages";
import { langFor } from "../core/languages";
import { collectContributions } from "../core/extensions";
import { monacoThemeName } from "../core/themes";
import { disk } from "../core/fs";

export default function EditorArea() {
  const s = useStore();
  const active = s.activeId ? findIn(s.files, s.activeId) : null;
  const paths = useMemo(() => pathIndex(s.files), [s.files]);

  return (
    <div className="editor-pane">
      <Tabs />
      {active && <Breadcrumb path={paths.get(active.id) || active.name} />}
      {!active && <Welcome />}
      {active && <FileView file={active} path={paths.get(active.id) || active.name} />}
    </div>
  );
}

function findIn(nodes, id) {
  for (const n of nodes) {
    if (n.id === id) return n;
    if (n.children) {
      const f = findIn(n.children, id);
      if (f) return f;
    }
  }
  return null;
}

/* ---------------- Tabs ---------------- */

function Tabs() {
  const s = useStore();
  const tabs = s.tabs.map((id) => findIn(s.files, id)).filter(Boolean);

  const onAuxClick = (e, id) => {
    if (e.button === 1) { e.preventDefault(); s.closeTab(id); } // middle-click close
  };
  const onContextMenu = (e, tab) => {
    e.preventDefault();
    s.openContextMenu(e.clientX, e.clientY, [
      { label: "Close", run: () => s.closeTab(tab.id) },
      { label: "Close Others", run: () => s.closeOthers(tab.id) },
      { label: "Close All", run: () => s.closeAllTabs() },
      { sep: true },
      { label: "Copy Path", run: () => s.copyNodePath(tab.id) },
      { label: "Reveal in Explorer", run: () => { s.setSidebarView("explorer"); if (!s.sidebarVisible) s.toggleSidebar(); } },
    ]);
  };

  return (
    <div className="tabs">
      {tabs.map((t) => (
        <div
          key={t.id}
          className={`tab ${s.activeId === t.id ? "on" : ""}`}
          onClick={() => s.openFile(t.id)}
          onAuxClick={(e) => onAuxClick(e, t.id)}
          onContextMenu={(e) => onContextMenu(e, t)}
          title={t.name}
        >
          <span className="tab-icon">{fileIcon(t.name)}</span>
          <span className="tab-name">{t.name}</span>
          {t.dirty && <span className="tab-dirty">●</span>}
          <button className="tab-close" onClick={(e) => { e.stopPropagation(); s.closeTab(t.id); }} title="Close (middle-click also works)">×</button>
        </div>
      ))}
      {tabs.length === 0 && <div className="tabs-empty">No open files</div>}
    </div>
  );
}

/* ---------------- Breadcrumb ---------------- */

function Breadcrumb({ path }) {
  return <div className="breadcrumbs">{path.split("/").join("  ›  ")}</div>;
}

/* ---------------- Welcome ---------------- */

function Welcome() {
  const openPalette = useStore((st) => st.openPalette);
  const openProjectFolder = useStore((st) => st.openProjectFolder);
  return (
    <div className="welcome">
      <div className="welcome-logo">&lt;/&gt;</div>
      <h1>Ban Code <span className="xmas-text">5.0 · Christmas Edition 🎄</span></h1>
      <p>React GUI · Monaco editing · real-folder projects · JSON extensions</p>
      <div className="welcome-shortcuts">
        <div><kbd>Ctrl+P</kbd> Quick Open</div>
        <div><kbd>Ctrl+Shift+P</kbd> Command Palette</div>
        <div><kbd>Ctrl+`</kbd> Terminal</div>
        <div><kbd>Ctrl+B</kbd> Sidebar</div>
        <div><kbd>Ctrl+Alt+Z</kbd> Zen mode</div>
        <div><kbd>Ctrl+Shift+.</kbd> ❄️ Snow</div>
      </div>
      <div className="welcome-actions">
        <button className="btn primary" onClick={() => openProjectFolder()}>📂 Open Folder</button>
        <button className="btn" onClick={() => openPalette("file")}>🔍 Quick Open</button>
      </div>
    </div>
  );
}

/* ---------------- File view dispatch ---------------- */

function FileView({ file, path }) {
  const mode = useStore((st) => st.viewModes[file.id]) || "editor";
  const kind = mediaKind(file.name);
  const isHtml = extOfName(file.name) === "html" || extOfName(file.name) === "htm";

  if (kind) return <MediaView file={file} kind={kind} />;
  if (isHtml && mode === "htmlprev") return <HtmlPreview file={file} />;
  return <CodeView file={file} path={path} showPreviewBar={isHtml} />;
}

/* ---------------- Monaco code view ---------------- */

function CodeView({ file, path, showPreviewBar }) {
  const s = useStore();
  const monaco = useMonaco();
  const lang = langFor(file.name, collectContributions(s.extensions).languages.reduce((acc, l) => {
    for (const ext of l.extensions || []) acc[ext.replace(".", "")] = l.id;
    return acc;
  }, {}));
  const setViewMode = s.setViewMode;
  const mode = s.viewModes[file.id] || "editor";

  /* register monaco instance globally for menus/extensions */
  useEffect(() => {
    if (monaco && useStore.getState().monaco !== monaco) {
      useStore.setState({ monaco });
    }
  }, [monaco]);

  const options = useMemo(() => ({
    fontSize: s.settings.fontSize,
    lineHeight: s.settings.lineHeight || undefined,
    tabSize: s.settings.tabSize,
    wordWrap: s.settings.wordWrap ? "on" : "off",
    minimap: { enabled: s.settings.minimap },
    lineNumbers: s.settings.lineNumbers ? "on" : "off",
    bracketPairColorization: { enabled: s.settings.bracketPairColorization },
    cursorBlinking: s.settings.cursorBlinking,
    cursorSmoothCaretAnimation: s.settings.smoothCaret ? "on" : "off",
    fontLigatures: s.settings.ligatures,
    guides: { indentation: s.settings.indentGuides },
    stickyScroll: { enabled: s.settings.stickyScroll },
    renderWhitespace: s.settings.renderWhitespace,
    autoClosingBrackets: s.settings.autoCloseBrackets ? "languageDefined" : "never", // v4 bug #23 fixed
    automaticLayout: true,
    scrollBeyondLastLine: false,
    smoothScrolling: true,
    padding: { top: 10 },
  }), [s.settings]);

  /* tabSize is a *model* option in Monaco, not an editor option — apply it to
   * the current model whenever it changes (and on every file switch). */
  useEffect(() => {
    const model = s.editor?.getModel();
    if (model) model.updateOptions({ tabSize: s.settings.tabSize });
  }, [s.settings.tabSize, s.editor, file.id]);

  /* keep the editor document in sync when the file changes externally (terminal edits etc.) */
  const pendingExternal = useRef(false);

  if (!file.loaded && file.binary) return <div className="welcome">Binary file — not editable as text.</div>;

  return (
    <div className="code-view">
      {showPreviewBar && (
        <div className="preview-bar">
          <span className="preview-title">{path}</span>
          <div className="preview-btns">
            <button className={`pbtn ${mode === "editor" ? "on" : ""}`} onClick={() => setViewMode(file.id, "editor")}>Code</button>
            <button className={`pbtn ${mode === "htmlprev" ? "on" : ""}`} onClick={() => setViewMode(file.id, "htmlprev")}>Preview</button>
            <button className="pbtn" onClick={() => openInBrowser(file)} title="Open in a real browser tab">↗ Browser</button>
          </div>
        </div>
      )}
      <div className="monaco-holder">
        <Editor
          path={path}
          language={lang}
          theme={monacoThemeName(s.settings.theme)}
          value={file.content ?? ""}
          options={options}
          onChange={(value) => s.setContent(file.id, value ?? "")}
          onMount={(editor, monacoInst) => {
            useStore.setState({ editor, monaco: monacoInst });
            editor.onDidChangeCursorPosition((e) => {
              const sel = editor.getSelection();
              const model = editor.getModel();
              const selChars = model.getValueInRange(sel).length;
              s.cursorMove({ line: e.position.lineNumber, col: e.position.column, sel: selChars });
            });
            // Ctrl+S inside Monaco (Monaco swallows it before our global handler)
            editor.addCommand(monacoInst.KeyMod.CtrlCmd | monacoInst.KeyCode.KeyS, () => s.saveFile(file.id));
          }}
        />
      </div>
    </div>
  );
}

function openInBrowser(file) {
  const blob = new Blob([file.content ?? ""], { type: "text/html" });
  const url = URL.createObjectURL(blob);
  window.open(url, "_blank", "noopener");
}

/* ---------------- HTML live preview (sandboxed iframe, refreshes as you type) ---------------- */

function HtmlPreview({ file }) {
  const s = useStore();
  const [live, setLive] = useState(true);
  const [srcDoc, setSrcDoc] = useState(file.content ?? "");
  const setViewMode = s.setViewMode;

  useEffect(() => {
    if (!live) return;
    const t = setTimeout(() => setSrcDoc(file.content ?? ""), 400);
    return () => clearTimeout(t);
  }, [file.content, live]);

  return (
    <div className="html-preview">
      <div className="preview-bar">
        <span className="preview-title">{file.name}</span>
        <div className="preview-btns">
          <label className="pbtn live-label">
            <input type="checkbox" checked={live} onChange={(e) => setLive(e.target.checked)} /> Live
          </label>
          <button className={`pbtn on`} onClick={() => setViewMode(file.id, "editor")}>Code</button>
          <button className="pbtn" onClick={() => openInBrowser(file)}>↗ Browser</button>
          <button className="pbtn" onClick={() => setSrcDoc(file.content ?? "")}>⟳ Refresh</button>
        </div>
      </div>
      <iframe
        className="preview-frame"
        sandbox="allow-scripts allow-forms allow-modals"
        srcDoc={srcDoc}
        title={`${file.name} preview`}
      />
    </div>
  );
}

/* ---------------- Media viewers ---------------- */

function MediaView({ file, kind }) {
  const s = useStore();
  const [src, setSrc] = useState(null);
  const [err, setErr] = useState(null);
  const [natural, setNatural] = useState(null);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        await disk.ensureLoaded(file);
        const bytes = file.data;
        if (!bytes) throw new Error("binary content unavailable");
        const url = bytesToDataUrl(bytes, file.mime || mimeFor(file.name));
        if (alive) setSrc(url);
      } catch (e) {
        if (alive) setErr(e.message);
      }
    })();
    return () => { alive = false; setSrc(null); setErr(null); };
  }, [file.id, file.name]);

  if (err) return <div className="welcome">⚠️ Could not load {file.name}: {err}</div>;
  if (!src) return <div className="welcome">Loading {file.name}…</div>;

  return (
    <div className="media-view">
      <div className="preview-bar">
        <span className="preview-title">{file.name}</span>
        {natural && <span className="vmeta">{natural.width}×{natural.height}px</span>}
      </div>
      <div className={`media-holder ${kind}`}>
        {kind === "image" && (
          <img src={src} alt={file.name} onLoad={(e) => setNatural({ width: e.target.naturalWidth, height: e.target.naturalHeight })} />
        )}
        {kind === "audio" && <audio src={src} controls />}
        {kind === "video" && <video src={src} controls />}
      </div>
    </div>
  );
}
