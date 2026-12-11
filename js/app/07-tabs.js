/* === js/app/07-tabs.js — Editor tabs: rendering, click handling, tab context menu === */

function renderTabs() {
  const t = $("#tabs");
  if (!t) return;
  if (!state.openFiles.length) {
    t.innerHTML =
      '<div style="padding:8px 14px;font-size:12px;color:var(--dim)">No files open</div>';
    return;
  }
  t.innerHTML = state.openFiles
    .map((f) => {
      const act = f.id === state.activeFileId;
      return (
        '<div class="tab ' +
        (act ? "active" : "") +
        '" data-id="' +
        f.id +
        '"><span>' +
        fileIcon(f.name) +
        "</span>" +
        '<span class="tname">' +
        esc(f.name) +
        "</span>" +
        (f.modified ? '<span class="dirty"></span>' : "") +
        '<span class="close" data-close="' +
        f.id +
        '" title="Close">x</span></div>'
      );
    })
    .join("");
}
document.addEventListener("click", (e) => {
  const c = e.target.closest("[data-close]");
  if (c) {
    e.stopPropagation();
    closeFile(c.getAttribute("data-close"));
    return;
  }
  const tab = e.target.closest(".tab");
  if (tab && !e.target.closest(".close")) {
    state.activeFileId = tab.getAttribute("data-id");
    renderTabs();
    renderEditor();
    renderStatusbar();
  }
});
/* Tab middle-click close + right-click tab menu */
$("#tabs").addEventListener("auxclick", (e) => {
  if (e.button === 1) {
    const tab = e.target.closest(".tab");
    if (tab) {
      e.preventDefault();
      closeFile(tab.getAttribute("data-id"));
    }
  }
});
$("#tabs").addEventListener("contextmenu", (e) => {
  const tab = e.target.closest(".tab");
  if (!tab) return;
  e.preventDefault();
  showTabCtxMenu(e.clientX, e.clientY, tab.getAttribute("data-id"));
});
function showTabCtxMenu(x, y, id) {
  const f = state.openFiles.find((o) => o.id === id);
  let h =
    '<div class="ctx-label">Editor Tab</div>' +
    '<div class="ctx-item" onclick="ctxTab(\'' +
    id +
    "','close')\">✕ Close</div>" +
    '<div class="ctx-item" onclick="ctxTab(\'' +
    id +
    "','others')\">⧉ Close Others</div>" +
    '<div class="ctx-item" onclick="ctxTab(null,\'all\')">🗙 Close All</div>';
  if (f)
    h +=
      '<div class="ctx-sep"></div><div class="ctx-item" onclick="ctxTab(\'' +
      id +
      "','path')\">🔗 Copy Path</div>";
  openCtxMenuAt(x, y, h);
}
window.ctxTab = (id, op) => {
  if (op === "close" && id) closeFile(id);
  else if (op === "others" && id)
    state.openFiles
      .filter((o) => o.id !== id)
      .slice()
      .forEach((o) => closeFile(o.id));
  else if (op === "all")
    state.openFiles.slice().forEach((o) => closeFile(o.id));
  else if (op === "path" && id) {
    const o = state.openFiles.find((z) => z.id === id);
    if (o)
      navigator.clipboard
        .writeText(o.path || o.name)
        .then(() => toast("Path copied", "success", 1400))
        .catch(() => {});
  }
  hideCtxMenu();
};

/* ---------- explorer ---------- */
