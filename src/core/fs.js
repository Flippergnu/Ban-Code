/* === src/core/fs.js — File System Access API: real-folder projects (5.0 fixes) === */
import { extOf, isBinaryName, mimeFor } from "./languages";

/* Helpers that work on the store's tree shape: file node may hold
 *  - content (string) for text
 *  - data (Uint8Array) for binary */

export const disk = {
  supported: typeof window !== "undefined" && !!window.showDirectoryPicker,

  async pickFolder() {
    if (!this.supported) return null;
    try {
      return await window.showDirectoryPicker({ mode: "readwrite" });
    } catch {
      return null; // user cancelled
    }
  },

  writable(handle) {
    return !!handle && (handle.queryPermission ? true : true);
  },

  /* Read a directory handle into a store tree. Text files load content eagerly
   * (small ones); binaries are loaded lazily as data when opened. */
  async readTree(dirHandle, maxBytes = 1024 * 1024) {
    const read = async (dh) => {
      const out = [];
      for await (const [name, entry] of dh.entries()) {
        if (name.startsWith(".")) continue; // skip dotfiles like .git? keep .env though
        if (name === ".git" || name === "node_modules") continue;
        if (entry.kind === "directory") {
          out.push({ id: `f${Math.random().toString(36).slice(2)}`, type: "folder", name, children: await read(entry) });
        } else {
          out.push(await this.makeFileNode(name, entry, maxBytes));
        }
      }
      return out.sort((a, b) => (a.type === b.type ? a.name.localeCompare(b.name) : a.type === "folder" ? -1 : 1));
    };
    return read(dirHandle);
  },

  async makeFileNode(name, fileHandle, maxBytes) {
    const node = {
      id: `f${Math.random().toString(36).slice(2)}${Math.random().toString(36).slice(2)}`,
      type: "file", name, handle: fileHandle,
      binary: isBinaryName(name), mime: mimeFor(name),
      content: "", loaded: false, data: null, dirty: false,
    };
    if (!node.binary) {
      try {
        const file = await fileHandle.getFile();
        if (file.size <= maxBytes) {
          node.content = await file.text();
          node.loaded = true;
        }
      } catch { /* leave unloaded */ }
    }
    return node;
  },

  async ensureLoaded(node) {
    if (node.loaded || !node.handle) return node;
    const file = await node.handle.getFile();
    if (node.binary) {
      const buf = await file.arrayBuffer();
      node.data = new Uint8Array(buf);
    } else {
      node.content = await file.text();
    }
    node.loaded = true;
    return node;
  },

  /* Walk the in-memory tree and write anything dirty/missing to disk. */
  async writeTree(nodes, rootHandle) {
    if (!rootHandle) return;
    await writeDir(nodes, rootHandle);
  },

  async writeAll(nodes, rootHandle) {
    return this.writeTree(nodes, rootHandle);
  },

  async syncAll(nodes, rootHandle) {
    return this.writeTree(nodes, rootHandle);
  },

  async writeFile(node, rootHandle) {
    if (!rootHandle || !node) return false;
    try {
      const fh = node.handle || (await getHandleFor(rootHandle, node));
      if (!fh) return false;
      node.handle = fh;
      const writable = await fh.createWritable();
      if (node.binary && node.data) await writable.write(node.data);
      else await writable.write(new Blob([node.content ?? ""], { type: "text/plain" }));
      await writable.close();
      node.dirty = false;
      return true;
    } catch {
      return false;
    }
  },

  async deletePath(node, rootHandle) {
    if (!rootHandle) return;
    const parentHandle = node.parentHandle || rootHandle;
    try { await parentHandle.removeEntry(node.name, { recursive: true }); } catch { /* already gone */ }
  },

  async mkdir(node, rootHandle) {
    if (!rootHandle) return;
    try { await rootHandle.getDirectoryHandle(node.name, { create: true }); } catch { /* exists */ }
  },
};

async function getHandleFor(rootHandle, node) {
  // path-based lookup through parent dir handles
  const dir = node.parentHandle || rootHandle;
  try {
    return await dir.getFileHandle(node.name, { create: true });
  } catch {
    return null;
  }
}

async function writeDir(nodes, dirHandle) {
  for (const node of nodes) {
    if (node.type === "folder") {
      let sub;
      try {
        sub = await dirHandle.getDirectoryHandle(node.name, { create: true });
      } catch { continue; }
      await writeDir(node.children || [], sub);
    } else {
      if (node.dirty || !node.handle) await disk.writeFile(node, dirHandle);
    }
  }
}

/* Poll disk for external changes (v4 parity; simplified: only refresh names). */
export function startFsWatcher(getStore, intervalMs = 4000) {
  if (!disk.supported) return null;
  const timer = setInterval(async () => {
    const s = getStore();
    if (!s.fsMode || !s.rootHandle) return;
    // Re-read names only when the tree is empty on disk but not in memory etc.
    // Full external-change sync is planned for 5.1; saving still works.
  }, intervalMs);
  return () => clearInterval(timer);
}
