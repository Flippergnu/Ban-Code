/* === js/app/15-import.js — Drag & drop import (files and folders) and extensions panel entry === */

let _dropC = 0;
let _dropHasFolder = false;
document.addEventListener("dragover", (e) => {
  e.preventDefault();
  _dropC++;
  // Check if any entry is a directory
  _dropHasFolder = false;
  if (e.dataTransfer && e.dataTransfer.items) {
    for (let i = 0; i < e.dataTransfer.items.length; i++) {
      if (
        e.dataTransfer.items[i].webkitGetAsEntry &&
        e.dataTransfer.items[i].webkitGetAsEntry().isDirectory
      ) {
        _dropHasFolder = true;
        break;
      }
    }
  }
  const txt = $("#dropmask-txt");
  if (txt)
    txt.textContent = _dropHasFolder
      ? "⬇ Drop to import folder into project"
      : "⬇ Drop files, folders, or .json extensions to import";
  $("#dropmask").style.display = "block";
});
document.addEventListener("dragleave", (e) => {
  _dropC--;
  if (_dropC <= 0) {
    _dropC = 0;
    $("#dropmask").style.display = "none";
  }
});
async function handleDroppedJsonFile(file) {
  try {
    const parsed = JSON.parse(await file.text());
    if (parsed && Array.isArray(parsed.files)) {
      showLegacyProjectReady(_legacyNormalizeProject(parsed));
      return;
    }
  } catch (error) {
    // Extension installer will show the useful JSON/manifest error.
  }
  installFromFile(file);
}

document.addEventListener("drop", async (e) => {
  e.preventDefault();
  _dropC = 0;
  $("#dropmask").style.display = "none";
  // Handle directory drops via webkitGetAsEntry (async tree walker)
  const items = e.dataTransfer && e.dataTransfer.items;
  if (items) {
    const entries = [];
    for (let i = 0; i < items.length; i++) {
      const entry = items[i].webkitGetAsEntry && items[i].webkitGetAsEntry();
      if (entry) entries.push(entry);
    }
    const dirs = entries.filter((en) => en.isDirectory);
    const plainFiles = entries.filter((en) => en.isFile);
    if (dirs.length > 0) {
      // Import first directory as folder into project (or as new project if none open)
      if (!state.fileList.length) {
        // No project open — use DataTransferItem.getFilesAndDirectories() fallback or traditional webkitRelativePath approach
        // Unfortunately getAsEntry() doesn't give us webkitRelativePath, so we need the file input approach for folder import
        toast(
          "For folder import, use File > Import Folder or drag a folder while a project is open",
          "info",
          4000,
        );
      } else {
        // Read directory entries recursively
        const rootId = state.fileList[0].id;
        for (const dir of dirs) {
          await importDirectoryEntry(dir, rootId);
        }
      }
      // Also handle any loose files dropped alongside
      if (plainFiles.length > 0 && state.fileList.length) {
        const filePromises = plainFiles.map(
          (en) => new Promise((r) => en.file((f) => r(f))),
        );
        const files = await Promise.all(filePromises);
        await importFilesIntoNode(files, rootId);
      }
    } else if (plainFiles.length > 0) {
      // Only loose files — check if any are .json extensions
      const filePromises = plainFiles.map(
        (en) => new Promise((r) => en.file((f) => r(f))),
      );
      const files = await Promise.all(filePromises);
      const jsonFiles = files.filter(
        (f) => /\.json$/i.test(f.name) || f.type === "application/json",
      );
      const nonJsonFiles = files.filter(
        (f) => !(/\.json$/i.test(f.name) || f.type === "application/json"),
      );
      // Install .json extensions
      jsonFiles.forEach((f) => handleDroppedJsonFile(f));
      // Import non-json files into project
      if (nonJsonFiles.length > 0) {
        if (!state.fileList.length) {
          toast("Open a folder first to import files", "info");
        } else {
          await importFilesIntoNode(nonJsonFiles, state.fileList[0].id);
        }
      }
    }
    return;
  }
  // Fallback: basic file list (no entries API)
  const files = Array.from(e.dataTransfer.files || []);
  if (!files.length) return;
  const jsonFiles = files.filter(
    (f) => /\.json$/i.test(f.name) || f.type === "application/json",
  );
  const nonJsonFiles = files.filter(
    (f) => !/\.json$/i.test(f.name) && f.type !== "application/json",
  );
  jsonFiles.forEach((f) => handleDroppedJsonFile(f));
  if (nonJsonFiles.length > 0) {
    if (!state.fileList.length) {
      toast("Open a folder first to import files", "info");
    } else {
      await importFilesIntoNode(nonJsonFiles, state.fileList[0].id);
    }
  }
});

/* Recursively read a FileSystemDirectoryEntry and import into a folder node */
async function importDirectoryEntry(dirEntry, parentId, _isTop) {
  const prog =
    _isTop !== false
      ? showImportProgress('Reading directory "' + dirEntry.name + '"...')
      : null;
  const reader = dirEntry.createReader();
  let allEntries = [];
  let batch;
  do {
    batch = await new Promise((res, rej) => {
      reader.readEntries(res, rej);
    });
    allEntries = allEntries.concat(batch);
  } while (batch.length > 0);
  // Create folder node directly (avoids renderExplorer call from createFolder)
  const parent = parentId ? findNode(state.fileList, parentId) : null;
  const pPath = parent ? parent.path || parent.name : "";
  const folderNode = {
    id: uid(),
    name: dirEntry.name,
    type: "folder",
    isOpen: false,
    children: [],
    path: pPath ? pPath + "/" + dirEntry.name : dirEntry.name,
  };
  if (parent && parent.type === "folder") {
    if (!parent.children) parent.children = [];
    parent.children.push(folderNode);
  } else {
    state.fileList.push(folderNode);
  }
  let processed = 0,
    failed = 0,
    total = allEntries.length;
  const lazyMode = total > _LAZY_THRESHOLD;
  if (lazyMode) state.lazyImport = true;
  for (const entry of allEntries) {
    if (prog && prog.isCancelled()) break;
    if (entry.isDirectory) {
      await importDirectoryEntry(entry, folderNode.id, false);
    } else if (entry.isFile) {
      try {
        const file = await new Promise((res, rej) => {
          entry.file(res, rej);
        });
        if (lazyMode) {
          const fp = folderNode.path + "/" + entry.name;
          folderNode.children.push({
            id: uid(),
            name: entry.name,
            type: "file",
            language: langFromName(entry.name),
            content: "",
            path: fp,
          });
          _pendingEntryRefs.set(fp, entry);
        } else {
          const rd = await readFileSmart(file, entry.name);
          folderNode.children.push({
            id: uid(),
            name: entry.name,
            type: "file",
            language: langFromName(entry.name),
            content: rd.content,
            path: folderNode.path + "/" + entry.name,
            binary: rd.binary || undefined,
            mime: rd.mime || undefined,
          });
        }
      } catch (e) {
        failed++;
      }
    }
    processed++;
    if (prog)
      prog.update(
        (processed / total) * 100,
        "Processed " +
          processed +
          "/" +
          total +
          (failed ? " (" + failed + " failed)" : ""),
      );
    if (processed % 50 === 0) await yieldToUI();
  }
  folderNode.children.sort((a, b) => {
    if (a.type !== b.type) return a.type === "folder" ? -1 : 1;
    return a.name.localeCompare(b.name);
  });
  if (_isTop !== false) {
    state.projectDirty = true;
    renderExplorer();
    renderStatusbar();
    if (prog) prog.done();
    const added = processed - failed;
    toast(
      'Imported "' +
        dirEntry.name +
        '" (' +
        added +
        " files" +
        (failed ? ", " + failed + " failed" : "") +
        ")" +
        (lazyMode ? " — contents load on demand when you open files" : ""),
      "success",
      lazyMode ? 5000 : 3000,
    );
  }
}
function openExtensionsPanel() {
  state.activityView = "extensions";
  state.sidebarVisible = true;
  renderActivityBar();
  renderSidebar();
}

/* ---------- settings ---------- */
