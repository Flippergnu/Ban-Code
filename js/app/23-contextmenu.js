/* === js/app/23-contextmenu.js — File-tree context menu === */

function hideCtxMenu() {
  var m = $("#ctx-menu");
  if (m) m.style.display = "none";
  _ctxNodeId = null;
  _ctxNode = null;
}
document.addEventListener("click", function (e) {
  if (!e.target.closest("#ctx-menu")) hideCtxMenu();
});
document.addEventListener("contextmenu", function (e) {
  var treeItem = e.target.closest("#tree .tree-item");
  if (treeItem) {
    e.preventDefault();
    var nid = treeItem.getAttribute("data-nid");
    if (!nid) return;
    _ctxNodeId = nid;
    _ctxNode = findNode(state.fileList, nid);
    if (!_ctxNode) return;
    showCtxMenu(e.clientX, e.clientY, _ctxNode);
  } else if (e.target.closest("#tree") && state.fileList.length) {
    /* Right-click on empty tree space - show root folder menu */
    e.preventDefault();
    _ctxNodeId = state.fileList[0].id;
    _ctxNode = state.fileList[0];
    showCtxMenu(e.clientX, e.clientY, state.fileList[0]);
  } else {
    hideCtxMenu();
  }
});
function openCtxMenuAt(x, y, html) {
  const m = $("#ctx-menu");
  if (!m) return;
  m.innerHTML = html;
  m.style.display = "block";
  m.style.left = "0px";
  m.style.top = "0px";
  const rect = m.getBoundingClientRect();
  let mx = x,
    my = y;
  if (x + rect.width > window.innerWidth)
    mx = window.innerWidth - rect.width - 4;
  if (y + rect.height > window.innerHeight)
    my = window.innerHeight - rect.height - 4;
  if (mx < 0) mx = 0;
  if (my < 0) my = 0;
  m.style.left = mx + "px";
  m.style.top = my + "px";
}
function showCtxMenu(x, y, node) {
  var m = $("#ctx-menu");
  if (!m) return;
  var isFolder = node.type === "folder";
  var isFile = !isFolder;
  var h = "";
  if (isFolder) {
    h += '<div class="ctx-label">Folder</div>';
    h +=
      '<div class="ctx-item" onclick="ui.newFileAt(\'' +
      node.id +
      "')\">＋ New File</div>";
    h +=
      '<div class="ctx-item" onclick="ui.newFolderAt(\'' +
      node.id +
      "')\">📁 New Folder</div>";
    h += '<div class="ctx-sep"></div>';
    h +=
      '<div class="ctx-item" onclick="ui.importFilesAt(\'' +
      node.id +
      "')\">📥 Import Files</div>";
    h +=
      '<div class="ctx-item" onclick="ui.importFolderAt(\'' +
      node.id +
      "')\">📦 Import Folder</div>";
    h += '<div class="ctx-sep"></div>';
  } else {
    h += '<div class="ctx-label">File</div>';
    h += '<div class="ctx-item" onclick="ctxOpenFile()">Open</div>';
    if (isFile) {
      var _ce = (node.name.split(".").pop() || "").toLowerCase();
      if (_ce === "html" || _ce === "htm") {
        h +=
          '<div class="ctx-item" onclick="ctxPreviewHtml()">Toggle Preview</div>';
      }
    }
  }
  h += '<div class="ctx-item" onclick="ctxRename()">Rename</div>';
  h += '<div class="ctx-item" onclick="ctxDuplicate()">Duplicate</div>';
  if (isFile) {
    h += '<div class="ctx-item" onclick="ctxCopyPath()">Copy Path</div>';
  }
  h += '<div class="ctx-sep"></div>';
  h += '<div class="ctx-item danger" onclick="ctxDelete()">Delete</div>';
  openCtxMenuAt(x, y, h);
}
function ctxOpenFile() {
  if (_ctxNode && _ctxNode.type === "file") openNode(_ctxNode);
  hideCtxMenu();
}
function ctxPreviewHtml() {
  if (!_ctxNode) return;
  openNode(_ctxNode);
  state.previewMode[_ctxNode.id] = !state.previewMode[_ctxNode.id];
  renderEditor();
  hideCtxMenu();
}
function ctxRename() {
  if (!_ctxNode) return;
  const node = _ctxNode;
  hideCtxMenu();
  appPrompt("Rename", node.name, async (n) => {
    if (!n || !n.trim() || n.trim() === node.name) return;
    try {
      await renameNodeById(node.id, n.trim());
    } catch (err) {
      toast("Rename failed: " + (err.message || err), "error");
    }
  });
}
function ctxDelete() {
  if (!_ctxNode) return;
  const node = _ctxNode;
  hideCtxMenu();
  appConfirm(
    'Delete "' +
      node.name +
      '"' +
      (node.type === "folder" ? " and its contents" : "") +
      "?",
    async (ok) => {
      if (!ok) return;
      try {
        await deleteNodeById(node.id);
      } catch (err) {
        toast("Delete failed: " + (err.message || err), "error");
      }
    },
  );
}
/* ---------- ZIP Export progress helpers ---------- */
var _exportCancelFlag = false;
var _modalLocked = false;
