/* === js/app/06-files.js — File operations: create/open/save/rename/delete, recents, welcome screen === */

function findNode(nodes, id) {
  for (const n of nodes) {
    if (n.id === id) return n;
    if (n.children) {
      const r = findNode(n.children, id);
      if (r) return r;
    }
  }
  return null;
}
function removeNode(nodes, id) {
  const o = [];
  for (const n of nodes) {
    if (n.id === id) continue;
    if (n.children) n.children = removeNode(n.children, id);
    o.push(n);
  }
  return o;
}
function findNodeByPath(nodes, p) {
  for (const n of nodes) {
    if (n.path === p) return n;
    if (n.children) {
      const r = findNodeByPath(n.children, p);
      if (r) return r;
    }
  }
  return null;
}
function findParentAndIndex(nodes, id, parent = null) {
  for (let i = 0; i < nodes.length; i++) {
    const n = nodes[i];
    if (n.id === id) return { parent, arr: nodes, index: i };
    if (n.children) {
      const r = findParentAndIndex(n.children, id, n);
      if (r) return r;
    }
  }
  return null;
}
function walkNodes(nodes, fn, parent = null) {
  for (const n of nodes) {
    fn(n, parent);
    if (n.children) walkNodes(n.children, fn, n);
  }
}
function fsMode() {
  return state.fs && state.fs.mode === "disk" && state.fs.rootHandle;
}
function hasUnsavedWork() {
  return state.openFiles.some((f) => f.modified);
}
function defaultContent(name) {
  const l = langFromName(name);
  if (l === "html")
    return (
      '<!DOCTYPE html>\n<html lang="en">\n<head>\n  <meta charset="UTF-8">\n  <meta name="viewport" content="width=device-width, initial-scale=1.0">\n  <title>' +
      name +
      "</title>\n</head>\n<body>\n  \n</body>\n</html>"
    );
  if (l === "css") return "/* " + name + " */\n\n";
  if (l === "json") return "{\n  \n}";
  if (l === "markdown") return "# " + name.replace(/\.md$/, "") + "\n\n";
  if (l === "javascript" || l === "typescript") return "// " + name + "\n\n";
  if (l === "python") return "#" + name + "\n\n";
  return "";
}
function makeNode(name, type, parentPath) {
  const id = uid();
  const node = { id, name, type };
  if (type === "folder") {
    node.children = [];
    node.isOpen = true;
  } else {
    node.language = langFromName(name);
    node.content = "";
    node.path = (parentPath ? parentPath + "/" : "") + name;
  }
  return node;
}
async function createFile(name, content, language, parentId, noRender) {
  if (!state.fileList.length && !noRender) {
    toast("Open a folder first", "info");
    return null;
  }
  const parent = parentId
    ? findNode(state.fileList, parentId)
    : state.fileList[0];
  const base =
    parent && parent.type === "folder"
      ? parent.path || parent.name
      : state.fileList[0]
        ? state.fileList[0].path
        : "";
  const path = base ? base + "/" + name : name;
  if (findNodeByPath(state.fileList, path)) {
    toast("File already exists: " + name, "error");
    return null;
  }
  const node = {
    id: uid(),
    name,
    type: "file",
    language: language || langFromName(name),
    content: content || defaultContent(name),
    path,
  };
  if (fsMode()) {
    try {
      await fsEnsureDir(base);
      const dir =
        state.fs.dirHandleMap.get(_fsKey(base)) || state.fs.rootHandle;
      const fh = await dir.getFileHandle(name, { create: true });
      state.fs.handleMap.set(_fsKey(path), fh);
      const w = await fh.createWritable();
      await w.write(node.content || "");
      await w.close();
      try {
        const file = await fh.getFile();
        state.fs.fileMeta.set(_fsKey(path), {
          lastModified: file.lastModified,
          size: file.size,
        });
        node._lastModified = file.lastModified;
        node._size = file.size;
      } catch (e) {}
    } catch (e) {
      console.error(e);
      toast("Could not create file on disk: " + (e.message || e), "error");
      return null;
    }
  }
  if (parent && parent.type === "folder") parent.children.push(node);
  else state.fileList.push(node);
  state.projectDirty = !fsMode();
  if (!noRender) {
    openNode(node);
    renderExplorer();
    renderStatusbar();
  }
  return node;
}
async function createFolder(name, parentId, noRender) {
  if (!state.fileList.length && !noRender) {
    toast("Open a folder first", "info");
    return null;
  }
  const parent = parentId
    ? findNode(state.fileList, parentId)
    : state.fileList[0];
  const base =
    parent && parent.type === "folder"
      ? parent.path || parent.name
      : state.fileList[0]
        ? state.fileList[0].path
        : "";
  const path = base ? base + "/" + name : name;
  if (findNodeByPath(state.fileList, path)) {
    toast("Folder already exists: " + name, "error");
    return null;
  }
  const node = {
    id: uid(),
    name,
    type: "folder",
    isOpen: true,
    children: [],
    path,
  };
  if (fsMode()) {
    try {
      const dir =
        state.fs.dirHandleMap.get(_fsKey(base)) || (await fsEnsureDir(base));
      const dh = await dir.getDirectoryHandle(name, { create: true });
      state.fs.dirHandleMap.set(_fsKey(path), dh);
    } catch (e) {
      console.error(e);
      toast("Could not create folder on disk: " + (e.message || e), "error");
      return null;
    }
  }
  if (parent && parent.type === "folder") parent.children.push(node);
  else state.fileList.push(node);
  state.projectDirty = !fsMode();
  if (!noRender) {
    renderExplorer();
    renderStatusbar();
  }
  return node;
}
async function openNode(node, opts) {
  if (node.type !== "file") return;
  // If in disk mode and content not loaded yet, read it now
  if (fsMode() && node._lazy && !node._contentLoaded) {
    try {
      const fh = state.fs.handleMap.get(_fsKey(node.path));
      if (fh) {
        const file = await fh.getFile();
        const kind = mediaKindOf(node.name);
        if (kind && extOf(node.name) !== "svg") {
          const dataUrl = await new Promise((res, rej) => {
            const r = new FileReader();
            r.onload = () => res(r.result);
            r.onerror = rej;
            r.readAsDataURL(file);
          });
          node.content = String(dataUrl);
          node.binary = true;
          node.mime = MIME_BY_EXT[extOf(node.name)] || file.type || "";
        } else {
          node.content = await file.text();
          node.binary = false;
        }
        node._contentLoaded = true;
        node._lazy = false;
        state.fs.fileMeta.set(_fsKey(node.path), {
          lastModified: file.lastModified,
          size: file.size,
        });
        node._lastModified = file.lastModified;
        node._size = file.size;
      }
    } catch (e) {
      console.warn("lazy read failed", e);
    }
  }
  let of = state.openFiles.find((f) => f.id === node.id);
  if (!of) {
    of = {
      id: node.id,
      name: node.name,
      content: node.content || "",
      language: node.language || "plaintext",
      path: node.path || node.name,
      modified: false,
      binary: !!node.binary,
      mime: node.mime || "",
    };
    state.openFiles.push(of);
  } else {
    // sync in case disk refresh updated node content
    if (!of.modified) {
      of.content = node.content || "";
      of.binary = !!node.binary;
      of.mime = node.mime || "";
    }
  }
  state.activeFileId = node.id;
  renderTabs();
  renderEditor();
  renderStatusbar();
  setDocName(node.name);
  renderBreadcrumb(state.openFiles.find((f) => f.id === node.id) || node);
  if (opts && opts.line && state.monacoReady)
    setTimeout(() => jumpToLine(opts.line, opts.query), 80);
  // Lazy load content from stored file/entry reference (for large project imports)
  if (!node.content && node.path) {
    const apply = (rd) => {
      applyLazyContent(node, rd);
    };
    if (_pendingFileRefs.has(node.path)) {
      const file = _pendingFileRefs.get(node.path);
      _pendingFileRefs.delete(node.path);
      readFileSmart(file, node.name)
        .then(apply)
        .catch(() => {});
    } else if (_pendingEntryRefs.has(node.path)) {
      const entry = _pendingEntryRefs.get(node.path);
      _pendingEntryRefs.delete(node.path);
      entry.file(
        (file) => {
          readFileSmart(file, node.name)
            .then(apply)
            .catch(() => {});
        },
        () => {},
      );
    }
  }
}
function applyLazyContent(node, rd) {
  node.content = rd.content;
  node._lazy = false;
  node._contentLoaded = true;
  if (rd.binary) {
    node.binary = true;
    node.mime = rd.mime;
  }
  const f = state.openFiles.find((x) => x.id === node.id);
  if (f) {
    f.content = rd.content;
    f.binary = !!node.binary;
    f.mime = node.mime || "";
  }
  if (state.activeFileId === node.id) {
    if (window.monaco) {
      try {
        const cur = f || node;
        const uri = monaco.Uri.parse(
          "inmemory://" + encodeURIComponent(cur.path || cur.name),
        );
        const m = monaco.editor.getModel(uri);
        if (m) m.dispose();
      } catch (e) {}
    }
    state.viewMode = "";
    state.viewFileId = "";
    renderEditor();
  }
}

async function saveFileById(id, opts) {
  const f =
    state.openFiles.find((x) => x.id === id) ||
    (findNode(state.fileList, id)
      ? {
          id,
          ...(() => {
            const n = findNode(state.fileList, id);
            return {
              name: n.name,
              content: n.content || "",
              path: n.path,
              binary: !!n.binary,
            };
          })(),
        }
      : null);
  if (!f) return false;
  // flush active editor
  if (
    state.activeFileId === id &&
    state.editor &&
    !f.binary &&
    !state.viewMode
  ) {
    try {
      f.content = state.editor.getValue();
    } catch (e) {}
  }
  const node = findNode(state.fileList, id);
  if (node) {
    node.content = f.content;
    node._lazy = false;
    node._contentLoaded = true;
    if (fsMode() && !f.binary) {
      try {
        await fsWriteNodeFile(node, f.content);
      } catch (e) {
        console.error(e);
        if (!opts || !opts.silent)
          toast("Save failed: " + (e.message || e), "error");
        return false;
      }
    }
  }
  const of = state.openFiles.find((x) => x.id === id);
  if (of) {
    of.modified = false;
    of.content = f.content;
  }
  state.projectDirty = fsMode()
    ? state.openFiles.some((x) => x.modified)
    : true;
  renderTabs();
  renderStatusbar();
  if (!opts || !opts.silent)
    toast("Saved " + (f.name || node?.name || "file"), "success");
  return true;
}

async function saveAllOpenFiles(opts) {
  const ids = state.openFiles
    .filter((f) => f.modified || fsMode())
    .map((f) => f.id);
  for (const id of ids) {
    await saveFileById(id, { silent: true });
  }
  if (!opts || !opts.silent) toast("Saved all files", "success");
}

async function deleteNodeById(id) {
  const node = findNode(state.fileList, id);
  if (!node) return;
  // close open files under node
  const toClose = [];
  walkNodes([node], (n) => {
    if (n.type === "file") toClose.push(n.id);
  });
  for (const fid of toClose) closeFile(fid);
  if (fsMode()) {
    try {
      await fsDeletePath(node.path, node.type);
    } catch (e) {
      console.error(e);
      toast("Delete failed on disk: " + (e.message || e), "error");
      return;
    }
  }
  state.fileList = removeNode(state.fileList, id);
  state.projectDirty = !fsMode();
  renderExplorer();
  renderStatusbar();
  renderTabs();
}

async function renameNodeById(id, newName) {
  const node = findNode(state.fileList, id);
  if (!node || !newName) return;
  const parentPath =
    _fsParentPath(node.path) ||
    (state.fileList[0] ? state.fileList[0].path : "");
  const newPath = _fsJoin(parentPath, newName);
  if (findNodeByPath(state.fileList, newPath)) {
    toast("Name already exists", "error");
    return;
  }
  const oldPath = node.path;
  if (fsMode()) {
    try {
      if (node.type === "file") {
        // ensure latest content
        const of = state.openFiles.find((f) => f.id === id);
        const content = of
          ? of.content
          : node.content != null
            ? node.content
            : (await fsReadNodeText(node)) || "";
        const tmp = { ...node, name: newName, path: newPath, content };
        await fsWriteNodeFile(tmp, content);
        await fsDeletePath(oldPath, "file");
        // remap handle/meta
        const h = state.fs.handleMap.get(_fsKey(newPath)); // fsWriteNodeFile set it
        state.fs.handleMap.delete(_fsKey(oldPath));
      } else {
        await fsCopyFolderRecursive(node, parentPath, newName);
        await fsDeletePath(oldPath, "folder");
        // rebuild maps for safety
      }
    } catch (e) {
      console.error(e);
      toast("Rename failed on disk: " + (e.message || e), "error");
      return;
    }
  }
  // update tree paths/names
  const fix = (n, oldP, newP) => {
    const was = _fsKey(n.path);
    if (was === _fsKey(oldP)) n.path = newP;
    else if (was.startsWith(_fsKey(oldP) + "/"))
      n.path = newP + n.path.slice(oldP.length);
    n.name = _fsName(n.path);
    // update open file references
    const of = state.openFiles.find((f) => f.id === n.id);
    if (of) {
      of.name = n.name;
      of.path = n.path;
    }
    // remap handle/meta keys for children in memory map
    if (fsMode()) {
      const newK = _fsKey(n.path);
      const oldK = was;
      if (oldK !== newK) {
        if (state.fs.handleMap.has(oldK)) {
          state.fs.handleMap.set(newK, state.fs.handleMap.get(oldK));
          state.fs.handleMap.delete(oldK);
        }
        if (state.fs.dirHandleMap.has(oldK)) {
          state.fs.dirHandleMap.set(newK, state.fs.dirHandleMap.get(oldK));
          state.fs.dirHandleMap.delete(oldK);
        }
        if (state.fs.fileMeta.has(oldK)) {
          state.fs.fileMeta.set(newK, state.fs.fileMeta.get(oldK));
          state.fs.fileMeta.delete(oldK);
        }
      }
    }
    if (n.children) n.children.forEach((c) => fix(c, oldP, newP));
  };
  fix(node, oldPath, newPath);
  if (fsMode() && node.type === "folder") {
    await syncProjectFromDisk(false);
  }
  renderExplorer();
  renderTabs();
  renderStatusbar();
}

function markDirtyAndRender() {
  state.projectDirty = !fsMode();
  renderExplorer();
  renderStatusbar();
}
function closeFile(id) {
  const idx = state.openFiles.findIndex((f) => f.id === id);
  const closing = state.openFiles.find((f) => f.id === id);
  if (closing && closing.modified && !fsMode()) {
    // in-memory mode: keep content in node but warn via dirty flag; no blocking confirm for UX
  }
  state.openFiles = state.openFiles.filter((f) => f.id !== id);
  if (state.activeFileId === id) {
    const a = state.openFiles;
    state.activeFileId = a.length ? a[Math.min(idx, a.length - 1)].id : null;
  }
  renderTabs();
  renderEditor();
  renderStatusbar();
  renderBreadcrumb(
    state.openFiles.find((f) => f.id === state.activeFileId) || null,
  );
  setDocName(
    state.openFiles.find((f) => f.id === state.activeFileId)?.name || "Welcome",
  );
}
let _saveTimers = new Map();
function scheduleDiskSave(id) {
  if (!fsMode()) return;
  const prev = _saveTimers.get(id);
  if (prev) clearTimeout(prev);
  _saveTimers.set(
    id,
    setTimeout(() => {
      _saveTimers.delete(id);
      saveFileById(id, { silent: true });
    }, 450),
  );
}
function updateDocContent(id, content) {
  const f = state.openFiles.find((x) => x.id === id);
  if (!f) return;
  if (f.content === content) return;
  f.content = content;
  f.modified = true;
  state.projectDirty = true;
  renderTabs();
  renderStatusbar();
  // sync into project tree
  const node = findNode(state.fileList, id);
  if (node) {
    node.content = content;
    node._lazy = false;
  }
  // live-refresh HTML preview if visible
  if (state.viewMode === "htmlprev") schedulePreviewRefresh();
  // real-folder mode: autosave to disk
  scheduleDiskSave(id);
}
function currentOpen() {
  return state.openFiles.find((f) => f.id === state.activeFileId) || null;
}
function setDocName(n) {
  $("#docname").textContent = n || "Welcome";
}

/* ---------- welcome ---------- */
function getRecentProjects() {
  return LS.get("recentProjects", []) || [];
}
function pushRecentProject(name) {
  if (!name) return;
  const list = getRecentProjects().filter((x) => x && x.name !== name);
  list.unshift({ name, ts: Date.now() });
  LS.set("recentProjects", list.slice(0, 8));
  renderRecentProjects();
}
function renderRecentProjects() {
  const host = $("#recent-projects");
  if (!host) return;
  const items = getRecentProjects();
  if (!items.length) {
    host.innerHTML = "";
    return;
  }
  host.innerHTML =
    '<div style="margin-top:18px;text-align:left;max-width:520px"><div style="font-size:11px;color:var(--muted);text-transform:uppercase;letter-spacing:.6px;margin-bottom:8px">Recent</div>' +
    items
      .map(
        (it) =>
          '<div style="padding:8px 10px;border:1px solid var(--border);background:var(--card);border-radius:8px;margin-bottom:6px;font-size:12px;color:var(--fg);display:flex;justify-content:space-between;gap:10px"><span>' +
          esc(it.name) +
          '</span><span style="color:var(--muted)">' +
          (it.ts ? new Date(it.ts).toLocaleDateString() : "") +
          "</span></div>",
      )
      .join("") +
    '<div style="font-size:11px;color:var(--muted);margin-top:6px">Real folders must be reopened with “Open Project Folder” (browser permission).</div></div>';
}
function renderWelcome() {
  const w = $("#welcome");
  if (!w) return;
  w.innerHTML =
    '<div class="welcome-hero"><div class="welcome-logo">&lt;/&gt;</div><div class="welcome-badge">v4.0</div></div>' +
    '<h1>Ban Code</h1><div class="sub">A clean, extension-powered code editor. Open a real folder, edit real files, and extend everything.</div>' +
    '<div class="actions">' +
    '<button class="btn primary" onclick="ui.openProjectFolder()">Open Project Folder</button>' +
    '<button class="btn" onclick="ui.importFilesInto()">Add Files</button>' +
    '<button class="btn" onclick="ui.installExtension()">Install Extension</button>' +
    "</div>" +
    '<div class="grid">' +
    '<div class="kbd"><span class="k">Ctrl+S</span><div class="muted">Save file</div></div>' +
    '<div class="kbd"><span class="k">Ctrl+Shift+P</span><div class="muted">Command Palette</div></div>' +
    '<div class="kbd"><span class="k">Ctrl+`</span><div class="muted">Toggle Terminal</div></div>' +
    '<div class="kbd"><span class="k">Ctrl+P</span><div class="muted">Quick Open</div></div>' +
    '<div class="kbd"><span class="k">Ctrl+Shift+F</span><div class="muted">Search everywhere</div></div>' +
    '<div class="kbd"><span class="k">Ctrl+Alt+Z</span><div class="muted">Zen Mode</div></div>' +
    "</div>" +
    '<div class="foot">Extensions can restyle the whole UI &mdash; colors, corners, fonts, panels, menus, and JavaScript via the <b>ban</b> API.<br>Installed extensions: <b id="wfec">0</b></div>' +
    '<div id="recent-projects" class="recent-projects"></div>';
  const wf = $("#wfec");
  if (wf) wf.textContent = state.extensions.length;
  renderRecentProjects();
}

/* ---------- tabs ---------- */
