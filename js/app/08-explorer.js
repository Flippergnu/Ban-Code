/* === js/app/08-explorer.js — File explorer tree: rendering, paging, folder toggle === */

const _TREE_PAGE_SIZE = 500; // Keep the DOM responsive while allowing arbitrarily large folders.
const _TREE_PAGE_STEP = 1000;

function renderExplorer() {
  const body = $("#side-body");
  if (!body || state.activityView !== "explorer") return;
  body.innerHTML =
    '<div class="sec-title">WORKSPACE</div>' +
    '<div id="tree"></div>' +
    '<div class="divider"></div>' +
    (state.fileList.length
      ? '<div style="display:flex;gap:6px;flex-wrap:wrap">' +
        '<button class="btn sm" onclick="ui.newFile()">+ File</button>' +
        '<button class="btn sm" onclick="ui.newFolder()">+ Folder</button>' +
        '<button class="btn sm" onclick="ui.importFilesInto()">Add Files</button>' +
        '<button class="btn sm" onclick="ui.importFolderInto()">Add Folder</button>' +
        "</div>"
      : '<div style="display:flex;gap:6px;flex-wrap:wrap"><button class="btn sm primary" onclick="ui.openProjectFolder()">Open Folder</button></div>') +
    (fsMode()
      ? '<button class="btn sm block" onclick="syncProjectFromDisk(true)">Sync Folder</button>'
      : "") +
    '<button class="btn sm block" onclick="ui.exportZip()">Export as ZIP</button>';
  const tree = $("#tree");
  if (!state.fileList.length) {
    tree.innerHTML =
      '<div class="muted" style="padding:18px 12px;text-align:center;font-size:12px;line-height:1.7">No folder open<br><span style="opacity:.8">Open a real folder to get started.</span></div>';
    return;
  }
  renderNodesInto(state.fileList, tree, 0);
}

function treePageSize(node) {
  return Math.max(_TREE_PAGE_SIZE, Number(node._treeVisibleCount) || 0);
}

function appendTreeMoreButton(container, folder, depth, shown, total) {
  const more = document.createElement("div");
  more.className = "tree-more";
  more.style.cssText =
    "padding:6px " +
    (8 + depth * 16) +
    "px;display:flex;gap:6px;align-items:center;flex-wrap:wrap";
  more.innerHTML =
    '<span class="muted" style="font-size:11px">' +
    (total - shown).toLocaleString() +
    " more item" +
    (total - shown === 1 ? "" : "s") +
    "</span>" +
    '<button class="btn sm" data-tree-more="' +
    folder.id +
    '">Show more</button>' +
    '<button class="btn sm" data-tree-all="' +
    folder.id +
    '">Show all</button>';
  container.appendChild(more);
}

function renderNodesInto(nodes, container, depth) {
  if (!nodes || !nodes.length) return;
  const frag = document.createDocumentFragment();

  for (let i = 0; i < nodes.length; i++) {
    const n = nodes[i];
    const row = document.createElement("div");
    row.className = "tree-item";
    row.setAttribute("data-nid", n.id);

    if (n.type === "folder") {
      row.innerHTML =
        '<span class="tree-caret">' +
        (n.isOpen ? "&#9662;" : "&#9656;") +
        '</span><span class="tree-kind">DIR</span><span class="name">' +
        esc(n.name) +
        "</span>" +
        '<span class="tbtn"><button data-nf="' +
        n.id +
        '" title="New file">+f</button><button data-nd="' +
        n.id +
        '" title="New folder">+d</button><button data-if="' +
        n.id +
        '" title="Import files">^f</button><button data-idir="' +
        n.id +
        '" title="Import folder">^d</button></span>';
      row.style.paddingLeft = 8 + depth * 16 + "px";
      frag.appendChild(row);

      const ch = document.createElement("div");
      ch.className = "child" + (n.isOpen ? " open" : "");
      ch.setAttribute("data-cid", n.id);
      ch.setAttribute("data-depth", depth + 1);

      if (n.isOpen && n.children && n.children.length) {
        const shown = Math.min(n.children.length, treePageSize(n));
        renderNodesInto(n.children.slice(0, shown), ch, depth + 1);
        if (shown < n.children.length)
          appendTreeMoreButton(ch, n, depth + 1, shown, n.children.length);
      }
      frag.appendChild(ch);
    } else {
      if (n.id === state.activeFileId) row.className += " active";
      row.innerHTML =
        "<span>" +
        fileIcon(n.name) +
        '</span><span class="name">' +
        esc(n.name) +
        "</span>" +
        '<span class="tbtn"><button data-rm="' +
        n.id +
        '" title="Delete">x</button></span>';
      row.style.paddingLeft = 8 + depth * 16 + "px";
      frag.appendChild(row);
    }
  }
  container.appendChild(frag);
}

function showMoreTreeItems(id, all) {
  const node = findNode(state.fileList, id);
  if (!node || node.type !== "folder" || !node.children) return;
  if (all) {
    node._treeVisibleCount = node.children.length;
  } else {
    node._treeVisibleCount = Math.min(
      node.children.length,
      treePageSize(node) + _TREE_PAGE_STEP,
    );
  }
  renderExplorer();
  const child = document.querySelector('[data-cid="' + id + '"]');
  if (child) child.scrollIntoView({ block: "nearest" });
}

function toggleFolderNode(id) {
  const node = findNode(state.fileList, id);
  if (!node || node.type !== "folder") return;
  node.isOpen = !node.isOpen;
  const ch = document.querySelector('[data-cid="' + id + '"]');
  if (!ch) {
    renderExplorer();
    return;
  }
  const row = ch.previousElementSibling;
  if (node.isOpen) {
    ch.classList.add("open");
    ch.innerHTML = "";
    if (node.children && node.children.length) {
      const depth = parseInt(ch.getAttribute("data-depth")) || 0;
      const shown = Math.min(node.children.length, treePageSize(node));
      renderNodesInto(node.children.slice(0, shown), ch, depth);
      if (shown < node.children.length)
        appendTreeMoreButton(ch, node, depth, shown, node.children.length);
    }
    if (row && row.children[0]) row.children[0].innerHTML = "&#9662;";
  } else {
    ch.classList.remove("open");
    ch.innerHTML = "";
    if (row && row.children[0]) row.children[0].innerHTML = "&#9656;";
  }
}

/* Event delegation for tree interactions — single listener instead of per-node handlers */
var _documentTreeHandler = function (e) {
  const more = e.target.closest("#tree [data-tree-more]");
  if (more) {
    e.stopPropagation();
    showMoreTreeItems(more.getAttribute("data-tree-more"), false);
    return;
  }
  const all = e.target.closest("#tree [data-tree-all]");
  if (all) {
    e.stopPropagation();
    showMoreTreeItems(all.getAttribute("data-tree-all"), true);
    return;
  }

  const btn = e.target.closest("#tree .tbtn button");
  if (btn) {
    e.stopPropagation();
    const v = btn.getAttribute("data-nf");
    if (v) {
      ui.newFileAt(v);
      return;
    }
    const v2 = btn.getAttribute("data-nd");
    if (v2) {
      ui.newFolderAt(v2);
      return;
    }
    const v3 = btn.getAttribute("data-if");
    if (v3) {
      ui.importFilesAt(v3);
      return;
    }
    const v4 = btn.getAttribute("data-idir");
    if (v4) {
      ui.importFolderAt(v4);
      return;
    }
    const v5 = btn.getAttribute("data-rm");
    if (v5) {
      const node = findNode(state.fileList, v5);
      if (!node) return;
      appConfirm(
        'Delete "' +
          node.name +
          '"' +
          (node.type === "folder" ? " and its contents" : "") +
          "?",
        async (ok) => {
          if (!ok) return;
          await deleteNodeById(node.id);
        },
      );
      return;
    }
    return;
  }

  const item = e.target.closest("#tree .tree-item");
  if (item && !e.target.closest(".tbtn")) {
    const nid = item.getAttribute("data-nid");
    if (nid) {
      const nd = findNode(state.fileList, nid);
      if (nd) {
        if (nd.type === "folder") toggleFolderNode(nid);
        else openNode(nd);
      }
    }
  }
};
document.addEventListener("click", _documentTreeHandler);

function toggleAll(open) {
  const maxD = open ? 3 : 999;
  const w = (n, d) =>
    n.forEach((x) => {
      if (x.children) {
        x.isOpen = d < maxD ? open : false;
        if (open)
          x._treeVisibleCount = Math.min(x.children.length, _TREE_PAGE_SIZE);
        w(x.children, d + 1);
      }
    });
  w(state.fileList, 0);
  renderExplorer();
}

/* ---------- Monaco ---------- */
