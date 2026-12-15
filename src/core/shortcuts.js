/* === src/core/shortcuts.js — global keybindings (v5: data-driven, single handler) === */
import { useStore } from "./store";

/* Normalizes a KeyboardEvent to "Ctrl+Shift+K"-ish form (Mac uses Meta). */
export function eventKey(e) {
  const parts = [];
  if (e.ctrlKey || e.metaKey) parts.push("Mod");
  if (e.shiftKey) parts.push("Shift");
  if (e.altKey) parts.push("Alt");
  let k = e.key;
  if (k === " ") k = "Space";
  if (k.length === 1) k = k.toUpperCase();
  parts.push(k);
  return parts.join("+");
}

export function matchBinding(e, binding) {
  const normalized = binding.replace("Ctrl+", "Mod+").replace("Cmd+", "Mod+");
  return eventKey(e) === normalized;
}

/* Returns true when the event was consumed. */
export function handleGlobalShortcut(e, ctx) {
  const s = useStore.getState();
  const mod = e.ctrlKey || e.metaKey;

  /* Esc closes overlays first (and exits zen mode). */
  if (e.key === "Escape") {
    if (s.palette) { s.closePalette(); return true; }
    if (s.dialog) { s.closeDialog(null); return true; }
    if (s.contextMenu) { s.closeContextMenu(); return true; }
    if (s.zen) { s.toggleZen(); return true; }
    return false;
  }

  if (s.palette) {
    if (e.key === "ArrowDown") { useStore.setState({ palette: { ...s.palette, sel: s.palette.sel + 1 } }); return true; }
    if (e.key === "ArrowUp") { useStore.setState({ palette: { ...s.palette, sel: Math.max(0, s.palette.sel - 1) } }); return true; }
    if (e.key === "Enter") { ctx.paletteCommit?.(); return true; }
    return false; // let typing flow into the palette input
  }
  if (s.dialog) return false;

  /* Ctrl+P — Quick Open (v4 parity) */
  if (mod && !e.shiftKey && e.key.toLowerCase() === "p") {
    e.preventDefault();
    s.openPalette("file");
    return true;
  }
  /* Ctrl+Shift+P — Command Palette */
  if (mod && e.shiftKey && e.key.toLowerCase() === "p") {
    e.preventDefault();
    s.openPalette("cmd");
    return true;
  }
  /* Ctrl+B — sidebar */
  if (mod && e.key.toLowerCase() === "b") { e.preventDefault(); s.toggleSidebar(); return true; }
  /* Ctrl+` — terminal */
  if (mod && (e.key === "`" || e.code === "Backquote")) { e.preventDefault(); s.toggleTerminal(); return true; }
  /* Ctrl+S — save (browser save is overridden globally in App) */
  if (mod && e.key.toLowerCase() === "s" && !e.shiftKey) { e.preventDefault(); ctx.save?.(); return true; }
  /* Ctrl+Shift+S — save all */
  if (mod && e.shiftKey && e.key.toLowerCase() === "s") { e.preventDefault(); s.saveAll(); return true; }
  /* Ctrl+N — new file (browser new window overridden) */
  if (mod && !e.shiftKey && e.key.toLowerCase() === "n") { e.preventDefault(); ctx.newFile?.(); return true; }
  /* Ctrl+W — close tab */
  if (mod && !e.shiftKey && e.key.toLowerCase() === "w") { e.preventDefault(); if (s.activeId) s.closeTab(s.activeId); return true; }
  /* Ctrl+Alt+Z — zen mode */
  if (mod && e.altKey && e.key.toLowerCase() === "z") { e.preventDefault(); s.toggleZen(); return true; }
  /* Ctrl+Shift+F — project search */
  if (mod && e.shiftKey && e.key.toLowerCase() === "f") { e.preventDefault(); s.setSidebarView("search"); return true; }
  /* Ctrl+, — settings */
  if (mod && e.key === ",") { e.preventDefault(); s.setSidebarView("settings"); return true; }
  /* Ctrl+Shift+. — toggle snow 🎄 */
  if (mod && e.shiftKey && (e.key === "." || e.key === ">")) { e.preventDefault(); s.toggleSnow(); return true; }
  return false;
}

/* Extension-contributed keybindings are checked after built-ins. */
export function matchExtensionBinding(e, binding) {
  return matchBinding(e, binding);
}
