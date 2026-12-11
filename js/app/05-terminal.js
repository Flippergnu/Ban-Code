/* === js/app/05-terminal.js — Terminal: session state, bridge (SSH/remote), commands, UI & input handling === */

let _termHeight = 210; // remember terminal height across toggles
var _pendingFileRefs = new Map(); // path->File for lazy loading
var _pendingEntryRefs = new Map(); // path->FileSystemFileEntry for lazy loading
const _termRuntimeCommands = new Map(); // name -> {description,handler}
let _termSession = {
  mode: "local",
  ws: null,
  connected: false,
  label: "local",
  target: "",
  bridge: "",
};

/* ---------- real folder (File System Access API) ---------- */
function termSetMode(mode, label) {
  _termSession.mode = mode;
  _termSession.label = label || mode;
  const el = $("#term-mode");
  if (el) el.textContent = _termSession.label;
}
function termConnectBridge(url, cwd) {
  if (!url) {
    toast(
      "No bridge URL set. Open Settings or use: connect <ws://host:port>",
      "info",
      3500,
    );
    return;
  }
  const targetCwd = (
    cwd != null ? String(cwd) : state.settings.terminalCwd || ""
  ).trim();
  try {
    if (_termSession.ws) {
      try {
        _termSession.ws.close();
      } catch (e) {}
    }
    const ws = new WebSocket(url);
    _termSession.ws = ws;
    _termSession.bridge = url;
    termSetMode("connecting", "connecting");
    termLine("Connecting to terminal bridge: " + url, "term-info");
    ws.onopen = () => {
      _termSession.connected = true;
      termSetMode("bridge", "bridge");
      if (targetCwd) {
        const ps = "Set-Location -LiteralPath " + JSON.stringify(targetCwd);
        termSendRemote(ps);
        termLine(
          "Connected. Sent working directory: " + targetCwd,
          "term-info",
        );
      } else {
        termLine(
          "Connected. Tip: set Terminal Working Directory in Settings to auto-cd to your project.",
          "term-info",
        );
      }
      termLine(
        'Use "ssh user@host" or type commands. Type "disconnect" to return local.',
        "term-info",
      );
    };
    ws.onmessage = (ev) => {
      const t = typeof ev.data === "string" ? ev.data : "";
      t.split(/\r?\n/).forEach((line) => {
        if (line !== "") termLine(line, "term-out");
      });
    };
    ws.onerror = () => {
      termLine("Bridge connection error.", "term-error");
    };
    ws.onclose = () => {
      const was = _termSession.connected;
      _termSession.connected = false;
      _termSession.ws = null;
      termSetMode("local", "local");
      if (was)
        termLine("Bridge disconnected. Back to local terminal.", "term-info");
    };
  } catch (e) {
    termLine("Connect failed: " + (e.message || e), "term-error");
    termSetMode("local", "local");
  }
}
function termDisconnectBridge() {
  if (_termSession.ws) {
    try {
      _termSession.ws.close();
    } catch (e) {}
  }
  _termSession.ws = null;
  _termSession.connected = false;
  termSetMode("local", "local");
  termLine("Disconnected.", "term-info");
}
function termSendRemote(cmd) {
  if (_termSession.ws && _termSession.connected) {
    try {
      _termSession.ws.send(JSON.stringify({ type: "input", data: cmd + "\n" }));
    } catch (e) {
      _termSession.ws.send(cmd + "\n");
    }
    return true;
  }
  termLine(
    'Not connected to a bridge. Use "connect ws://HOST:PORT" first.',
    "term-error",
  );
  return false;
}

/* ---------- file system ---------- */
const termState = { lines: [], hist: [], hi: -1 };
function termWrite(text, cls) {
  termState.lines.push({ t: text, c: cls || "term-out" });
  renderTerm();
}
const termLine = termWrite;
const termLines = termWrite;
function focusTerminalInput() {
  const inp = $("#term-in");
  if (!inp) return;
  try {
    inp.focus({ preventScroll: true });
  } catch (_) {
    try {
      inp.focus();
    } catch (__) {}
  }
}
function renderTerm() {
  const b = $("#term-body");
  if (!b) return;
  b.innerHTML =
    termState.lines
      .map((l) => '<div class="term-line ' + l.c + '">' + esc(l.t) + "</div>")
      .join("") +
    '<div class="term-cmd"><span class="prompt">ban ~ $</span><input id="term-in" autocomplete="off" spellcheck="false" value="' +
    esc(termState.buf || "") +
    '"></div>';
  const inp = $("#term-in");
  if (inp) {
    inp.addEventListener("keydown", termKey);
    inp.addEventListener("input", () => {
      termState.buf = inp.value;
    });
    focusTerminalInput();
  }
  b.scrollTop = b.scrollHeight;
}
function termKey(e) {
  const inp = $("#term-in");
  if (!inp) return;
  if (e.key === "Enter") {
    const c = inp.value;
    termState.buf = "";
    inp.value = "";
    termState.hist.push(c);
    termState.hi = -1;
    termLine(c, "term-input");
    runCommand(c);
  } else if (e.key === "ArrowUp") {
    e.preventDefault();
    if (termState.hist.length) {
      termState.hi = Math.min(termState.hi + 1, termState.hist.length - 1);
      inp.value = termState.hist[termState.hist.length - 1 - termState.hi];
      termState.buf = inp.value;
    }
  } else if (e.key === "ArrowDown") {
    e.preventDefault();
    termState.hi = Math.max(termState.hi - 1, -1);
    inp.value =
      termState.hi < 0
        ? ""
        : termState.hist[termState.hist.length - 1 - termState.hi];
    termState.buf = inp.value;
  } else if (e.key === "Tab") {
    e.preventDefault();
    const cmds = termCommands();
    const m = cmds.find((c) => c.startsWith(inp.value.toLowerCase()));
    if (m) {
      inp.value = m;
      termState.buf = m;
    }
  }
}
function termCommands() {
  const b = [
    "help",
    "clear",
    "date",
    "echo",
    "ls",
    "pwd",
    "whoami",
    "cat",
    "touch",
    "mkdir",
    "rm",
    "open",
    "wc",
    "grep",
    "history",
    "list-ext",
    "extensions",
    "theme",
    "about",
    "exit",
  ];
  state.extensions.forEach((x) =>
    Object.keys(
      (x.contributes && x.contributes.terminalCommands) || {},
    ).forEach((c) => b.push(c)),
  );
  return b;
}
function registerTerminalCommand(name, def) {
  if (!name) return;
  _termRuntimeCommands.set(String(name).toLowerCase(), def || {});
}
function unregisterTerminalCommand(name) {
  _termRuntimeCommands.delete(String(name || "").toLowerCase());
}

function runCommand(raw) {
  const cmd = raw.trim(),
    low = cmd.toLowerCase();
  if (!cmd) return;

  // If connected to bridge, forward most commands to remote shell (except local control commands)
  const localOnly = [
    "help",
    "clear",
    "exit",
    "connect",
    "disconnect",
    "bridge",
    "local",
    "about",
    "history",
    "theme",
    "list-ext",
    "extensions",
  ];
  if (
    _termSession.connected &&
    !localOnly.includes(low.split(/\s+/)[0]) &&
    low.split(/\s+/)[0] !== "ssh"
  ) {
    termSendRemote(cmd);
    return;
  }
  // ssh command: if connected, forward; if not, guide user
  if (low.startsWith("ssh ")) {
    if (_termSession.connected) {
      termSendRemote(cmd);
      return;
    }
    termLine(
      "To use SSH from Ban Code terminal, connect a local terminal bridge first.",
      "term-info",
    );
    termLine(
      "1) Run a bridge on your computer that exposes a WebSocket PTY/shell (example: ws://localhost:8765).",
      "term-info",
    );
    termLine("2) In Ban Code run: connect ws://localhost:8765", "term-info");
    termLine("3) Then run: " + cmd, "term-info");
    termLine(
      "Tip: set a default bridge in Settings > Terminal Bridge URL.",
      "term-info",
    );
    return;
  }

  // extension runtime commands
  if (_termRuntimeCommands.has(low.split(/\s+/)[0])) {
    const name = low.split(/\s+/)[0];
    const def = _termRuntimeCommands.get(name);
    try {
      const out =
        typeof def.handler === "function"
          ? def.handler(cmd, {
              termLine,
              termLines,
              termWrite,
              makeBanApi,
              state,
            })
          : def.output || "";
      if (out && typeof out.then === "function") {
        out
          .then((v) => {
            if (v != null) termLines(String(v));
          })
          .catch((e) =>
            termLine("Command error: " + (e.message || e), "term-error"),
          );
      } else if (out != null && out !== "") termLines(String(out));
    } catch (e) {
      termLine("Command error: " + (e.message || e), "term-error");
    }
    return;
  }
  switch (low) {
    case "help": {
      termLines("Core commands:", "term-info");
      [
        "  help                 this help",
        "  clear                clear screen",
        "  echo <text>          print text",
        "  date                 current date/time",
        "  ls [dir]             list workspace / folder",
        "  pwd                  working directory",
        "  whoami               current user",
        "  cat <file>           print a file (max 400 lines)",
        "  touch <file>         create an empty file",
        "  mkdir <dir>          create a folder",
        "  rm <name>            delete a file/folder",
        "  open <file>          open in editor",
        "  wc <file>            line/word/char count",
        "  grep <pattern>       search all files",
        "  history              recent commands",
        "  list-ext             installed extensions",
        "  theme                list themes",
        "  about                about Ban Code",
        "  exit                 close terminal",
      ].forEach((c) => termLines(c));
      const exts = [];
      state.extensions.forEach((x) =>
        Object.entries(
          (x.contributes && x.contributes.terminalCommands) || {},
        ).forEach(([k, v]) =>
          exts.push(
            "  " +
              k +
              (v && typeof v === "object" && v.description
                ? " — " + v.description
                : ""),
          ),
        ),
      );
      if (exts.length) {
        termLines("Extension commands:", "term-info");
        exts.forEach((c) => termLines(c));
      }
      break;
    }
    case "clear":
      termState.lines = [];
      renderTerm();
      break;
    case "connect": {
      const parts = cmd.trim().split(/\s+/);
      const url = parts[1] || state.settings.terminalBridge || "";
      const cwdArg =
        parts.slice(2).join(" ").trim() || state.settings.terminalCwd || "";
      if (!url) {
        termLine(
          "Usage: connect ws://host:port [working dir]  (or set Terminal settings)",
          "term-error",
        );
        break;
      }
      termConnectBridge(url, cwdArg);
      break;
    }
    case "disconnect":
    case "local":
      termDisconnectBridge();
      break;
    case "bridge":
      termLine(
        "Bridge: " +
          (state.settings.terminalBridge || "(not set)") +
          "  Connected: " +
          (_termSession.connected ? "yes" : "no"),
        "term-info",
      );
      break;
    case "date":
      termLines(new Date().toString());
      break;
    case "pwd":
      termLines(
        "/home/" +
          ((state.fileList[0] && state.fileList[0].name) || "workspace"),
      );
      break;
    case "whoami":
      termLines("developer");
      break;
    case "about":
      termLines(
        "Ban Code v" + APP_VERSION + " - extension-powered web code editor",
        "term-info",
      );
      break;
    case "history":
      termState.hist
        .slice(-25)
        .forEach((h, i) => termLines("  " + (i + 1) + "  " + h));
      break;
    case "ls": {
      const arg = cmd.split(/\s+/)[1];
      let kids = state.fileList;
      if (arg) {
        const base = findNodeByRef(arg, "folder");
        if (!base) {
          termLines("ls: folder not found: " + arg, "term-error");
          break;
        }
        kids = base.children || [];
      } else if (state.fileList.length)
        kids = state.fileList[0].children || state.fileList;
      kids.length
        ? kids.forEach((c) =>
            termLines((c.type === "folder" ? "📁 " : "📄 ") + c.name),
          )
        : termLines("(empty)");
      break;
    }
    case "list-ext":
    case "extensions":
      state.extensions.length
        ? state.extensions.forEach((x) =>
            termLines(
              "  • " + x.name + " v" + x.version + " — " + x.publisher,
              "term-info",
            ),
          )
        : termLines("No extensions installed.", "term-info");
      break;
    case "theme":
      termLines("Themes:", "term-info");
      Object.keys(_themes)
        .concat(["ban-dark", "ban-light", "ban-hc"])
        .forEach((t) => termLines("  " + t));
      break;
    default: {
      if (low.startsWith("echo ")) {
        termLines(cmd.slice(5));
        break;
      }
      if (low === "exit") {
        toggleTerminal();
        break;
      }
      if (low.startsWith("cat ") || low.startsWith("type ")) {
        const nm = cmd.slice(low.startsWith("cat ") ? 4 : 5).trim();
        const n = findNodeByRef(nm, "file");
        if (!n) termLines("cat: no such file: " + nm, "term-error");
        else if (n.binary)
          termLines("(binary file — " + (n.mime || "media") + ")", "term-info");
        else {
          const lines = (n.content || "").split("\n");
          lines.slice(0, 400).forEach((l) => termLines(l));
          if (lines.length > 400)
            termLines(
              "... truncated (" + lines.length + " lines total)",
              "term-info",
            );
        }
        break;
      }
      if (low.startsWith("touch ")) {
        const nm = cmd.slice(6).trim();
        if (nm) {
          createFile(nm, "", null, null, false).then((n) => {
            if (n) termLines("created " + nm);
          });
        }
        break;
      }
      if (low.startsWith("mkdir ")) {
        const nm = cmd.slice(6).trim();
        if (nm) {
          createFolder(nm, null, false).then((n) => {
            if (n) termLines("created folder " + nm + "/");
          });
        }
        break;
      }
      if (low.startsWith("rm ")) {
        const nm = cmd.slice(3).trim();
        const node = findNodeByRef(nm);
        if (node) {
          deleteNodeById(node.id)
            .then(() => termLines("removed " + nm))
            .catch((e) => termLines("rm: " + (e.message || e), "term-error"));
        } else termLines("rm: not found: " + nm, "term-error");
        break;
      }
      if (low.startsWith("open ")) {
        const n = findNodeByRef(cmd.slice(5).trim(), "file");
        if (n) openNode(n);
        else termLines("open: file not found", "term-error");
        break;
      }
      if (low.startsWith("wc ")) {
        const n = findNodeByRef(cmd.slice(3).trim(), "file");
        if (!n) termLines("wc: no such file", "term-error");
        else {
          const c = n.content || "";
          const L = c.split("\n").length;
          const W = countWords(c);
          termLines(
            L + " lines  " + W + " words  " + c.length + " chars  " + n.name,
          );
        }
        break;
      }
      if (low.startsWith("grep ")) {
        const pat = cmd.slice(5).trim();
        if (!pat) {
          termLines("usage: grep <pattern>", "term-info");
          break;
        }
        const res = doSearch(pat).slice(0, 40);
        res.forEach((r2) => {
          const nd = findNode(state.fileList, r2.fileId);
          termLines((nd ? nd.name : "?") + ":" + r2.line + ": " + r2.content);
        });
        if (!res.length) termLines("no matches", "term-info");
        else
          termLines(
            "(" + res.length + " match" + (res.length > 1 ? "es" : "") + ")",
            "term-info",
          );
        break;
      }
      let h = false;
      state.extensions.forEach((x) => {
        const map = (x.contributes && x.contributes.terminalCommands) || {};
        const v = map[low];
        if (v !== undefined) {
          h = true;
          termLines(
            typeof v === "object" && v !== null
              ? String(v.output ?? "")
              : String(v),
          );
        }
      });
      if (h) break;
      termLines("Command not found: " + cmd + ' — type "help".', "term-error");
    }
  }
}
function toggleTerminal(force) {
  const next = typeof force === "boolean" ? force : !state.terminalVisible;
  const term = $("#terminal");
  const resize = $("#term-resize");
  if (!term || !resize) return;

  state.terminalVisible = next;

  if (next) {
    // Start from the collapsed state, then animate to the remembered height.
    term.style.height = "0px";
    term.classList.add("open");
    resize.classList.add("vis");
    renderTerm();

    requestAnimationFrame(() => {
      if (!state.terminalVisible) return;
      term.style.height = (_termHeight || 210) + "px";
      requestAnimationFrame(focusTerminalInput);
    });
  } else {
    // Preserve the user's panel size before smoothly collapsing it.
    const currentHeight = term.getBoundingClientRect().height;
    if (currentHeight > 0) _termHeight = Math.max(120, Math.round(currentHeight));
    term.style.height = "0px";
    term.classList.remove("open");
    resize.classList.remove("vis");
  }
}

function bindTerminalControls() {
  const closeBtn = $("#t-close");
  const maxBtn = $("#t-max");
  const minBtn = $("#t-min");
  const connBtn = $("#t-connect");
  const discBtn = $("#t-disconnect");
  const term = $("#terminal");
  const body = $("#term-body");
  if (closeBtn)
    closeBtn.onclick = (e) => {
      e.preventDefault();
      e.stopPropagation();
      toggleTerminal(false);
    };
  if (maxBtn)
    maxBtn.onclick = (e) => {
      e.preventDefault();
      e.stopPropagation();
      const h = Math.round(window.innerHeight * 0.55);
      $("#terminal").style.height = h + "px";
      _termHeight = h;
      focusTerminalInput();
    };
  if (minBtn)
    minBtn.onclick = (e) => {
      e.preventDefault();
      e.stopPropagation();
      $("#terminal").style.height = "150px";
      _termHeight = 150;
      focusTerminalInput();
    };
  if (connBtn)
    connBtn.onclick = (e) => {
      e.preventDefault();
      e.stopPropagation();
      ui.connectTerminal();
      focusTerminalInput();
    };
  if (discBtn)
    discBtn.onclick = (e) => {
      e.preventDefault();
      e.stopPropagation();
      ui.disconnectTerminal();
      focusTerminalInput();
    };
  if (term) {
    term.addEventListener("click", (e) => {
      if (e.target.closest("#term-head .tb")) return;
      if (e.target.closest("a,button,input,textarea,select,label")) return;
      const sel = window.getSelection && String(window.getSelection());
      if (sel) return;
      focusTerminalInput();
    });
  }
  if (body) {
    body.addEventListener("mouseup", () => {
      const sel = window.getSelection && String(window.getSelection());
      if (!sel) focusTerminalInput();
    });
  }
}
bindTerminalControls();
(function () {
  let drag = null;
  $("#term-resize").addEventListener(
    "mousedown",
    (e) => (drag = { y: e.clientY, h: $("#terminal").offsetHeight || 210 }),
  );
  document.addEventListener("mousemove", (e) => {
    if (drag) {
      const h = Math.max(100, Math.min(600, drag.h + (drag.y - e.clientY)));
      $("#terminal").style.height = h + "px";
      _termHeight = h;
    }
  });
  document.addEventListener("mouseup", () => (drag = null));
})();

/* ---------- activity bar ---------- */
