/* === js/app/09-editor.js — Monaco editor lifecycle, breadcrumbs, media/HTML preview views, zen mode === */

function initMonaco() {
  require.config({
    paths: { vs: "https://cdn.jsdelivr.net/npm/monaco-editor@0.52.2/min/vs" },
  });
  require(["vs/editor/editor.main"], () => {
    state.monaco = monaco;
    state.monacoReady = true;
    defineBaseThemes();
    state.extensions.forEach((x) =>
      defineExtensionThemes(x.contributes && x.contributes.themes),
    );
    applyTheme(state.settings.theme);
    setupCompletion();
    renderEditor();
    toast("Editor ready", "success", 1800);
  });
}
function defineBaseThemes() {
  monaco.editor.defineTheme("ban-dark", {
    base: "vs-dark",
    inherit: true,
    rules: [],
    colors: {
      "editor.background": "#1e1e1e",
      "editor.foreground": "#cccccc",
      "editor.lineHighlightBackground": "#2a2d2e",
    },
  });
  monaco.editor.defineTheme("ban-light", {
    base: "vs",
    inherit: true,
    rules: [],
    colors: { "editor.background": "#ffffff", "editor.foreground": "#000000" },
  });
  monaco.editor.defineTheme("ban-hc", {
    base: "hc-black",
    inherit: true,
    rules: [],
    colors: { "editor.background": "#000000" },
  });
}
/* ---------- editor view modes: code | image | audio | video | htmlcode | htmlprev ---------- */
function computeViewMode(file) {
  const kind = mediaKindOf(file.name);
  if (kind === "image") return "image";
  if (kind === "audio") return "audio";
  if (kind === "video") return "video";
  const e = extOf(file.name);
  if (e === "html" || e === "htm")
    return state.previewMode[file.id] ? "htmlprev" : "htmlcode";
  return "code";
}
function disposeEditor() {
  if (state.editor) {
    try {
      state.editor.dispose();
    } catch (e) {}
    state.editor = null;
  }
}
function renderEditor() {
  const host = $("#editor");
  if (!host) return;
  const file = currentOpen();
  if (!file) {
    disposeEditor();
    state.viewMode = "";
    state.viewFileId = "";
    host.style.display = "";
    host.style.flexDirection = "";
    host.innerHTML = '<div class="welcome" id="welcome"></div>';
    renderWelcome();
    return;
  }
  if (!state.monacoReady) {
    // Keep tabs/state in sync but show a loading placeholder until Monaco is ready.
    disposeEditor();
    state.viewMode = "loading";
    state.viewFileId = file.id;
    host.style.display = "flex";
    host.style.flexDirection = "column";
    host.innerHTML = "";
    host.appendChild(buildBreadcrumb(file));
    const msg = document.createElement("div");
    msg.className = "welcome";
    msg.innerHTML =
      '<div class="welcome-inner"><h2 style="font-size:28px">Loading editor…</h2><p class="sub">Monaco is still loading. The file will open automatically.</p><p class="sub" style="margin-top:10px;font-size:12px;color:var(--muted)">' +
      esc(file.path || file.name) +
      "</p></div>";
    host.appendChild(msg);
    return;
  }
  const mode = computeViewMode(file);
  const viewerMode =
    mode === "image" ||
    mode === "audio" ||
    mode === "video" ||
    mode === "htmlprev";
  const needsMount = !viewerMode && !$("#ed-host");
  /* rebuild when the mode changes, or when switching between two files in a viewer mode */
  if (
    needsMount ||
    mode !== state.viewMode ||
    (viewerMode && file.id !== state.viewFileId)
  ) {
    disposeEditor();
    state.viewMode = mode;
    state.viewFileId = file.id;
    host.innerHTML = "";
    host.style.display = "flex";
    host.style.flexDirection = "column";
    host.appendChild(buildBreadcrumb(file));
    if (mode === "image") {
      renderImageViewer(host, file);
      renderBreadcrumb(file);
      return;
    }
    if (mode === "audio") {
      renderAudioViewer(host, file);
      renderBreadcrumb(file);
      return;
    }
    if (mode === "video") {
      renderVideoViewer(host, file);
      renderBreadcrumb(file);
      return;
    }
    if (mode === "htmlprev") {
      renderHtmlShell(host, file, true);
      renderBreadcrumb(file);
      return;
    }
    if (mode === "htmlcode") {
      renderHtmlShell(host, file, false);
    } else {
      const edHost = document.createElement("div");
      edHost.id = "ed-host";
      edHost.style.flex = "1";
      edHost.style.minHeight = "0";
      host.appendChild(edHost);
    }
  } else {
    renderBreadcrumb(file);
  }
  state.viewFileId = file.id;
  createOrShowEditor($("#ed-host"));
}
function createOrShowEditor(mount) {
  if (!mount) return;
  const file = currentOpen();
  if (!file) return;
  if (!state.editor) {
    state.editor = monaco.editor.create(mount, {
      value: "",
      language: file.language,
      theme: "ban-dark",
      automaticLayout: true,
      fontFamily: MONO,
      fontLigatures: true,
      padding: { top: 14, bottom: 14 },
    });
    state.editor.onDidChangeModelContent(() => {
      const cur = currentOpen();
      if (cur) updateDocContent(cur.id, state.editor.getValue());
    });
    state.editor.onDidChangeCursorPosition(() => scheduleStatusRender());
    state.editor.onDidChangeCursorSelection(() => scheduleStatusRender());
  }
  applyEditorSettings();
  const uri = monaco.Uri.parse(
    "inmemory://" + encodeURIComponent(file.path || file.name),
  );
  let m = monaco.editor.getModel(uri);
  if (!m) {
    m = monaco.editor.createModel(file.content || "", file.language, uri);
  } else {
    monaco.editor.setModelLanguage(m, file.language);
  }
  state.editor.setModel(m);
}

/* ---------- breadcrumb ---------- */
function buildBreadcrumb(file) {
  const b = document.createElement("div");
  b.id = "breadcrumb";
  b.className = "breadcrumb";
  updateBreadcrumbContent(b, file);
  return b;
}
function renderBreadcrumb(file) {
  let b = $("#breadcrumb");
  if (!b) {
    const host = $("#editor");
    if (!host) return;
    b = buildBreadcrumb(file || currentOpen());
    host.insertBefore(b, host.firstChild);
  }
  updateBreadcrumbContent(b, file || currentOpen());
}
function updateBreadcrumbContent(b, file) {
  if (!b) return;
  if (!file) {
    b.innerHTML = '<span class="muted">No file open</span>';
    return;
  }
  const parts = (file.path || file.name).split("/").filter(Boolean);
  const name = parts.pop() || file.name;
  const crumbs = parts
    .map((p) => "<span>" + esc(p) + '</span><span class="bc-sep">/</span>')
    .join("");
  b.innerHTML =
    crumbs +
    '<span class="bc-file">' +
    fileIcon(file.name) +
    " " +
    esc(name) +
    '</span><span class="bc-lang">' +
    esc(file.language || "") +
    "</span>";
}

/* ---------- HTML live preview ---------- */
function renderHtmlShell(host, file, on) {
  const wrap = document.createElement("div");
  wrap.className = "preview-wrap";
  wrap.innerHTML =
    '<div class="preview-bar">' +
    '<span class="ptitle">' +
    fileIcon(file.name) +
    " " +
    esc(file.path || file.name) +
    "</span>" +
    '<div class="seg"><button id="pb-code" class="' +
    (on ? "" : "on") +
    '">Code</button><button id="pb-prev" class="' +
    (on ? "on" : "") +
    '">Preview</button></div>' +
    '<button class="btn sm" id="pb-open">↗ Browser</button></div>' +
    (on
      ? '<iframe id="html-frame" class="preview-frame" sandbox="allow-scripts allow-forms allow-modals allow-popups"></iframe>'
      : '<div style="flex:1;min-height:0"><div id="ed-host" style="height:100%"></div></div>');
  host.appendChild(wrap);
  $("#pb-code").onclick = () => setHtmlPreview(false);
  $("#pb-prev").onclick = () => setHtmlPreview(true);
  $("#pb-open").onclick = () => openFileExternally(file);
  if (on) {
    const fr = $("#html-frame");
    if (fr) fr.srcdoc = file.content || "";
  }
}
function setHtmlPreview(on) {
  const f = currentOpen();
  if (!f) return;
  state.previewMode[f.id] = !!on;
  renderEditor();
}
window.toggleHtmlPreview = function () {
  const f = currentOpen();
  if (!f) return toast("Open a file first", "info");
  const e = extOf(f.name);
  if (e !== "html" && e !== "htm")
    return toast("HTML preview works on .html / .htm files", "info");
  setHtmlPreview(!state.previewMode[f.id]);
};
let _pvTimer = null;
function schedulePreviewRefresh() {
  clearTimeout(_pvTimer);
  _pvTimer = setTimeout(() => {
    const fr = $("#html-frame");
    const f = currentOpen();
    if (fr && f && state.viewMode === "htmlprev") fr.srcdoc = f.content || "";
  }, 400);
}
function openFileExternally(file) {
  try {
    const c = file.content || "";
    let url;
    if (c.startsWith("data:")) url = c;
    else {
      const mime = MIME_BY_EXT[extOf(file.name)] || "text/html";
      url = URL.createObjectURL(new Blob([c], { type: mime }));
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    }
    window.open(url, "_blank");
  } catch (e) {
    toast("Could not open externally", "error");
  }
}

/* ---------- image / audio / video viewers ---------- */
function renderImageViewer(host, file) {
  const src = mediaSrcFor(file);
  const wrap = document.createElement("div");
  wrap.className = "viewer";
  if (!src) {
    wrap.innerHTML =
      '<div class="vbig">🖼️</div><div class="vmeta">' +
      esc(file.name) +
      "<br>Binary content not loaded yet.</div>";
  } else {
    wrap.innerHTML =
      '<div class="checker"><img id="iv-img" style="max-width:100%;max-height:68vh;display:block;border-radius:4px" alt="' +
      esc(file.name) +
      '"></div>' +
      '<div class="vmeta" id="iv-meta">' +
      esc(file.name) +
      "</div>";
    const img = wrap.querySelector("#iv-img");
    img.onload = () => {
      const meta = $("#iv-meta");
      if (meta)
        meta.textContent =
          file.name +
          " — " +
          img.naturalWidth +
          "×" +
          img.naturalHeight +
          " px";
    };
    img.src = src;
  }
  host.appendChild(wrap);
}
function renderAudioViewer(host, file) {
  const src = mediaSrcFor(file);
  const wrap = document.createElement("div");
  wrap.className = "viewer";
  wrap.innerHTML =
    '<div class="vbig">🎵</div>' +
    '<div class="vmeta" style="font-size:14px;color:var(--fg)">' +
    esc(file.name) +
    "</div>" +
    (src
      ? '<audio controls src="' + esc(src) + '"></audio>'
      : '<div class="vmeta">Binary content not loaded yet.</div>') +
    '<div class="vtools"><button class="btn sm" id="au-open">↗ Open in Browser</button></div>';
  host.appendChild(wrap);
  const b = wrap.querySelector("#au-open");
  if (b) b.onclick = () => openFileExternally(file);
}
function renderVideoViewer(host, file) {
  const src = mediaSrcFor(file);
  const wrap = document.createElement("div");
  wrap.className = "viewer";
  wrap.innerHTML =
    '<div class="vmeta" style="font-size:14px;color:var(--fg)">🎬 ' +
    esc(file.name) +
    "</div>" +
    (src
      ? '<video controls src="' + esc(src) + '"></video>'
      : '<div class="vmeta">Binary content not loaded yet.</div>') +
    '<div class="vtools"><button class="btn sm" id="vi-open">↗ Open in Browser</button></div>';
  host.appendChild(wrap);
  const b = wrap.querySelector("#vi-open");
  if (b) b.onclick = () => openFileExternally(file);
}
let _srPending = false;
function scheduleStatusRender() {
  if (_srPending) return;
  _srPending = true;
  requestAnimationFrame(() => {
    _srPending = false;
    updateCursorState();
    renderStatusbar();
  });
}
function updateCursorState() {
  if (!state.editor) {
    state.cursor = { line: 1, col: 1, selChars: 0 };
    return;
  }
  const pos = state.editor.getPosition();
  const sel = state.editor.getSelection();
  let selChars = 0;
  if (sel && !sel.isEmpty()) {
    try {
      selChars = state.editor.getModel().getValueInRange(sel).length;
    } catch (e) {}
  }
  state.cursor = {
    line: pos ? pos.lineNumber : 1,
    col: pos ? pos.column : 1,
    selChars,
  };
}
function jumpToLine(line, q) {
  if (!state.editor) return;
  const ed = state.editor;
  ed.revealLineInCenter(line);
  ed.setPosition({ lineNumber: line, column: 1 });
  ed.focus();
  if (q) {
    try {
      const m = ed.getModel();
      const lw = m.getLineContent(line) || "";
      const idx = lw.toLowerCase().indexOf(String(q).toLowerCase());
      if (idx >= 0)
        ed.setSelection({
          startLineNumber: line,
          endLineNumber: line,
          startColumn: idx + 1,
          endColumn: idx + 1 + String(q).length,
        });
    } catch (e) {}
  }
}
function applyEditorSettings() {
  if (!state.editor) return;
  const s = state.settings;
  state.editor.updateOptions({
    fontSize: s.fontSize,
    tabSize: s.tabSize,
    wordWrap: s.wordWrap ? "on" : "off",
    minimap: { enabled: s.minimap },
    lineNumbers: s.lineNumbers ? "on" : "off",
    bracketPairColorization: { enabled: s.bracketPairColorization },
    cursorBlinking: s.cursorBlinking,
    cursorSmoothCaretAnimation: s.smoothCaret ? "on" : "off",
    fontLigatures: !!s.ligatures,
    lineHeight: +s.lineHeight || 0,
    guides: {
      indentation: !!s.indentGuides,
      bracketPairs: !!s.bracketPairColorization,
    },
    stickyScroll: { enabled: !!s.stickyScroll },
    renderWhitespace: s.renderWhitespace || "selection",
    fontFamily: MONO,
    smoothScrolling: true,
    scrollBeyondLastLine: false,
  });
}
/* Zen mode */
function toggleZen(force) {
  const on =
    typeof force === "boolean"
      ? force
      : !document.body.classList.contains("zen");
  document.body.classList.toggle("zen", on);
  state.settings.zenMode = on;
  persistSettings();
  if (state.editor)
    requestAnimationFrame(() => {
      try {
        state.editor.layout();
      } catch (e) {}
    });
  if (on) toast("Zen Mode - press Esc to exit", "info", 2200);
}
/* ---------- chrome presets & extension UI theming ---------- */
