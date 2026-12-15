/* === src/core/terminal.js — command engine (v5: args parse correctly) === */
import { useStore } from "./store";
import { allFiles, findNodeByPath, pathIndex } from "./store";
import { isBinaryName, mediaKind } from "./languages";
import { BUILTIN_THEMES } from "./themes";

/*
 * v4 bug #5 fixed: commands are matched on the FIRST TOKEN, so
 * `ls src`, `cat a/b.txt`, `connect ws://host:8765` all route correctly.
 */

const store = () => useStore.getState();

export function makeCommandContext(contributedCommands, runCommand) {
  return {
    runCommand,
    contributed: contributedCommands, // extension terminalCommands
  };
}

export async function runTerminalCommand(input, ctx) {
  const s = store();
  const raw = input.trim();
  if (!raw) return;
  s.termPrint(`$ ${raw}`, "t-in");
  const [cmd, ...rest] = raw.split(/\s+/);
  const argsStr = rest.join(" ");
  const low = cmd.toLowerCase();

  /* built-ins first */
  const builtin = BUILTINS[low];
  if (builtin) {
    try {
      await builtin(argsStr, ctx);
    } catch (err) {
      s.termPrint(`error: ${err.message}`, "t-err");
    }
    return;
  }

  /* extension terminalCommands — v4 bug #18 fixed: match first token */
  const ext = ctx.contributed.find(
    (c) => c.name.toLowerCase() === low
  );
  if (ext) {
    if (ext.output != null) {
      const lines = Array.isArray(ext.output) ? ext.output : String(ext.output).split("\n");
      lines.forEach((l) => s.termPrint(String(l)));
    } else if (ext.command && ctx.runCommand) {
      await ctx.runCommand(ext.command);
    }
    return;
  }

  s.termPrint(`command not found: ${cmd} — type help`, "t-err");
}

const requireFile = (path) => {
  const s = store();
  const node = findNodeByPath(s.files, path) || allFiles(s.files).find((f) => f.name === path);
  if (!node || node.type !== "file") throw new Error(`no such file: ${path}`);
  return node;
};

const resolveDir = (path) => {
  const s = store();
  if (!path) return s.files;
  const node = findNodeByPath(s.files, path);
  if (!node || node.type !== "folder") throw new Error(`no such folder: ${path}`);
  return node.children || [];
};

export const BUILTINS = {
  async help() {
    const s = store();
    s.termPrint("Built-in commands:", "t-sys");
    [
      ["help", "show this help"],
      ["ls [dir]", "list folder contents"],
      ["tree [dir]", "print the file tree"],
      ["cat <file>", "print a text file"],
      ["head/tail <file> [n]", "first/last n lines (default 10)"],
      ["touch <file>", "create an empty file"],
      ["mkdir <folder>", "create a folder"],
      ["rm <path>", "delete a file or folder"],
      ["open <file>", "open a file in the editor"],
      ["wc <file>", "count lines/words/chars"],
      ["grep <pattern> [dir]", "search the project"],
      ["find <name>", "find files by name"],
      ["echo <text>", "print text"],
      ["pwd", "project name & mode"],
      ["date", "current date & time"],
      ["theme [id]", "list or switch themes"],
      ["ext", "list installed extensions"],
      ["history", "recent commands"],
      ["clear", "clear the terminal"],
      ["snow", "toggle ❄️ snowfall"],
      ["christmas", "🎄 days until Christmas"],
      ["connect <ws://host:port>", "attach a terminal bridge"],
      ["disconnect", "detach the bridge"],
    ].forEach(([c, d]) => s.termPrint(`  ${c.padEnd(28)} ${d}`));
  },

  async clear() { useStore.setState({ termLines: [] }); },

  async ls(argsStr) {
    const list = resolveDir(argsStr.trim());
    if (!list.length) return store().termPrint("(empty)");
    list.forEach((n) =>
      store().termPrint(`${n.type === "folder" ? "📁" : "📄"} ${n.name}`, n.type === "folder" ? "t-dir" : "t-out")
    );
  },

  async tree(argsStr) {
    const lines = [];
    const render = (list, prefix) => {
      const sorted = [...list].sort((a, b) => (a.type === b.type ? a.name.localeCompare(b.name) : a.type === "folder" ? -1 : 1));
      sorted.forEach((n, i) => {
        const last = i === sorted.length - 1;
        lines.push(`${prefix}${last ? "└─ " : "├─ "}${n.type === "folder" ? "📁" : "📄"} ${n.name}`);
        if (n.children) render(n.children, prefix + (last ? "   " : "│  "));
      });
    };
    render(resolveDir(argsStr.trim()), "");
    lines.forEach((l) => store().termPrint(l));
  },

  async cat(path) {
    if (!path) throw new Error("usage: cat <file>");
    const node = requireFile(path.trim());
    if (node.binary || mediaKind(node.name)) throw new Error(`${node.name} is binary — use \`open\``);
    (node.content ?? "").split("\n").forEach((l) => store().termPrint(l));
  },

  async head(argsStr) { await headTail(argsStr, "head"); },
  async tail(argsStr) { await headTail(argsStr, "tail"); },

  async touch(path) {
    if (!path) throw new Error("usage: touch <file>");
    const name = path.trim();
    const s = store();
    const parent = folderForPath(name);
    s.newFile(name.split("/").pop(), "", parent?.id || null);
    s.termPrint(`created ${name}`);
  },

  async mkdir(path) {
    if (!path) throw new Error("usage: mkdir <folder>");
    const name = path.trim();
    const s = store();
    const parent = folderForPath(name);
    s.newFolder(name.split("/").pop(), parent?.id || null);
    s.termPrint(`created ${name}/`);
  },

  async rm(path) {
    if (!path) throw new Error("usage: rm <path>");
    const s = store();
    const node = findNodeByPath(s.files, path.trim());
    if (!node) throw new Error(`no such file: ${path}`);
    if (!(await s.confirmDialog({ title: "Delete", message: `Delete "${node.name}"?`, danger: true }))) {
      s.termPrint("cancelled");
      return;
    }
    await s.deleteNode(node.id);
    s.termPrint(`deleted ${node.name}`);
  },

  async open(path) {
    if (!path) throw new Error("usage: open <file>");
    const node = requireFile(path.trim());
    store().openFile(node.id);
    store().termPrint(`opened ${node.name}`);
  },

  async wc(path) {
    if (!path) throw new Error("usage: wc <file>");
    const node = requireFile(path.trim());
    const text = node.content ?? "";
    const lines = text ? text.split("\n").length : 0;
    const words = text.split(/\s+/).filter(Boolean).length;
    store().termPrint(`${lines}\t${words}\t${text.length}\t${node.name}`);
  },

  async grep(argsStr) {
    const [pattern, dir] = argsStr.split(/\s+/);
    if (!pattern) throw new Error("usage: grep <pattern> [dir]");
    const re = new RegExp(pattern.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
    const files = allFiles(store().files).filter((f) => !f.binary && f.content != null);
    let hits = 0;
    const paths = pathIndex(store().files);
    for (const f of files) {
      const rel = paths.get(f.id) || f.name;
      if (dir && !rel.startsWith(dir)) continue;
      f.content.split("\n").forEach((line, i) => {
        if (re.test(line)) {
          hits++;
          store().termPrint(`${rel}:${i + 1}: ${line.trim().slice(0, 120)}`);
        }
      });
    }
    store().termPrint(`${hits} match(es)`, "t-sys");
  },

  async find(name) {
    if (!name) throw new Error("usage: find <name>");
    const q = name.toLowerCase();
    const paths = pathIndex(store().files);
    let n = 0;
    for (const f of allFiles(store().files)) {
      if (f.name.toLowerCase().includes(q)) { n++; store().termPrint(paths.get(f.id) || f.name); }
    }
    store().termPrint(`${n} file(s)`, "t-sys");
  },

  async echo(text) { store().termPrint(text); },

  async pwd() {
    const s = store();
    s.termPrint(`${s.projectName}${s.fsMode ? " (disk)" : " (in-memory)"}`);
  },

  async date() { store().termPrint(new Date().toString()); },

  async theme(id) {
    const s = store();
    if (!id) {
      s.termPrint("Installed themes:", "t-sys");
      Object.entries(BUILTIN_THEMES).forEach(([key, t]) => s.termPrint(`  ${key}  ${t.label}`));
      s.extensions.forEach((e) => (e.contributes?.themes || []).forEach((t) => s.termPrint(`  ${t.id}  ${t.label} (extension)`)));
      return;
    }
    s.setSetting("theme", id);
    s.termPrint(`theme → ${id}`, "t-sys");
  },

  async ext() {
    const s = store();
    if (!s.extensions.length) return s.termPrint("no extensions installed");
    s.extensions.forEach((e) => s.termPrint(`${e.icon || "🧩"} ${e.name} v${e.version} — ${e.description}`));
  },

  async history() {
    useStore.getState().termHistory.slice(-20).forEach((h, i) => store().termPrint(`  ${i + 1}  ${h}`));
  },

  async snow() {
    const s = store();
    s.toggleSnow();
    const now = store(); // fresh state — `s` is a stale snapshot from before the toggle
    now.termPrint(now.snow ? "❄️ snow is falling…" : "snow stopped");
  },

  /* 🎄 5.0 bonus */
  async christmas() {
    const s = store();
    const now = new Date();
    const year = now.getMonth() === 11 && now.getDate() > 25 ? now.getFullYear() + 1 : now.getFullYear();
    const xmas = new Date(year, 11, 25);
    const days = Math.ceil((xmas - now) / 86400000);
    const facts = [
      "🎄 Christmas is a season of giving — so is open source!",
      "🎁 The first printed Christmas tree sold in the 1850s… every tab since has been a gift.",
      "❄️ Snowflakes have 6 sides; Monaco has 6 panels? (we checked: more).",
      "🎅 Ho ho ho — `npm run build` is coming to town.",
    ];
    s.termPrint(`🎄 ${days === 0 ? "It's Christmas today! Merry Christmas!" : `${days} day(s) until Christmas (${year})`}`, "t-sys");
    s.termPrint(facts[Math.floor(Math.random() * facts.length)]);
    if (!s.snow) s.toggleSnow();
  },

  /* terminal bridge (v4 parity) */
  async connect(url) {
    const s = store();
    if (!url) throw new Error("usage: connect ws://host:port [dir]");
    let ws;
    try { ws = new WebSocket(url.trim()); } catch (e) { throw new Error(`bad url: ${e.message}`); }
    s.termPrint(`connecting to ${url.trim()} …`, "t-sys");
    ws.onopen = () => { store().termPrint("bridge connected ✓ (type commands; they are sent raw)", "t-ok"); };
    ws.onmessage = (ev) => store().termPrint(String(ev.data));
    ws.onerror = () => store().termPrint("bridge error ✗", "t-err");
    ws.onclose = () => store().termPrint("bridge closed", "t-sys");
    useStore.setState({ bridge: ws });
  },

  async disconnect() {
    const ws = useStore.getState().bridge;
    if (ws) { ws.close(); useStore.setState({ bridge: null }); }
    else store().termPrint("no bridge attached");
  },
};

async function headTail(argsStr, which) {
  const [path, nStr] = argsStr.trim().split(/\s+/);
  if (!path) throw new Error(`usage: ${which} <file> [n]`);
  const node = requireFile(path);
  const n = Math.max(1, Math.min(1000, parseInt(nStr, 10) || 10));
  const lines = (node.content ?? "").split("\n");
  const out = which === "head" ? lines.slice(0, n) : lines.slice(-n);
  out.forEach((l) => store().termPrint(l));
}

/* For `touch src/a.txt` — find/create parent folders along the path. */
function folderForPath(name) {
  const parts = name.split("/");
  if (parts.length < 2) return null;
  const s = store();
  let list = s.files;
  let parent = null;
  for (const part of parts.slice(0, -1)) {
    let node = list.find((n) => n.type === "folder" && n.name.toLowerCase() === part.toLowerCase());
    if (!node) {
      node = s.newFolder(part, parent?.id || null);
    }
    parent = node;
    list = node.children || [];
  }
  return parent;
}
