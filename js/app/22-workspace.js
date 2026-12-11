/* === js/app/22-workspace.js — Workspace auto-save to browser storage and restore on reload === */

function saveWorkspace(force) {
  try {
    if (fsMode()) {
      LS.set("workspace", {
        v: 2,
        mode: "disk",
        name: state.fs.rootName,
        ts: Date.now(),
      });
      if (force) state.projectDirty = false;
      return;
    }
    if (!state.fileList.length) return;
    if (!state.settings.autoSave && !force) return;
    const root = state.fileList[0];
    state.openFiles.forEach((f) => {
      const n = findNode(state.fileList, f.id);
      if (n) n.content = f.content;
    });
    pushRecentProject(root.name);
    const snap = {
      name: root.name,
      lazy: !!state.lazyImport,
      savedAt: Date.now(),
      files: treeToFlatSkipLazy(root.children, root.name),
      tabs: state.openFiles.map((f) => f.path || f.name),
      active:
        (currentOpen() && (currentOpen().path || currentOpen().name)) || "",
    };
    const json = JSON.stringify(snap);
    if (json.length > 4500000) {
      LS.del("workspace");
      return;
    }
    localStorage.setItem("ban.workspace", json);
    state.projectDirty = false;
  } catch (e) {}
}
function restoreWorkspace() {
  try {
    const snap = LS.get("workspace", null);
    if (!snap || !Array.isArray(snap.files) || !snap.files.length) return false;
    if (snap.mode === "disk") return false; // real folder must be reopened (browser permission required)
    // restore in-memory workspace (legacy)
    const name = snap.name || "Project";
    const fl = snap.files.map((f) => ({
      name: f.name,
      path: f.path || f.name,
      content: f.content || "",
      binary: !!f.binary,
      mime: f.mime || "",
      type: "file",
    }));
    state.fileList = [
      {
        id: uid(),
        name: name,
        type: "folder",
        isOpen: true,
        children: buildNodeTree(fl, name, true),
        path: name,
      },
    ];
    (snap.openTabs || []).forEach((p) => {
      const node = findNodeByRef(p.path || p.name, "file");
      if (node) openNode(node);
    });
    if (snap.active) {
      const a = findNode(state.fileList, snap.active);
      if (a) openNode(a);
    }
    state.projectDirty = false;
    state.fs.mode = "memory";
    renderExplorer();
    renderStatusbar();
    renderTabs();
    return true;
  } catch (e) {
    console.warn("restore failed", e);
    return false;
  }
}
setInterval(() => {
  if (fsMode()) return;
  if (state.projectDirty) saveWorkspace(false);
}, 20000);
window.addEventListener("beforeunload", (e) => {
  // save lightweight UI state
  try {
    saveWorkspace(false);
  } catch (_) {}
  if (hasUnsavedWork()) {
    e.preventDefault();
    e.returnValue = "";
    return "";
  }
});

/* ---------- Right-click context menu ---------- */
var _ctxNodeId = null;
var _ctxNode = null;
