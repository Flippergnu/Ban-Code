/* === js/app/25-main.js — Boot sequence and global exports (must stay last) === */

function boot() {
  // restore installed extensions
  state.extensions = LS.get("extensions", []);
  state.extensions.forEach((x) => {
    registerExtensionSnippets(x);
    installKeybindings(x);
    installCommands(x);
  });
  rebuildExtensionRuntime();
  const restored = restoreWorkspace();
  renderActivityBar();
  renderSidebar();
  renderTabs();
  renderStatusbar();
  updateExtCount();
  if (!restored) renderWelcome();
  else {
    if (state.openFiles.length) toast("Workspace restored ☁️", "success", 2000);
    renderEditor();
    if (!state.openFiles.length) renderWelcome();
  }
  initMonaco();
  setTimeout(activateStartupExtensions, 600);
}
// wire the term head buttons already bound above
window.ui = ui;
window.toggleTerminal = toggleTerminal;
boot();
