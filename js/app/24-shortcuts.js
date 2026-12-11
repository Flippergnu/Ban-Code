/* === js/app/24-shortcuts.js — Global keyboard shortcuts and renderAll === */

function combo(e) {
  let k = e.key.toLowerCase();
  if (k === " ") k = "space";
  let c = "";
  if (e.ctrlKey || e.metaKey) c += "ctrl+";
  if (e.altKey) c += "alt+";
  if (e.shiftKey) c += "shift+";
  c += k;
  return c;
}
function isTypingTarget(e) {
  const t = e.target;
  return (
    t &&
    (t.tagName === "INPUT" ||
      t.tagName === "TEXTAREA" ||
      t.isContentEditable ||
      (t.classList && t.classList.contains("monaco-editor")))
  );
}
document.addEventListener("keydown", (e) => {
  // Exit Zen mode with Escape
  if (e.key === "Escape" && document.body.classList.contains("zen")) {
    e.preventDefault();
    toggleZen(false);
    return;
  }
  // Extension keybindings
  const c = combo(e);
  for (const kb of _extKeybinds) {
    if (kb.key === c) {
      kb.handler();
      e.preventDefault();
      return;
    }
  }
  const ctrl = e.ctrlKey || e.metaKey;
  if (ctrl && e.altKey && e.key.toLowerCase() === "z") {
    e.preventDefault();
    toggleZen();
    return;
  }
  if (ctrl && e.shiftKey && e.key.toLowerCase() === "p") {
    e.preventDefault();
    openPalette("cmd");
    return;
  }
  if (ctrl && !e.shiftKey && (e.key === "+" || e.key === "=")) {
    e.preventDefault();
    ui.zoom(1);
    return;
  }
  if (ctrl && !e.shiftKey && e.key === "-") {
    e.preventDefault();
    ui.zoom(-1);
    return;
  }
  if (ctrl && !e.shiftKey && e.key.toLowerCase() === "p") {
    e.preventDefault();
    openPalette("files");
    return;
  }
  if (ctrl && e.shiftKey && e.key.toLowerCase() === "x") {
    e.preventDefault();
    ui.activate("extensions");
    return;
  }
  if (ctrl && e.shiftKey && e.key.toLowerCase() === "f") {
    e.preventDefault();
    ui.activate("search");
    return;
  }
  if (ctrl && e.shiftKey && e.key.toLowerCase() === "e") {
    e.preventDefault();
    ui.activate("explorer");
    return;
  }
  if (ctrl && e.shiftKey && e.key.toLowerCase() === "s") {
    e.preventDefault();
    ui.saveAll();
    return;
  }
  if (ctrl && !e.shiftKey && e.key.toLowerCase() === "s") {
    e.preventDefault();
    ui.save();
    return;
  }
  if (ctrl && !e.shiftKey && e.key.toLowerCase() === "w") {
    e.preventDefault();
    ui.closeActive();
    return;
  }
  if (ctrl && !e.shiftKey && e.key.toLowerCase() === "b") {
    e.preventDefault();
    ui.toggleSidebar();
    return;
  }
  if (ctrl && !e.shiftKey && e.key.toLowerCase() === ",") {
    e.preventDefault();
    ui.activate("settings");
    return;
  }
  if (ctrl && !e.shiftKey && e.key === "`") {
    e.preventDefault();
    toggleTerminal();
    return;
  }
  if (ctrl && !e.shiftKey && e.key.toLowerCase() === "o") {
    e.preventDefault();
    ui.openProjectFolder();
    return;
  }
  if (ctrl && !e.shiftKey && e.key === "0") {
    e.preventDefault();
    ui.resetZoom();
    return;
  }
  if (ctrl && !e.shiftKey && e.key.toLowerCase() === "g") {
    e.preventDefault();
    ui.goToLine();
    return;
  }
});

/* ---------- boot ---------- */
function renderAll() {
  renderActivityBar();
  renderSidebar();
  renderTabs();
  renderEditor();
  renderStatusbar();
  updateExtCount();
  buildMenus();
}
