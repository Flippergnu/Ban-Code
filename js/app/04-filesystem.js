/* === js/app/04-filesystem.js — File System Access API: open real folders, disk sync, permissions === */

function fsSupported() {
  return !!window.showDirectoryPicker;
}
function _fsKey(path) {
  return String(path || "").replace(/\\/g, "/");
}
function _fsParentPath(p) {
  const i = _fsKey(p).lastIndexOf("/");
  return i < 0 ? "" : _fsKey(p).slice(0, i);
}
function _fsName(p) {
  const k = _fsKey(p);
  const i = k.lastIndexOf("/");
  return i < 0 ? k : k.slice(i + 1);
}
function _fsJoin(a, b) {
  a = _fsKey(a);
  b = _fsKey(b);
  return a ? a + "/" + b : b;
}
function _fsRelPath(abs) {
  abs = _fsKey(abs);
  const root = _fsKey(state.fs.rootName);
  if (abs === root) return "";
  if (abs.startsWith(root + "/")) return abs.slice(root.length + 1);
  return abs;
}
function _fsNodePathFromRel(rel) {
  rel = _fsKey(rel).replace(/^\/+/, "");
  return rel ? state.fs.rootName + "/" + rel : state.fs.rootName;
}

async function _fsVerifyPermission(handle, write) {
  if (!handle) return false;
  const opts = write ? { mode: "readwrite" } : {};
  try {
    if ((await handle.queryPermission(opts)) === "granted") return true;
    if ((await handle.requestPermission(opts)) === "granted") return true;
  } catch (e) {}
  return false;
}

async function fsOpenProjectFolder() {
  if (!fsSupported()) {
    toast(
      "Your browser does not support the File System Access API. Use Chrome/Edge desktop.",
      "error",
      4500,
    );
    return;
  }
  try {
    const handle = await window.showDirectoryPicker({ mode: "readwrite" });
    if (!handle) return;
    const ok = await _fsVerifyPermission(handle, true);
    // reset current workspace
    state.openFiles = [];
    state.activeFileId = null;
    state.fileList = [];
    stopFsWatcher();
    state.fs.mode = "disk";
    state.fs.rootHandle = handle;
    state.fs.rootName = handle.name;
    state.fs.handleMap.clear();
    state.fs.dirHandleMap.clear();
    state.fs.fileMeta.clear();
    await fsBuildTreeFromHandle(handle, handle.name);
    state.projectJson = { name: handle.name, version: "disk", folder: true };
    state.projectDirty = false;
    renderTabs();
    renderEditor();
    renderExplorer();
    renderStatusbar();
    setDocName("Welcome");
    startFsWatcher();
    toast("Opened folder: " + handle.name, "success");
  } catch (e) {
    if (e && e.name === "AbortError") return;
    console.error(e);
    toast(
      "Could not open folder: " + (e && e.message ? e.message : e),
      "error",
      4500,
    );
  }
}

async function fsBuildTreeFromHandle(dirHandle, rootName) {
  const root = {
    id: uid(),
    name: rootName,
    type: "folder",
    isOpen: true,
    children: [],
    path: rootName,
  };
  state.fs.dirHandleMap.set(_fsKey(rootName), dirHandle);
  async function walk(handle, node, basePath) {
    const entries = [];
    for await (const [name, h] of handle.entries()) entries.push([name, h]);
    entries.sort((a, b) => {
      const ad = a[1].kind === "directory" ? 0 : 1;
      const bd = b[1].kind === "directory" ? 0 : 1;
      return ad - bd || a[0].localeCompare(b[0]);
    });
    for (const [name, h] of entries) {
      if (name === ".git" || name === "node_modules" || name === ".DS_Store")
        continue;
      const p = _fsJoin(basePath, name);
      if (h.kind === "directory") {
        const dn = {
          id: uid(),
          name,
          type: "folder",
          isOpen: false,
          children: [],
          path: p,
        };
        node.children.push(dn);
        state.fs.dirHandleMap.set(_fsKey(p), h);
        await walk(h, dn, p);
      } else {
        const fn = {
          id: uid(),
          name,
          type: "file",
          language: langFromName(name),
          content: "",
          path: p,
        };
        // lazy read content on open; but keep metadata
        try {
          const file = await h.getFile();
          fn._lastModified = file.lastModified;
          fn._size = file.size;
          state.fs.fileMeta.set(_fsKey(p), {
            lastModified: file.lastModified,
            size: file.size,
          });
        } catch (e) {}
        state.fs.handleMap.set(_fsKey(p), h);
        // for small text files preload? no, lazy. but we need to be able to search/save; load small files
        try {
          const file = await h.getFile();
          const kind = mediaKindOf(name);
          if (kind && extOf(name) !== "svg") {
            fn._lazy = true;
            fn.mime = MIME_BY_EXT[extOf(name)] || file.type || "";
            fn.binary = true;
          } else if (file.size <= 1024 * 1024) {
            fn.content = await file.text();
            fn._lazy = false;
          } else {
            fn._lazy = true;
          }
        } catch (e) {
          fn._lazy = true;
        }
        node.children.push(fn);
      }
    }
  }
  await walk(dirHandle, root, rootName);
  state.fileList = [root];
}

async function fsEnsureDir(path) {
  // path is folder path relative to rootName or absolute node path
  const rel = _fsRelPath(path);
  if (!rel) return state.fs.rootHandle;
  const parts = rel.split("/").filter(Boolean);
  let dir = state.fs.rootHandle;
  let cur = state.fs.rootName;
  for (const part of parts) {
    cur = _fsJoin(cur, part);
    if (state.fs.dirHandleMap.has(_fsKey(cur))) {
      dir = state.fs.dirHandleMap.get(_fsKey(cur));
      continue;
    }
    dir = await dir.getDirectoryHandle(part, { create: true });
    state.fs.dirHandleMap.set(_fsKey(cur), dir);
  }
  return dir;
}

async function fsWriteNodeFile(node, content) {
  if (!fsMode() || !node || node.type !== "file") return false;
  const rel = _fsRelPath(node.path);
  const parts = rel.split("/").filter(Boolean);
  const name = parts.pop();
  const dir = await fsEnsureDir(
    parts.length
      ? _fsJoin(state.fs.rootName, parts.join("/"))
      : state.fs.rootName,
  );
  const fh = await dir.getFileHandle(name, { create: true });
  state.fs.handleMap.set(_fsKey(node.path), fh);
  const writable = await fh.createWritable();
  state.fs.writing.add(_fsKey(node.path));
  try {
    let data = content ?? "";
    if (node.binary && typeof data === "string" && data.startsWith("data:")) {
      data = await (await fetch(data)).blob();
    }
    await writable.write(data);
    await writable.close();
    try {
      const file = await fh.getFile();
      state.fs.fileMeta.set(_fsKey(node.path), {
        lastModified: file.lastModified,
        size: file.size,
      });
      node._lastModified = file.lastModified;
      node._size = file.size;
    } catch (e) {}
  } finally {
    setTimeout(() => state.fs.writing.delete(_fsKey(node.path)), 500);
  }
  return true;
}

async function fsDeletePath(path, type) {
  if (!fsMode()) return false;
  const rel = _fsRelPath(path);
  const parts = rel.split("/").filter(Boolean);
  if (!parts.length) return false;
  const name = parts.pop();
  const parentPath = parts.length
    ? _fsJoin(state.fs.rootName, parts.join("/"))
    : state.fs.rootName;
  const dir =
    state.fs.dirHandleMap.get(_fsKey(parentPath)) ||
    (await fsEnsureDir(parentPath));
  await dir.removeEntry(name, { recursive: type === "folder" });
  // cleanup maps
  const prefix = _fsKey(path);
  for (const k of Array.from(state.fs.handleMap.keys()))
    if (k === prefix || k.startsWith(prefix + "/"))
      state.fs.handleMap.delete(k);
  for (const k of Array.from(state.fs.dirHandleMap.keys()))
    if (k === prefix || k.startsWith(prefix + "/"))
      state.fs.dirHandleMap.delete(k);
  for (const k of Array.from(state.fs.fileMeta.keys()))
    if (k === prefix || k.startsWith(prefix + "/")) state.fs.fileMeta.delete(k);
  return true;
}

async function fsRenameNode(node, newName) {
  if (!fsMode() || !node) return false;
  const oldPath = node.path;
  const parentPath = _fsParentPath(oldPath) || state.fs.rootName;
  const newPath = _fsJoin(parentPath, newName);
  if (_fsKey(oldPath) === _fsKey(newPath)) return true;
  if (findNodeByPath(state.fileList, newPath)) {
    toast("A file/folder with that name already exists", "error");
    return false;
  }
  if (node.type === "file") {
    const content =
      node.content != null ? node.content : (await fsReadNodeText(node)) || "";
    const newNode = {
      ...node,
      name: newName,
      path: newPath,
      binary: !!node.binary,
    };
    await fsWriteNodeFile(newNode, content);
    await fsDeletePath(oldPath, "file");
    // move open tab state
    state.openFiles.forEach((f) => {
      if (f.id === node.id) {
        f.path = newPath;
        f.name = newName;
      }
    });
    node.path = newPath;
    node.name = newName;
  } else {
    await fsCopyFolderRecursive(node, parentPath, newName);
    await fsDeletePath(oldPath, "folder");
    // update paths in-memory for this folder subtree
    const fix = (n, oldP, newP) => {
      if (n.path === oldP) n.path = newP;
      else if (n.path && n.path.startsWith(oldP + "/"))
        n.path = newP + n.path.slice(oldP.length);
      n.name = _fsName(n.path);
      if (n.type === "folder" && n.children)
        n.children.forEach((c) => fix(c, oldP, newP));
    };
    fix(node, oldPath, newPath);
    // update open tabs for moved children
    const map = new Map();
    (function walk(n) {
      if (n.type === "file") map.set(n.id, n);
      (n.children || []).forEach(walk);
    })(node);
    state.openFiles.forEach((f) => {
      const n = map.get(f.id);
      if (n) {
        f.path = n.path;
        f.name = n.name;
      }
    });
  }
  await syncProjectFromDisk(true);
  return true;
}

async function fsCopyFolderRecursive(node, destParentPath, newName) {
  const destDir = await fsEnsureDir(destParentPath);
  const newDir = await destDir.getDirectoryHandle(newName, { create: true });
  const newBase = _fsJoin(destParentPath, newName);
  state.fs.dirHandleMap.set(_fsKey(newBase), newDir);
  for (const child of node.children || []) {
    if (child.type === "folder") {
      await fsCopyFolderRecursive(child, newBase, child.name);
    } else {
      const content =
        child.content != null
          ? child.content
          : (await fsReadNodeText(child)) || "";
      const fh = await newDir.getFileHandle(child.name, { create: true });
      state.fs.handleMap.set(_fsKey(_fsJoin(newBase, child.name)), fh);
      const w = await fh.createWritable();
      await w.write(content);
      await w.close();
    }
  }
}

async function fsReadNodeText(node) {
  if (!fsMode() || !node || node.type !== "file") return null;
  const fh = state.fs.handleMap.get(_fsKey(node.path));
  if (!fh) return null;
  try {
    const file = await fh.getFile();
    return await file.text();
  } catch (e) {
    return null;
  }
}

function markDirtyAndRender() {
  state.projectDirty = true;
  renderExplorer();
  renderStatusbar();
}

function startFsWatcher() {
  stopFsWatcher();
  if (!fsMode()) return;
  state.fs.poller = setInterval(() => {
    syncProjectFromDisk(false).catch(() => {});
  }, 2000);
}
function stopFsWatcher() {
  if (state.fs.poller) {
    clearInterval(state.fs.poller);
    state.fs.poller = null;
  }
}

async function _scanDisk() {
  const out = new Map(); // path -> {kind, handle, file}
  async function walk(dirHandle, basePath) {
    for await (const [name, h] of dirHandle.entries()) {
      if (name === ".git" || name === "node_modules" || name === ".DS_Store")
        continue;
      const p = _fsJoin(basePath, name);
      if (h.kind === "directory") {
        out.set(_fsKey(p), { kind: "dir", handle: h });
        await walk(h, p);
      } else {
        let file = null;
        try {
          file = await h.getFile();
        } catch (e) {}
        out.set(_fsKey(p), {
          kind: "file",
          handle: h,
          lastModified: file ? file.lastModified : 0,
          size: file ? file.size : 0,
          file,
        });
      }
    }
  }
  await walk(state.fs.rootHandle, state.fs.rootName);
  return out;
}

async function syncProjectFromDisk(manual) {
  if (!fsMode() || state.fs.syncing) return;
  state.fs.syncing = true;
  try {
    const disk = await _scanDisk();
    const root = state.fileList[0];
    if (!root) {
      state.fs.syncing = false;
      return;
    }
    // rebuild dir/file handle maps
    state.fs.handleMap.clear();
    state.fs.dirHandleMap.clear();
    state.fs.dirHandleMap.set(_fsKey(state.fs.rootName), state.fs.rootHandle);
    for (const [k, v] of disk.entries()) {
      if (v.kind === "dir") state.fs.dirHandleMap.set(k, v.handle);
      else state.fs.handleMap.set(k, v.handle);
    }

    const existing = new Map();
    walkNodes([root], (n) => existing.set(_fsKey(n.path), n));

    let changed = false;
    // remove deleted nodes
    function prune(list) {
      const out = [];
      for (const n of list) {
        const k = _fsKey(n.path);
        if (n === root) {
          if (n.children) n.children = prune(n.children);
          out.push(n);
          continue;
        }
        if (!disk.has(k)) {
          // close if open
          if (n.type === "file") closeFile(n.id);
          changed = true;
          continue;
        }
        const dv = disk.get(k);
        if (n.type === "folder" && dv.kind !== "dir") {
          changed = true;
          continue;
        }
        if (n.type === "file" && dv.kind !== "file") {
          changed = true;
          continue;
        }
        if (n.children) n.children = prune(n.children);
        out.push(n);
      }
      return out;
    }
    state.fileList = prune(state.fileList);
    const root2 = state.fileList[0];
    const existing2 = new Map();
    walkNodes([root2], (n) => existing2.set(_fsKey(n.path), n));

    // add new nodes
    for (const [k, v] of disk.entries()) {
      if (existing2.has(k)) continue;
      const parentPath = _fsParentPath(k);
      const parent = existing2.get(_fsKey(parentPath));
      if (!parent || parent.type !== "folder") continue;
      if (v.kind === "dir") {
        const dn = {
          id: uid(),
          name: _fsName(k),
          type: "folder",
          isOpen: false,
          children: [],
          path: k,
        };
        parent.children.push(dn);
        existing2.set(k, dn);
        changed = true;
      } else {
        const name = _fsName(k);
        const kind = mediaKindOf(name);
        const fn = {
          id: uid(),
          name,
          type: "file",
          language: langFromName(name),
          content: "",
          path: k,
          _lazy: true,
          _contentLoaded: false,
        };
        if (kind && extOf(name) !== "svg") {
          fn.binary = true;
          fn.mime = MIME_BY_EXT[extOf(name)] || "";
        }
        parent.children.push(fn);
        existing2.set(k, fn);
        changed = true;
      }
    }

    // update changed files (only if not modified locally and not currently being written)
    for (const [k, v] of disk.entries()) {
      if (v.kind !== "file") continue;
      const n = existing2.get(k);
      if (!n || n.type !== "file") continue;
      const meta = state.fs.fileMeta.get(k);
      const last = meta ? meta.lastModified : 0;
      const changedOnDisk =
        (v.lastModified && v.lastModified !== last) ||
        (v.size != null && meta && v.size !== meta.size);
      const of = state.openFiles.find((f) => f.id === n.id);
      if (changedOnDisk && !state.fs.writing.has(k)) {
        state.fs.fileMeta.set(k, {
          lastModified: v.lastModified,
          size: v.size,
        });
        n._lastModified = v.lastModified;
        n._size = v.size;
        if (of && of.modified) {
          // local edits win; don't overwrite
        } else {
          // reload content if it was loaded or is open
          const wasLoaded =
            n._contentLoaded || !!of || (!n._lazy && n.content !== "");
          if (wasLoaded) {
            try {
              const kind = mediaKindOf(n.name);
              if (kind && extOf(n.name) !== "svg") {
                const dataUrl = await new Promise((res, rej) => {
                  const r = new FileReader();
                  r.onload = () => res(r.result);
                  r.onerror = rej;
                  r.readAsDataURL(v.file);
                });
                n.content = String(dataUrl);
                n.binary = true;
                n.mime = MIME_BY_EXT[extOf(n.name)] || v.file.type || "";
              } else {
                n.content = await v.file.text();
                n.binary = false;
              }
              n._lazy = false;
              n._contentLoaded = true;
              if (of) {
                of.content = n.content;
                of.binary = !!n.binary;
                of.mime = n.mime || "";
                of.modified = false;
              }
              if (state.activeFileId === n.id) {
                // refresh editor/model
                if (window.monaco) {
                  try {
                    const uri = monaco.Uri.parse(
                      "inmemory://" + encodeURIComponent(n.path || n.name),
                    );
                    const m = monaco.editor.getModel(uri);
                    if (m) m.dispose();
                  } catch (e) {}
                }
                state.viewMode = "";
                state.viewFileId = "";
                renderEditor();
              }
              changed = true;
            } catch (e) {}
          } else {
            // not loaded; just mark as lazy so next open reads new file
            n._lazy = true;
            n._contentLoaded = false;
          }
        }
      } else if (!meta) {
        state.fs.fileMeta.set(k, {
          lastModified: v.lastModified,
          size: v.size,
        });
      }
    }

    // sort folders/files
    function sortTree(list) {
      list.sort((a, b) => {
        if (a.type !== b.type) return a.type === "folder" ? -1 : 1;
        return a.name.localeCompare(b.name);
      });
      list.forEach((n) => {
        if (n.children) sortTree(n.children);
      });
    }
    sortTree(root2.children || []);
    state.fs.lastSync = Date.now();
    if (changed || manual) {
      renderExplorer();
      renderStatusbar();
      renderTabs();
      if (manual) toast("Folder synced", "success", 1200);
    }
  } catch (e) {
    console.warn("sync failed", e);
    if (manual) toast("Sync failed: " + (e.message || e), "error");
  } finally {
    state.fs.syncing = false;
  }
}

/* ---------- terminal bridge (for real shell / ssh) ---------- */
