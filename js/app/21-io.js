/* === js/app/21-io.js — Import/export: ZIP packaging (native + chunked), folder/file import with progress === */

function download(name, content) {
  const b = new Blob([content], { type: "text/plain" });
  const url = URL.createObjectURL(b);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
function getFileNodes() {
  return state.fileList;
}

/* ---------- native ZIP creator (no library) ---------- */
async function nativeZip(files) {
  /* files: [{name:string, content:string}] */
  const encoder = new TextEncoder();
  const entries = [];
  let offset = 0;
  for (const f of files) {
    const data = encoder.encode(f.content || "");
    let compressed = data;
    let method = 0; // 0=stored
    if (typeof CompressionStream !== "undefined") {
      try {
        const cs = new CompressionStream("deflate-raw");
        const w = cs.writable.getWriter();
        w.write(data);
        w.close();
        compressed = new Uint8Array(
          await new Response(cs.readable).arrayBuffer(),
        );
        method = 8; // 8=deflated
      } catch (e) {}
    }
    const nameBytes = encoder.encode(f.name);
    entries.push({
      nameBytes,
      data,
      compressed,
      method,
      crc: crc32(data),
      offset,
    });
    offset += 30 + nameBytes.length + compressed.length;
  }
  const cdOffset = offset;
  let cdSize = 0;
  for (const e of entries) {
    cdSize += 46 + e.nameBytes.length;
  }
  const buf = new ArrayBuffer(cdOffset + cdSize + 22);
  const v = new DataView(buf);
  const u8 = new Uint8Array(buf);
  let pos = 0;
  for (const e of entries) {
    // local file header
    v.setUint32(pos, 0x04034b50, true);
    pos += 4;
    v.setUint16(pos, 20, true);
    pos += 2; // version needed
    v.setUint16(pos, 0, true);
    pos += 2; // flags
    v.setUint16(pos, e.method, true);
    pos += 2; // compression
    v.setUint16(pos, 0, true);
    pos += 2; // mod time
    v.setUint16(pos, 0, true);
    pos += 2; // mod date
    v.setUint32(pos, e.crc, true);
    pos += 4;
    v.setUint32(pos, e.compressed.length, true);
    pos += 4; // compressed size
    v.setUint32(pos, e.data.length, true);
    pos += 4; // uncompressed size
    v.setUint16(pos, e.nameBytes.length, true);
    pos += 2;
    v.setUint16(pos, 0, true);
    pos += 2; // extra field len
    u8.set(e.nameBytes, pos);
    pos += e.nameBytes.length;
    u8.set(e.compressed, pos);
    pos += e.compressed.length;
  }
  // central directory
  for (const e of entries) {
    v.setUint32(pos, 0x02014b50, true);
    pos += 4;
    v.setUint16(pos, 20, true);
    pos += 2; // version made by
    v.setUint16(pos, 20, true);
    pos += 2; // version needed
    v.setUint16(pos, 0, true);
    pos += 2; // flags
    v.setUint16(pos, e.method, true);
    pos += 2;
    v.setUint16(pos, 0, true);
    pos += 2; // mod time
    v.setUint16(pos, 0, true);
    pos += 2; // mod date
    v.setUint32(pos, e.crc, true);
    pos += 4;
    v.setUint32(pos, e.compressed.length, true);
    pos += 4;
    v.setUint32(pos, e.data.length, true);
    pos += 4;
    v.setUint16(pos, e.nameBytes.length, true);
    pos += 2;
    v.setUint16(pos, 0, true);
    pos += 2; // extra
    v.setUint16(pos, 0, true);
    pos += 2; // comment
    v.setUint16(pos, 0, true);
    pos += 2; // disk#
    v.setUint16(pos, 0, true);
    pos += 2; // internal attr
    v.setUint32(pos, 0, true);
    pos += 4; // external attr
    v.setUint32(pos, e.offset, true);
    pos += 4;
    u8.set(e.nameBytes, pos);
    pos += e.nameBytes.length;
  }
  // end of central directory
  v.setUint32(pos, 0x06054b50, true);
  pos += 4;
  v.setUint16(pos, 0, true);
  pos += 2;
  v.setUint16(pos, 0, true);
  pos += 2;
  v.setUint16(pos, entries.length, true);
  pos += 2;
  v.setUint16(pos, entries.length, true);
  pos += 2;
  v.setUint32(pos, cdSize, true);
  pos += 4;
  v.setUint32(pos, cdOffset, true);
  pos += 4;
  v.setUint16(pos, 0, true);
  pos += 2;
  return new Blob([buf], { type: "application/zip" });
}
function crc32(data) {
  let c = 0xffffffff;
  const t = new Uint8Array(data);
  for (let i = 0; i < t.length; i++) {
    c ^= t[i];
    for (let j = 0; j < 8; j++) {
      c = (c >>> 1) ^ (c & 1 ? 0xedb88320 : 0);
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function collectFiles(nodes, base) {
  const out = [];
  (nodes || []).forEach((n) => {
    const p = base ? base + "/" + n.name : n.name;
    if (n.type === "folder") {
      if (n.children) out.push(...collectFiles(n.children, p));
    } else {
      out.push({ name: p, content: n.content || "" });
    }
  });
  return out;
}

async function exportZip() {
  if (!state.fileList.length) return toast("Nothing to export", "info");
  const rootName = (state.fileList[0] && state.fileList[0].name) || "project";
  let totalCount = 0;
  (function cnt(ns) {
    ns.forEach(function (n) {
      if (n.type === "folder" && n.children) cnt(n.children);
      else totalCount++;
    });
  })(state.fileList);
  const prog = showExportProgress('Exporting "' + rootName + '"', totalCount);
  const t0 = performance.now();
  try {
    prog.logTask("Collecting file list...", "active");
    const files = await collectFilesAsync(
      state.fileList,
      null,
      function (count) {
        prog.update(
          Math.round((count / totalCount) * 10),
          "Collecting files: " +
            count.toLocaleString() +
            " / " +
            totalCount.toLocaleString(),
        );
      },
    );
    if (prog.isCancelled()) {
      prog.done();
      toast("Export cancelled", "info");
      return;
    }
    prog.logTask(
      "Collected " +
        files.length.toLocaleString() +
        " files (" +
        Math.round(performance.now() - t0) +
        "ms)",
      "done",
    );
    prog.update(
      10,
      "Compressing " + files.length.toLocaleString() + " files...",
    );
    const blob = await nativeZipChunked(files, prog);
    if (prog.isCancelled()) {
      prog.done();
      toast("Export cancelled", "info");
      return;
    }
    prog.update(100, "Done!");
    const elapsed = ((performance.now() - t0) / 1000).toFixed(1);
    const sizeMB = (blob.size / (1024 * 1024)).toFixed(2);
    prog.showSummary([
      { label: "Files", value: files.length.toLocaleString() },
      { label: "ZIP Size", value: sizeMB + " MB" },
      { label: "Time", value: elapsed + "s" },
    ]);
    prog.logTask("Download starting...", "done");
    await new Promise(function (r) {
      setTimeout(r, 600);
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = rootName + ".zip";
    a.style.display = "none";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(function () {
      URL.revokeObjectURL(url);
    }, 5000);
    prog.done();
    toast(
      "Exported ZIP (" +
        files.length.toLocaleString() +
        " files, " +
        sizeMB +
        " MB, " +
        elapsed +
        "s)",
      "success",
      4000,
    );
  } catch (e) {
    if (e.message === "Cancelled") {
      prog.done();
      toast("Export cancelled", "info");
      return;
    }
    prog.logTask("Error: " + e.message, "error");
    prog.done();
    toast("ZIP export failed: " + e.message, "error");
  }
}

function flattenProject(nodes, path) {
  const out = [];
  (nodes || []).forEach((n) => {
    const p = path ? path + "/" + n.name : n.name;
    if (n.type === "folder") {
      out.push({
        type: "folder",
        name: n.name,
        children: flattenProject(n.children, p),
      });
    } else {
      const o = {
        type: "file",
        name: n.name,
        content: n.content || "",
        path: p,
      };
      if (n.binary) o.binary = true;
      if (n.mime) o.mime = n.mime;
      out.push(o);
    }
  });
  return out;
}

/* ---------- file input handlers ---------- */

const _IMPORT_CHUNK = 100; // process 100 files per yield
const _LAZY_THRESHOLD = 3000; // above this file count, skip content reading (structure-only import)
const _MAX_PROJECT_FILES = 500000; // absolute hard limit for project file count

/* Show a progress modal, returns {update(pct,stats),done(),isCancelled()} */
let _importCancelFlag = false;
function showImportProgress(title) {
  _importCancelFlag = false;
  openModal(
    '<div class="import-progress"><h3>' +
      esc(title) +
      "</h3>" +
      '<div class="bar-wrap"><div class="bar-fill" id="import-bar" style="width:0%"></div></div>' +
      '<div class="stats" id="import-stats">Preparing...</div>' +
      '<div class="btn-row"><button class="btn sm danger" onclick="_importCancelFlag=true">Cancel</button></div>' +
      "</div>",
  );
  return {
    update(pct, stats) {
      const b = $("#import-bar");
      const s = $("#import-stats");
      if (b) b.style.width = Math.round(pct) + "%";
      if (s) s.textContent = stats;
    },
    done() {
      closeModal();
    },
    isCancelled() {
      return _importCancelFlag;
    },
  };
}

/* Yield to the event loop so the UI can repaint */
function yieldToUI() {
  return new Promise((r) => setTimeout(r, 0));
}

/* Read file entries with Map-based O(1) folder lookup and structure-only mode for large projects.
   Every file is imported — nothing is skipped. Returns {tree, failed, total, lazy} */
async function readFolderEntries(files, progress, rootName) {
  const total = files.length;
  if (total > _MAX_PROJECT_FILES) {
    progress.update(
      100,
      "Too many files (" +
        total.toLocaleString() +
        "). Limit is " +
        _MAX_PROJECT_FILES / 1000 +
        "K.",
    );
    return {
      tree: { type: "folder", name: rootName, children: [] },
      failed: total,
      total,
      lazy: true,
    };
  }
  const root = { type: "folder", name: rootName, children: [] };
  const lazyMode = total > _LAZY_THRESHOLD;
  if (lazyMode) state.lazyImport = true;
  const folderMap = new Map();
  folderMap.set("", root.children);
  let read = 0,
    failed = 0;
  for (let i = 0; i < total; i++) {
    if (progress.isCancelled()) break;
    const f = files[i];
    const parts = f.webkitRelativePath.split("/");
    parts.shift();
    let cur = root.children;
    const fp = [];
    for (let j = 0; j < parts.length - 1; j++) {
      fp.push(parts[j]);
      const key = fp.join("/");
      let arr = folderMap.get(key);
      if (!arr) {
        const d = { type: "folder", name: parts[j], children: [] };
        cur.push(d);
        folderMap.set(key, d.children);
        arr = d.children;
      }
      cur = arr;
    }
    if (lazyMode) {
      const fp = rootName + "/" + parts.join("/");
      cur.push({ type: "file", name: parts[parts.length - 1], content: "" });
      _pendingFileRefs.set(fp, f);
    } else {
      try {
        const rd = await readFileSmart(f);
        const item = {
          type: "file",
          name: parts[parts.length - 1],
          content: rd.content,
        };
        if (rd.binary) {
          item.binary = true;
          item.mime = rd.mime;
        }
        cur.push(item);
      } catch (e) {
        failed++;
        cur.push({ type: "file", name: parts[parts.length - 1], content: "" });
      }
    }
    read++;
    if (read % 200 === 0) {
      progress.update(
        (read / total) * 100,
        (lazyMode ? "Scanning" : "Reading") +
          " " +
          read.toLocaleString() +
          "/" +
          total.toLocaleString() +
          (failed ? " (" + failed + " failed)" : ""),
      );
      await yieldToUI();
    }
  }
  progress.update(
    100,
    "Done — " +
      read.toLocaleString() +
      " files" +
      (lazyMode ? " scanned" : " read") +
      (failed ? ", " + failed + " failed" : ""),
  );
  return { tree: root, failed, total, lazy: lazyMode };
}

/* Convert an imported folder scan into the node shape used by the in-memory tree. */
function treeToFlat(nodes, basePath) {
  const out = [];
  (nodes || []).forEach((node) => {
    const path = basePath ? basePath + "/" + node.name : node.name;
    if (node.type === "folder") {
      out.push({
        type: "folder",
        name: node.name,
        children: treeToFlat(node.children, path),
      });
    } else {
      const file = {
        type: "file",
        name: node.name,
        content: node.content || "",
        path,
      };
      if (node.binary) file.binary = true;
      if (node.mime) file.mime = node.mime;
      out.push(file);
    }
  });
  return out;
}

/* One-way migration from legacy Ban Code JSON projects.
   Modern workspaces are normal disk folders; JSON is accepted only here. */
let _pendingLegacyProject = null;

function _legacySafeName(value, fallback) {
  const name = String(value || fallback || "untitled")
    .replace(/[\\/]/g, "-")
    .replace(/[<>:"|?*\x00-\x1f]/g, "-")
    .replace(/^\.+$/, "")
    .trim();
  return name || fallback || "untitled";
}

function _legacyNormalizeProject(project) {
  if (!project || typeof project !== "object" || !Array.isArray(project.files))
    throw new Error("This is not a legacy Ban Code project (missing files array).");

  const root = {
    name: _legacySafeName(project.name, "Imported Project"),
    type: "folder",
    children: []
  };
  let count = 0;

  function add(entries, parent, parentParts = []) {
    for (const entry of entries || []) {
      if (!entry || typeof entry !== "object") continue;
      const name = _legacySafeName(entry.name, "untitled");
      if (entry.type === "folder" || Array.isArray(entry.children)) {
        const folder = { name, type: "folder", children: [] };
        parent.children.push(folder);
        add(entry.children || [], folder, parentParts.concat(name));
        continue;
      }

      // Flat legacy exports may store the relative path in `path`. Nested
      // tree exports already carry their directory hierarchy in `children`.
      const raw = String(parentParts.length ? name : (entry.path || name)).replace(/\\/g, "/");
      const parts = raw.split("/")
        .filter(part => part && part !== "." && part !== "..")
        .map(part => _legacySafeName(part, "untitled"));
      let target = parent;
      for (const part of parts.slice(0, -1)) {
        let folder = target.children.find(node => node.type === "folder" && node.name === part);
        if (!folder) {
          folder = { name: part, type: "folder", children: [] };
          target.children.push(folder);
        }
        target = folder;
      }
      target.children.push({
        name: parts[parts.length - 1] || name,
        type: "file",
        content: typeof entry.content === "string" ? entry.content : "",
        binary: !!entry.binary,
        mime: entry.mime || ""
      });
      count++;
    }
  }

  const entries = project.files.length === 1 &&
    project.files[0] && project.files[0].type === "folder" &&
    project.files[0].name === (project.name || "project")
      ? (project.files[0].children || [])
      : project.files;
  add(entries, root);
  if (!count) throw new Error("The legacy project contains no files.");
  return { root, count };
}

async function _legacyWriteEntries(directory, entries) {
  for (const entry of entries) {
    if (entry.type === "folder") {
      const child = await directory.getDirectoryHandle(entry.name, { create: true });
      await _legacyWriteEntries(child, entry.children || []);
    } else {
      const handle = await directory.getFileHandle(entry.name, { create: true });
      const writable = await handle.createWritable();
      let content = entry.content || "";
      if (entry.binary && typeof content === "string" && content.startsWith("data:"))
        content = await (await fetch(content)).blob();
      await writable.write(content);
      await writable.close();
    }
  }
}

function showLegacyProjectReady(project) {
  _pendingLegacyProject = project;
  openModal(
    '<div class="dialog-content"><h3>Convert legacy Ban Code project</h3>' +
    '<p>Convert <strong>' + esc(project.root.name) + '</strong> (' +
    project.count.toLocaleString() + ' files) into a normal folder-based project.</p>' +
    '<p class="muted">Choose a parent folder. Ban Code will create a project folder there. Your original JSON file will remain unchanged.</p>' +
    '<div class="btn-row"><button class="btn" onclick="closeModal();_pendingLegacyProject=null">Cancel</button>' +
    '<button class="btn primary" onclick="convertLegacyProjectToFolder()">Choose Folder & Convert</button></div></div>'
  );
}

async function convertLegacyProjectToFolder() {
  const pending = _pendingLegacyProject;
  if (!pending) return;
  if (!fsSupported()) {
    toast("Folder conversion requires Chrome or Edge on desktop.", "error", 4500);
    return;
  }

  let parentHandle = null;
  let createdFolderName = null;
  try {
    // Called directly from the confirmation button to preserve browser user activation.
    parentHandle = await window.showDirectoryPicker({ mode: "readwrite" });
    if (!parentHandle) return;
    if (!(await _fsVerifyPermission(parentHandle, true)))
      throw new Error("Write permission was not granted.");

    let folderName = pending.root.name;
    let suffix = 1;
    while (true) {
      try {
        await parentHandle.getDirectoryHandle(folderName);
        folderName = pending.root.name + "-imported" + (suffix > 1 ? "-" + suffix : "");
        suffix++;
      } catch (error) {
        if (error.name === "NotFoundError") break;
        throw error;
      }
    }

    const projectHandle = await parentHandle.getDirectoryHandle(folderName, { create: true });
    createdFolderName = folderName;
    await _legacyWriteEntries(projectHandle, pending.root.children);

    state.openFiles = [];
    state.activeFileId = null;
    stopFsWatcher();
    state.fs.mode = "disk";
    state.fs.rootHandle = projectHandle;
    state.fs.rootName = folderName;
    state.fs.handleMap.clear();
    state.fs.dirHandleMap.clear();
    state.fs.fileMeta.clear();
    await fsBuildTreeFromHandle(projectHandle, folderName);
    state.projectDirty = false;
    state.lazyImport = false;
    renderTabs();
    renderEditor();
    renderExplorer();
    renderStatusbar();
    setDocName("Welcome");
    startFsWatcher();
    _pendingLegacyProject = null;
    closeModal();
    toast('Converted "' + folderName + '" to a normal folder project (' +
      pending.count.toLocaleString() + " files).", "success", 5000);
  } catch (error) {
    if (parentHandle && createdFolderName) {
      try { await parentHandle.removeEntry(createdFolderName, { recursive: true }); } catch (_) {}
    }
    if (error && error.name === "AbortError") return;
    toast("Legacy conversion failed: " + (error.message || error), "error", 5000);
  }
}

const _legacyProjectInput = $("#legacy-project-input");
if (_legacyProjectInput) {
  _legacyProjectInput.addEventListener("change", async (event) => {
    const file = event.target.files && event.target.files[0];
    event.target.value = "";
    if (!file) return;
    try {
      const project = _legacyNormalizeProject(JSON.parse(await file.text()));
      showLegacyProjectReady(project);
    } catch (error) {
      toast("Could not import legacy project: " + error.message, "error", 5000);
    }
  });
}

/* Install an extension from the file picker */
const _extInput = $("#install-ext-input");
if (_extInput)
  _extInput.addEventListener("change", (e) => {
    const file = e.target.files && e.target.files[0];
    e.target.value = "";
    if (!file) return;
    installFromFile(file);
  });

/* Import files into the root of the current project (or a specific folder) */
const _ifi = $("#import-files-input");
if (_ifi)
  _ifi.addEventListener("change", async (e) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    e.target.value = "";
    const targetId = $("#import-files-input").getAttribute(
      "data-target-folder",
    );
    $("#import-files-input").removeAttribute("data-target-folder");
    if (!state.fileList.length) {
      toast("Open a folder first", "info");
      return;
    }
    const parentId = targetId || state.fileList[0].id;
    await importFilesIntoNode(files, parentId);
  });

/* Import a folder into the root of the current project (or a specific folder) */
const _ifii = $("#import-folder-into-input");
if (_ifii)
  _ifii.addEventListener("change", async (e) => {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    e.target.value = "";
    const targetId = $("#import-folder-into-input").getAttribute(
      "data-target-folder",
    );
    $("#import-folder-into-input").removeAttribute("data-target-folder");
    if (!state.fileList.length) {
      toast("Open a folder first", "info");
      return;
    }
    const rootName =
      files[0].webkitRelativePath.split("/")[0] || "imported-folder";
    const parentId = targetId || state.fileList[0].id;
    await importFolderIntoNode(files, rootName, parentId);
  });

/* Generic: import loose files into a folder node */
async function importFilesIntoNode(files, parentId) {
  const parent = findNode(state.fileList, parentId);
  if (!parent || parent.type !== "folder") {
    toast("Target folder not found", "error");
    return;
  }
  const basePath = parent.path || parent.name;
  const prog = showImportProgress(
    "Importing " +
      files.length +
      " file" +
      (files.length > 1 ? "s" : "") +
      "...",
  );
  let added = 0,
    failed = 0;
  for (let i = 0; i < files.length; i++) {
    if (prog.isCancelled()) break;
    const f = files[i];
    try {
      const rd = await readFileSmart(f);
      if (fsMode()) {
        await fsEnsureDir(basePath);
        const dir =
          state.fs.dirHandleMap.get(_fsKey(basePath)) || state.fs.rootHandle;
        const fh = await dir.getFileHandle(f.name, { create: true });
        const w = await fh.createWritable();
        if (
          rd.binary &&
          typeof rd.content === "string" &&
          rd.content.startsWith("data:")
        ) {
          const blob = await (await fetch(rd.content)).blob();
          await w.write(blob);
        } else {
          await w.write(rd.content || "");
        }
        await w.close();
        const path = _fsJoin(basePath, f.name);
        state.fs.handleMap.set(_fsKey(path), fh);
        try {
          const mf = await fh.getFile();
          state.fs.fileMeta.set(_fsKey(path), {
            lastModified: mf.lastModified,
            size: mf.size,
          });
        } catch (_) {}
      } else {
        const node = createFile(f.name, rd.content, null, parentId, true);
        if (node) {
          if (rd.binary) {
            node.binary = true;
            node.mime = rd.mime;
          }
        }
      }
      added++;
    } catch (e) {
      failed++;
      console.warn("import failed", f.name, e);
    }
    prog.update(
      ((i + 1) / files.length) * 100,
      "Processed " +
        (i + 1) +
        "/" +
        files.length +
        (failed ? " (" + failed + " failed)" : ""),
    );
    if (i % _IMPORT_CHUNK === 0) await yieldToUI();
  }
  if (fsMode()) await syncProjectFromDisk(false);
  else {
    state.projectDirty = true;
    renderExplorer();
  }
  renderStatusbar();
  prog.done();
  toast(
    "Imported " +
      added +
      " file" +
      (added !== 1 ? "s" : "") +
      (failed ? ", " + failed + " failed" : ""),
    failed ? "error" : "success",
  );
}

/* Generic: import a folder tree into a folder node */
async function importFolderIntoNode(files, folderName, parentId) {
  const lazy = _fileListTooLarge(files);
  if (lazy) state.lazyImport = true;
  const prog = showImportProgress('Importing folder "' + folderName + '"...');
  const result = await readFolderEntries(files, prog, folderName);
  if (result.cancelled) {
    prog.done();
    toast(
      "Folder import cancelled (" + result.processed + " files processed)",
      "info",
      3000,
    );
    renderExplorer();
    return;
  }
  if (!result.tree || !result.tree.children.length) {
    prog.done();
    toast('No readable files found in "' + folderName + '"', "error");
    return;
  }
  const parent = parentId
    ? findNode(state.fileList, parentId)
    : state.fileList[0];
  if (!parent) {
    prog.done();
    toast("No folder open", "error");
    return;
  }
  if (fsMode()) {
    const base = parent.path || parent.name;
    async function writeTree(children, dirPath) {
      await fsEnsureDir(dirPath);
      const dir =
        state.fs.dirHandleMap.get(_fsKey(dirPath)) || state.fs.rootHandle;
      for (const item of children) {
        if (item.type === "folder") {
          const p = _fsJoin(dirPath, item.name);
          try {
            await dir.getDirectoryHandle(item.name, { create: true });
          } catch (e) {}
          await writeTree(item.children || [], p);
        } else {
          try {
            const fh = await dir.getFileHandle(item.name, { create: true });
            const w = await fh.createWritable();
            if (
              item.binary &&
              typeof item.content === "string" &&
              item.content.startsWith("data:")
            ) {
              const blob = await (await fetch(item.content)).blob();
              await w.write(blob);
            } else {
              await w.write(item.content || "");
            }
            await w.close();
          } catch (e) {
            console.warn("import write failed", item.name, e);
          }
        }
      }
    }
    await writeTree(result.tree.children, _fsJoin(base, folderName));
    await syncProjectFromDisk(true);
    prog.done();
    toast(
      'Imported folder "' + folderName + '" (' + result.processed + " files)",
      "success",
    );
    return;
  }
  const newNodes = buildNodeTree(
    treeToFlat(result.tree.children, folderName),
    folderName,
    result.total > _LAZY_THRESHOLD ? false : true,
  );
  if (parent.type === "folder") {
    if (!parent.children) parent.children = [];
    parent.children.push(...newNodes);
  }
  state.projectDirty = true;
  renderExplorer();
  renderStatusbar();
  prog.done();
  const meta =
    result.processed +
    " files" +
    (result.failed ? ", " + result.failed + " failed" : "");
  toast(
    'Imported folder "' +
      folderName +
      '" (' +
      meta +
      ")" +
      (lazy ? " - large import: contents load on demand" : ""),
    "success",
    lazy ? 5000 : 3000,
  );
}
function showExportProgress(title, totalFiles) {
  _exportCancelFlag = false;
  _modalLocked = true;
  openModal(
    '<div class="export-progress"><h3>' +
      esc(title) +
      "</h3>" +
      '<div class="bar-wrap"><div class="bar-fill" id="export-bar" style="width:0%"></div></div>' +
      '<div class="stats" id="export-stats">Preparing ' +
      totalFiles.toLocaleString() +
      " files...</div>" +
      '<div class="task-log" id="export-log"></div>' +
      '<div class="task-summary" id="export-summary" style="display:none"></div>' +
      '<div style="margin-top:14px;display:flex;gap:8px;justify-content:center">' +
      '<button class="btn sm danger" onclick="_exportCancelFlag=true">Cancel</button>' +
      "</div></div>",
  );
  return {
    update: function (pct, stats) {
      var b = $("#export-bar");
      var s = $("#export-stats");
      if (b) b.style.width = Math.round(pct) + "%";
      if (s) s.textContent = stats;
    },
    logTask: function (msg, status) {
      var log = $("#export-log");
      if (!log) return;
      var entry = document.createElement("div");
      entry.className = "task-entry " + (status || "");
      entry.textContent = msg;
      log.appendChild(entry);
      log.scrollTop = log.scrollHeight;
    },
    showSummary: function (items) {
      var el = $("#export-summary");
      if (!el) return;
      el.style.display = "block";
      var h = "";
      items.forEach(function (item) {
        h +=
          '<div class="sum-row"><span class="sum-label">' +
          esc(item.label) +
          "</span><span>" +
          esc(item.value) +
          "</span></div>";
      });
      el.innerHTML = h;
    },
    done: function () {
      _modalLocked = false;
      closeModal();
    },
    isCancelled: function () {
      return _exportCancelFlag;
    },
  };
}
async function collectFilesAsync(nodes, base, onProgress) {
  var out = [];
  function dataUrlToBytes(s) {
    if (typeof s !== "string" || !s.startsWith("data:")) return null;
    var comma = s.indexOf(",");
    if (comma < 0) return null;
    var meta = s.slice(5, comma),
      body = s.slice(comma + 1);
    try {
      if (/;base64/i.test(meta)) {
        var bin = atob(body),
          bytes = new Uint8Array(bin.length);
        for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        return bytes;
      }
      return new TextEncoder().encode(decodeURIComponent(body));
    } catch (e) {
      return null;
    }
  }
  async function walk(ns, b) {
    for (var i = 0; i < ns.length; i++) {
      var n = ns[i],
        p = b ? b + "/" + n.name : n.name;
      if (n.type === "folder") {
        if (n.children && n.children.length) await walk(n.children, p);
        else out.push({ name: p + "/", content: "", directory: true });
      } else {
        out.push({
          name: p,
          content: n.content || "",
          bytes: n.binary ? dataUrlToBytes(n.content || "") : null,
          binary: !!n.binary,
        });
      }
      if (out.length % 2000 === 0) {
        onProgress(out.length);
        await yieldToUI();
      }
    }
  }
  await walk(nodes, base);
  return out;
}
async function nativeZipChunked(files, progress) {
  /*
   * Reliable ZIP writer.
   * Use ZIP STORE (method 0) instead of CompressionStream('deflate-raw'):
   * raw-deflate support is inconsistent between browsers and can create
   * archives that download successfully but fail when extracted.
   */
  var encoder = new TextEncoder(),
    CHUNK = 500,
    total = files.length,
    entries = [],
    offset = 0;
  progress.logTask("Starting ZIP archive creation...", "active");
  progress.logTask("Using ZIP STORE mode for maximum compatibility", "");

  function getBytes(f) {
    if (f.bytes instanceof Uint8Array) return f.bytes;
    if (f.bytes instanceof ArrayBuffer) return new Uint8Array(f.bytes);
    return encoder.encode(
      typeof f.content === "string" ? f.content : String(f.content || ""),
    );
  }
  function dosDateTime() {
    var d = new Date(),
      year = Math.max(1980, d.getFullYear());
    return {
      time:
        ((d.getHours() & 31) << 11) |
        ((d.getMinutes() & 63) << 5) |
        Math.floor(d.getSeconds() / 2),
      date:
        (((year - 1980) & 127) << 9) |
        (((d.getMonth() + 1) & 15) << 5) |
        (d.getDate() & 31),
    };
  }
  var dt = dosDateTime();
  var useZip64 = false; // set automatically when classic ZIP32 limits are exceeded

  function set64(v, pos, val) {
    // write a 64-bit unsigned little-endian value
    v.setUint32(pos, val >>> 0, true);
    v.setUint32(pos + 4, (val / 4294967296) >>> 0, true);
  }

  /* Pass 1: build entries and compute each entry's byte offset.
     No hard limits anymore: sizes/offsets/counts over ZIP32 bounds simply flag ZIP64. */
  for (var c = 0; c < total; c += CHUNK) {
    if (progress.isCancelled()) throw new Error("Cancelled");
    var end = Math.min(c + CHUNK, total);
    for (var i = c; i < end; i++) {
      var f = files[i],
        data = f.directory ? new Uint8Array(0) : getBytes(f);
      var name = String(f.name || "file").replace(/\\/g, "/");
      if (f.directory && !name.endsWith("/")) name += "/";
      var nameBytes = encoder.encode(name);
      if (nameBytes.length > 0xffff)
        throw new Error("File path is too long: " + name);
      // Local header needs the ZIP64 extra field only when the sizes overflow 32 bits.
      var localExtra = data.length > 0xffffffff ? 20 : 0;
      if (data.length > 0xffffffff) useZip64 = true;
      entries.push({
        nameBytes: nameBytes,
        data: data,
        compressed: data,
        method: 0,
        crc: crc32(data),
        offset: offset,
        directory: !!f.directory,
        time: dt.time,
        date: dt.date,
        localExtra: localExtra,
        bigSize: data.length > 0xffffffff,
      });
      offset += 30 + nameBytes.length + localExtra + data.length;
      if (offset > 0xffffffff) useZip64 = true;
    }
    progress.update(
      Math.round((end / Math.max(total, 1)) * 80),
      "Preparing ZIP " +
        end.toLocaleString() +
        " / " +
        total.toLocaleString() +
        " files...",
    );
    progress.logTask(
      "Prepared batch " +
        Math.ceil((c + 1) / CHUNK) +
        " (" +
        end.toLocaleString() +
        " / " +
        total.toLocaleString() +
        ")",
      c + CHUNK >= total ? "done" : "",
    );
    await yieldToUI();
  }

  if (entries.length > 0xffff) useZip64 = true; // classic EOCD counts are 16-bit

  progress.update(85, "Assembling ZIP archive...");
  progress.logTask("Writing local file headers...", "active");
  await yieldToUI();

  var cdOffset = offset,
    cdSize = 0;
  for (var ei = 0; ei < entries.length; ei++) {
    var ee = entries[ei];
    // Central directory needs the ZIP64 extra field if sizes or the header offset overflow.
    ee.cdExtra =
      ee.bigSize || ee.offset > 0xffffffff
        ? (ee.bigSize ? 16 : 0) + (ee.offset > 0xffffffff ? 8 : 0) + 4
        : 0;
    cdSize += 46 + ee.nameBytes.length + ee.cdExtra;
  }
  if (cdOffset > 0xffffffff || cdSize > 0xffffffff) useZip64 = true;

  var tail = useZip64 ? 56 + 20 + 22 : 22; // zip64 EOCD + locator + standard EOCD, or just standard EOCD
  var buf = new ArrayBuffer(cdOffset + cdSize + tail),
    v = new DataView(buf),
    u8 = new Uint8Array(buf),
    pos = 0;
  var flags = 0x0800; // UTF-8 filenames
  var ver = useZip64 ? 45 : 20; // 45 == version needed for ZIP64 features

  var HEADER_CHUNK = 1000;
  for (var c2 = 0; c2 < entries.length; c2 += HEADER_CHUNK) {
    var endH = Math.min(c2 + HEADER_CHUNK, entries.length);
    for (var i2 = c2; i2 < endH; i2++) {
      var e = entries[i2];
      v.setUint32(pos, 0x04034b50, true);
      pos += 4;
      v.setUint16(pos, ver, true);
      pos += 2;
      v.setUint16(pos, flags, true);
      pos += 2;
      v.setUint16(pos, e.method, true);
      pos += 2;
      v.setUint16(pos, e.time, true);
      pos += 2;
      v.setUint16(pos, e.date, true);
      pos += 2;
      v.setUint32(pos, e.crc >>> 0, true);
      pos += 4;
      if (e.bigSize) {
        v.setUint32(pos, 0xffffffff, true);
        pos += 4;
        v.setUint32(pos, 0xffffffff, true);
        pos += 4;
      } else {
        v.setUint32(pos, e.data.length >>> 0, true);
        pos += 4;
        v.setUint32(pos, e.data.length >>> 0, true);
        pos += 4;
      }
      v.setUint16(pos, e.nameBytes.length, true);
      pos += 2;
      v.setUint16(pos, e.localExtra, true);
      pos += 2;
      u8.set(e.nameBytes, pos);
      pos += e.nameBytes.length;
      if (e.bigSize) {
        // ZIP64 extended-information extra field: uncompressed then compressed size
        v.setUint16(pos, 0x0001, true);
        pos += 2;
        v.setUint16(pos, 16, true);
        pos += 2;
        set64(v, pos, e.data.length);
        pos += 8;
        set64(v, pos, e.data.length);
        pos += 8;
      }
      u8.set(e.compressed, pos);
      pos += e.compressed.length;
    }
    progress.update(
      85 + Math.round((endH / Math.max(entries.length, 1)) * 8),
      "Writing files " + (c2 + 1) + "-" + endH + " / " + entries.length + "...",
    );
    await yieldToUI();
  }

  progress.update(94, "Writing central directory...");
  progress.logTask("Building central directory...", "active");
  await yieldToUI();

  for (var i3 = 0; i3 < entries.length; i3++) {
    var e2 = entries[i3];
    v.setUint32(pos, 0x02014b50, true);
    pos += 4;
    v.setUint16(pos, ver, true);
    pos += 2;
    v.setUint16(pos, ver, true);
    pos += 2;
    v.setUint16(pos, flags, true);
    pos += 2;
    v.setUint16(pos, e2.method, true);
    pos += 2;
    v.setUint16(pos, e2.time, true);
    pos += 2;
    v.setUint16(pos, e2.date, true);
    pos += 2;
    v.setUint32(pos, e2.crc >>> 0, true);
    pos += 4;
    if (e2.bigSize) {
      v.setUint32(pos, 0xffffffff, true);
      pos += 4;
      v.setUint32(pos, 0xffffffff, true);
      pos += 4;
    } else {
      v.setUint32(pos, e2.data.length >>> 0, true);
      pos += 4;
      v.setUint32(pos, e2.data.length >>> 0, true);
      pos += 4;
    }
    v.setUint16(pos, e2.nameBytes.length, true);
    pos += 2;
    v.setUint16(pos, e2.cdExtra, true);
    pos += 2;
    v.setUint16(pos, 0, true);
    pos += 2;
    v.setUint16(pos, 0, true);
    pos += 2;
    v.setUint16(pos, e2.directory ? 0x10 : 0, true);
    pos += 2;
    v.setUint32(pos, e2.directory ? 0x10 : 0, true);
    pos += 4;
    if (e2.offset > 0xffffffff) {
      v.setUint32(pos, 0xffffffff, true);
      pos += 4;
    } else v.setUint32(pos, e2.offset >>> 0, true);
    pos += 4;
    u8.set(e2.nameBytes, pos);
    pos += e2.nameBytes.length;
    if (e2.cdExtra) {
      v.setUint16(pos, 0x0001, true);
      pos += 2;
      v.setUint16(pos, e2.cdExtra - 4, true);
      pos += 2;
      if (e2.bigSize) {
        set64(v, pos, e2.data.length);
        pos += 8;
        set64(v, pos, e2.data.length);
        pos += 8;
      }
      if (e2.offset > 0xffffffff) {
        set64(v, pos, e2.offset);
        pos += 8;
      }
    }
    if ((i3 + 1) % 1000 === 0) await yieldToUI();
  }

  progress.update(98, "Writing end of central directory...");
  await yieldToUI();

  if (useZip64) {
    /* ZIP64 end of central directory record */
    var z64pos = pos;
    v.setUint32(pos, 0x06064b50, true);
    pos += 4;
    set64(v, pos, 44);
    pos += 8; // size of record (bytes after sig + size field)
    v.setUint16(pos, ver, true);
    pos += 2; // version made by
    v.setUint16(pos, ver, true);
    pos += 2; // version needed
    v.setUint32(pos, 0, true);
    pos += 4; // number of this disk
    v.setUint32(pos, 0, true);
    pos += 4; // disk with central directory
    set64(v, pos, entries.length);
    pos += 8; // entries on this disk
    set64(v, pos, entries.length);
    pos += 8; // total entries
    set64(v, pos, cdSize);
    pos += 8; // size of central directory
    set64(v, pos, cdOffset);
    pos += 8; // offset of central directory
    /* ZIP64 end of central directory locator */
    v.setUint32(pos, 0x07064b50, true);
    pos += 4;
    v.setUint32(pos, 0, true);
    pos += 4; // disk with zip64 eocd
    set64(v, pos, z64pos);
    pos += 8; // offset of zip64 eocd
    v.setUint32(pos, 1, true);
    pos += 4; // total disks
  }

  /* Standard end of central directory record (fields clamped to max when ZIP64) */
  v.setUint32(pos, 0x06054b50, true);
  pos += 4;
  v.setUint16(pos, 0, true);
  pos += 2;
  v.setUint16(pos, 0, true);
  pos += 2;
  v.setUint16(pos, useZip64 ? 0xffff : entries.length, true);
  pos += 2;
  v.setUint16(pos, useZip64 ? 0xffff : entries.length, true);
  pos += 2;
  v.setUint32(pos, useZip64 ? 0xffffffff : cdSize >>> 0, true);
  pos += 4;
  v.setUint32(pos, useZip64 ? 0xffffffff : cdOffset >>> 0, true);
  pos += 4;
  v.setUint16(pos, 0, true);
  pos += 2;

  progress.logTask("ZIP archive assembled successfully", "done");
  return new Blob([buf], { type: "application/zip" });
}
/* ---------- keyboard ---------- */
