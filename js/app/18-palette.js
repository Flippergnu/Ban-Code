/* === js/app/18-palette.js — Command palette & quick open with fuzzy matching === */

let _paletteItems = [],
  _palMode = "cmd",
  _palSel = 0;
function openPalette(mode) {
  _palMode = mode;
  _palSel = 0;
  $("#palette-input").value = "";
  const inp = $("#palette-input");
  inp.placeholder =
    mode === "cmd"
      ? "Type a command (Ctrl+Shift+P)..."
      : "Type to open a file...";
  $("#palette-overlay").classList.add("open");
  buildPalette("");
  inp.focus();
}
function closePalette() {
  $("#palette-overlay").classList.remove("open");
}
function fuzzyScore(q, s) {
  q = String(q).toLowerCase();
  s = String(s).toLowerCase();
  let qi = 0,
    score = 0,
    run = 0;
  for (let i = 0; i < s.length && qi < q.length; i++) {
    if (s[i] === q[qi]) {
      qi++;
      run++;
      score += 2 + run;
    } else run = 0;
  }
  return qi === q.length ? score : -1;
}
function buildPalette(q) {
  let items = [];
  if (_palMode === "cmd") {
    items = [
      {
        t: "Open Project Folder...",
        d: "Ctrl+O",
        p: () => ui.openProjectFolder(),
      },
      { t: "Sync Folder", p: () => ui.syncProject() },
      { t: "New File", p: () => ui.newFile() },
      { t: "New Folder", p: () => ui.newFolder() },
      { t: "Add Files to Project...", p: () => ui.importFilesInto() },
      { t: "Add Folder to Project...", p: () => ui.importFolderInto() },
      { t: "Save File", d: "Ctrl+S", p: () => ui.save() },
      { t: "Save All", p: () => ui.saveAll() },
      { t: "Export as ZIP", p: () => ui.exportZip() },
      { t: "Install Extension", p: () => ui.installExtension() },
      { t: "Toggle Terminal", d: "Ctrl+`", p: () => toggleTerminal() },
      {
        t: "Connect Terminal (SSH / Bridge)...",
        p: () => ui.connectTerminal(),
      },
      { t: "Disconnect Terminal", p: () => ui.disconnectTerminal() },
      { t: "Toggle Sidebar", d: "Ctrl+B", p: () => ui.toggleSidebar() },
      { t: "Toggle Zen Mode", d: "Ctrl+Alt+Z", p: () => toggleZen() },
      { t: "Toggle HTML Preview", d: "html", p: () => toggleHtmlPreview() },
      { t: "Format Document", d: "Shift+Alt+F", p: () => formatActiveDoc() },
      { t: "Go to Line...", d: "Ctrl+G", p: () => ui.goToLine() },
      { t: "Toggle Format On Save", p: () => ui.toggleFormatOnSave() },
      { t: "Show Welcome", p: () => ui.showWelcome() },
      { t: "Reset Settings", p: () => ui.resetSettings() },
      { t: "Open Settings", d: "Ctrl+,", p: () => ui.activate("settings") },
      { t: "Search Files", d: "Ctrl+Shift+F", p: () => ui.activate("search") },
      {
        t: "Open Extensions",
        d: "Ctrl+Shift+X",
        p: () => ui.activate("extensions"),
      },
      { t: "Keyboard Shortcuts", p: () => ui.showShortcuts() },
      { t: "About", p: () => ui.about() },
    ];
    _extCommands.forEach((c) =>
      items.push({ t: "🧩 " + c.title, d: "ext", p: () => runExtCommand(c) }),
    );
  } else {
    const all = state.fileList.flatMap((n) =>
      n.type === "file" ? [n] : n.children || [],
    );
    items = all.map((f) => ({
      t: fileIcon(f.name) + " " + f.name,
      d: path(f),
      p: () => openNode(f),
    }));
    if (!items.length)
      items = [
        { t: "(empty workspace)", p: () => toast("Add a file first", "info") },
      ];
  }
  const ql = q.toLowerCase().trim();
  if (ql)
    items = items
      .map((i) => ({ i, s: fuzzyScore(ql, i.t) }))
      .filter((x) => x.s >= 0)
      .sort((a, b) => b.s - a.s)
      .map((x) => x.i);
  _paletteItems = items;
  _palSel = Math.max(0, Math.min(_palSel, items.length - 1));
  renderPaletteList();
}
function path(node) {
  return node.path || node.name;
}
function renderPaletteList() {
  const list = $("#palette-list");
  if (!_paletteItems.length) {
    list.innerHTML =
      '<div class="muted" style="padding:14px;text-align:center">No results</div>';
    return;
  }
  list.innerHTML = _paletteItems
    .map(
      (i, idx) =>
        '<div class="palette-item ' +
        (idx === _palSel ? "sel" : "") +
        '" data-i="' +
        idx +
        '"><span>' +
        i.t +
        '</span><span class="pk">' +
        esc(i.d || "") +
        "</span></div>",
    )
    .join("");
  $$("#palette-list .palette-item").forEach((el) => {
    el.onmouseenter = () => {
      _palSel = +el.getAttribute("data-i");
      renderPaletteList();
    };
    el.onclick = () => {
      closePalette();
      const it = _paletteItems[+el.getAttribute("data-i")];
      if (it && typeof it.p === "function") it.p();
    };
  });
  const sel = $("#palette-list .sel");
  if (sel) sel.scrollIntoView({ block: "nearest" });
}
$("#palette-input").addEventListener("input", (e) => {
  _palSel = 0;
  buildPalette(e.target.value);
});
$("#palette-input").addEventListener("keydown", (e) => {
  if (e.key === "Enter") {
    e.preventDefault();
    const it = _paletteItems[_palSel];
    if (it && typeof it.p === "function") {
      closePalette();
      it.p();
    }
  } else if (e.key === "ArrowDown") {
    e.preventDefault();
    _palSel = Math.min(_palSel + 1, _paletteItems.length - 1);
    renderPaletteList();
  } else if (e.key === "ArrowUp") {
    e.preventDefault();
    _palSel = Math.max(_palSel - 1, 0);
    renderPaletteList();
  } else if (e.key === "Escape") {
    closePalette();
  }
});
$("#palette-overlay").addEventListener("click", (e) => {
  if (e.target.id === "palette-overlay") closePalette();
});

/* ---------- modal ---------- */
