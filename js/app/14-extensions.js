/* === js/app/14-extensions.js — Extension system: runtime, themes/snippets, ban API, commands, keybinds, install/uninstall === */

const _themes = {}; // extension-contributed themes (id -> manifest)
function defineExtensionThemes(list) {
  (list || []).forEach((t) => {
    _themes[t.id] = t;
    monaco.editor.defineTheme(t.id, {
      base: t.base || "vs-dark",
      inherit: true,
      rules: t.rules || [],
      colors: Object.assign(
        { "editor.background": "#1e1e1e", "editor.foreground": "#cccccc" },
        t.colors || {},
      ),
    });
  });
}
function themeList() {
  const list = [
    { id: "ban-dark", label: "Ban Dark" },
    { id: "ban-light", label: "Ban Light" },
    { id: "ban-hc", label: "Ban High Contrast" },
  ];
  Object.keys(_themes).forEach((id) =>
    list.push({ id, label: _themes[id].label || id }),
  );
  return list;
}

/* ---------- snippets ---------- */
let _snippets = {};
function registerExtensionSnippets(ext) {
  const sn = (ext.contributes && ext.contributes.snippets) || {};
  Object.entries(sn).forEach(([lang, arr]) => {
    arr = Array.isArray(arr) ? arr : [];
    arr.forEach((s) => {
      (_snippets[lang] = _snippets[lang] || []).push({
        label: s.label || s.prefix,
        prefix: s.prefix,
        body: Array.isArray(s.body) ? s.body : [String(s.body)],
        description: s.description || "",
      });
    });
  });
}
function rebuildSnippets() {
  _snippets = {};
  state.extensions.forEach(registerExtensionSnippets);
}

/* ---------- advanced extension runtime ----------
   Contribution points: ui, statusBarItems, activityBarButtons, views, menus,
   languages, fileIcons, settingsDefaults, activationEvents/startupCommands,
   plus expanded command actions (javascript, multi, theme, setSetting...). */
const _extStatusBarItems = []; // {id,text,tooltip,alignment,command}
const _extActivityButtons = []; // {id,icon,label,view,command}
const _extViewDefs = new Map(); // id -> {title,icon,html}
const _extMenuDefs = []; // {target,label,icon,items}
function rebuildStatusBarItems() {
  _extStatusBarItems.length = 0;
  state.extensions.forEach((x) => {
    ((x.contributes && x.contributes.statusBarItems) || []).forEach((it) => {
      if (it && it.text)
        _extStatusBarItems.push({
          id: x.id + "." + (it.id || uid()),
          text: String(it.text),
          tooltip: it.tooltip || "",
          alignment: it.alignment === "left" ? "left" : "right",
          command: it.command || "",
        });
    });
  });
}
function rebuildActivityButtons() {
  _extActivityButtons.length = 0;
  state.extensions.forEach((x) => {
    ((x.contributes && x.contributes.activityBarButtons) || []).forEach((b) => {
      if (b && b.icon)
        _extActivityButtons.push({
          id: b.id || uid(),
          icon: b.icon,
          label: b.label || "",
          view: b.view || "",
          command: b.command || "",
        });
    });
  });
}
function rebuildViews() {
  _extViewDefs.clear();
  state.extensions.forEach((x) => {
    const vs = x.contributes && x.contributes.views;
    if (!vs) return;
    (Array.isArray(vs)
      ? vs
      : Object.entries(vs).map(([id, d]) => Object.assign({ id }, d))
    ).forEach((v) => {
      if (v && v.id && v.html)
        _extViewDefs.set(v.id, {
          title: v.title || v.label || v.id,
          icon: v.icon || "🧩",
          html: String(v.html),
        });
    });
  });
}
function rebuildMenuDefs() {
  _extMenuDefs.length = 0;
  state.extensions.forEach((x) => {
    ((x.contributes && x.contributes.menus) || []).forEach((m) => {
      if (m && (m.items || []).length)
        _extMenuDefs.push({
          target: m.menu || "",
          label: m.label || "",
          items: m.items,
        });
    });
  });
}
function rebuildLanguagesAndIcons() {
  Object.keys(_extLangMap).forEach((k) => delete _extLangMap[k]);
  Object.keys(_extFileIcons).forEach((k) => delete _extFileIcons[k]);
  const known = state.monacoReady
    ? new Set((monaco.languages.getLanguages() || []).map((l) => l.id))
    : null;
  state.extensions.forEach((x) => {
    const c = x.contributes || {};
    (c.languages || []).forEach((l) => {
      if (!l) return;
      let mid = l.id || "plaintext";
      if (known && !known.has(mid)) mid = "plaintext";
      (l.extensions || []).forEach((e) => {
        _extLangMap[String(e).toLowerCase().replace(/^\./, "")] = mid;
      });
    });
    Object.entries(c.fileIcons || {}).forEach(([ext, ic]) => {
      _extFileIcons[String(ext).toLowerCase().replace(/^\./, "")] = String(ic);
    });
  });
}
function rebuildExtensionRuntime() {
  rebuildSnippets();
  rebuildCommands();
  rebuildKeybindings();
  rebuildStatusBarItems();
  rebuildActivityButtons();
  rebuildViews();
  rebuildMenuDefs();
  rebuildLanguagesAndIcons();
  applyUIExtensions();
  buildMenus();
  renderActivityBar();
  renderStatusbar();
  renderSidebar();
  updateExtCount();
}
function activateStartupExtensions() {
  state.extensions.forEach((x) => {
    const ev =
      x.activationEvents ||
      (x.contributes && x.contributes.activationEvents) ||
      [];
    if (ev.includes("*") || ev.includes("onStartup"))
      (
        x.startupCommands ||
        (x.contributes && x.contributes.startupCommands) ||
        []
      ).forEach((id) => setTimeout(() => runExtCommandById(id), 400));
  });
}
/* Node lookup by path or name (any type) */
function findNodeByRef(ref, type) {
  let hit = null;
  const w = (arr) =>
    arr.some((x) => {
      if ((!type || x.type === type) && (x.path === ref || x.name === ref)) {
        hit = x;
        return true;
      }
      return x.children ? w(x.children) : false;
    });
  w(state.fileList);
  return hit;
}
/* JS sandbox API handed to "javascript" commands */
function makeBanApi() {
  return {
    toast: (m, t) => toast(String(m), t || "info"),
    insert: (text) => insertText(String(text)),
    getText: () => (state.editor ? state.editor.getValue() : ""),
    setText: (text) => {
      if (state.editor) state.editor.setValue(String(text));
    },
    getSelection: () => getEditorSelectedText(),
    activeFile: () => {
      const f = currentOpen();
      return f
        ? {
            id: f.id,
            name: f.name,
            path: f.path,
            language: f.language,
            content: f.content,
          }
        : null;
    },
    openFile: (n) => {
      const hit = findNodeByRef(n, "file");
      if (hit) {
        openNode(hit);
        return true;
      }
      return false;
    },
    files: () =>
      allFiles(state.fileList).map((f) => ({
        name: f.name,
        path: f.path,
        language: f.language,
      })),
    setting: (k, v) => {
      if (v === undefined) return state.settings[k];
      state.settings[k] = v;
      persistSettings();
      applyEditorSettings();
      applyTheme(state.settings.theme);
      renderSidebar();
    },
    theme: (id) => applyTheme(String(id)),
    terminal: {
      print: (m, cls) => {
        termLines(String(m), cls || "term-out");
        if (!state.terminalVisible) toggleTerminal();
      },
      clear: () => {
        termState.lines = [];
        renderTerm();
      },
      info: (m) => {
        termLines(String(m), "term-info");
        if (!state.terminalVisible) toggleTerminal();
      },
      error: (m) => {
        termLines(String(m), "term-error");
        if (!state.terminalVisible) toggleTerminal();
      },
      connect: (url) =>
        termConnectBridge(String(url || state.settings.terminalBridge || "")),
      disconnect: () => termDisconnectBridge(),
      send: (cmd) => termSendRemote(String(cmd || "")),
      isConnected: () => !!_termSession.connected,
      registerCommand: (name, def) => registerTerminalCommand(name, def),
      unregisterCommand: (name) => unregisterTerminalCommand(name),
    },
    runCommand: (id) => runExtCommandById(id),
    zen: () => toggleZen(),
    format: () => formatActiveDoc(),
    saveWorkspace: () => {
      if (fsMode()) syncProjectFromDisk(true);
      else saveWorkspace(true);
    },
    saveFile: () => ui.save(),
    saveAll: () => ui.saveAll(),
    openFolder: () => ui.openProjectFolder(),
    syncFolder: () => syncProjectFromDisk(true),
    state: () => ({
      activeFile: ui.activeFileName(),
      extensions: state.extensions.map((x) => x.name),
      theme: state.settings.theme,
      fsMode: state.fs.mode,
      folder: state.fs.rootName,
      terminalConnected: !!_termSession.connected,
    }),
  };
}
function findFileByPathOrName(n) {
  return findNodeByRef(n, "file");
}
function formatActiveDoc() {
  if (!state.editor) return toast("No file open", "info");
  const a = state.editor.getAction("editor.action.formatDocument");
  if (a) a.run();
  else toast("Formatting not available for this language", "info");
}

/* ---------- command registry ---------- */
const _extCommands = []; // {id,title,type,icon,action,arg}
const _extKeybinds = []; // {combo, handler}
function installCommands(ext) {
  const cmds = (ext.contributes && ext.contributes.commands) || [];
  cmds.forEach((c) =>
    _extCommands.push({
      id: c.id || uid(),
      title: c.title || c.id,
      type: c.action || "toast",
      icon: c.icon || "🧩",
      arg: c.arg,
      extension: ext.name,
    }),
  );
}
function installKeybindings(ext) {
  const kb = (ext.contributes && ext.contributes.keybindings) || [];
  kb.forEach((k) =>
    _extKeybinds.push({
      key: normKey(k.key),
      handler: () => runExtCommandById(k.command),
      label: k.title || k.command,
    }),
  );
}
function normKey(s) {
  return (s || "")
    .toLowerCase()
    .replace(/[\s-]+/g, "+")
    .replace(/control/g, "ctrl")
    .split("+")
    .map((x) => x.trim())
    .filter(Boolean)
    .join("+");
}
function runExtCommandById(id) {
  const c =
    _extCommands.find((x) => x.id === id) ||
    _extCommands.find((x) => x.title === id);
  if (c) runExtCommand(c);
}
function runExtCommand(c) {
  const A = c.arg;
  switch (c.type || "toast") {
    case "alert":
      appAlert(A ?? c.title);
      break;
    case "toast":
    case "message":
    case "notify":
      toast(A || c.title, c.tone || "info");
      break;
    case "terminal": {
      const msg =
        A && typeof A === "object" && A.text
          ? A.text
          : typeof A === "string"
            ? A
            : c.title;
      termLines(String(msg), "term-info");
      if (!state.terminalVisible) toggleTerminal();
      if (A && typeof A === "object" && A.connect)
        termConnectBridge(String(A.connect));
      if (A && typeof A === "object" && A.command && _termSession.connected)
        termSendRemote(String(A.command));
      break;
    }
    case "insert":
      insertAtCursor(A || "");
      break;
    case "open": {
      const n = findNode(state.fileList, c.arg)
        ? findNode(state.fileList, c.arg)
        : state.fileList
            .flatMap((g) => (g.type === "folder" ? g.children || [] : [g]))
            .find((f) => f.name === c.arg);
      if (n) openNode(n);
      else toast("File not found: " + c.arg, "error");
      break;
    }
    case "javascript":
    case "eval": {
      try {
        new Function("ban", String(A || ""))(makeBanApi());
      } catch (err) {
        toast("Extension script error: " + err.message, "error", 5000);
      }
      break;
    }
    case "setSetting": {
      if (A && typeof A === "object") {
        Object.entries(A).forEach(([k, v]) => {
          state.settings[k] = v;
        });
        persistSettings();
        applyEditorSettings();
        applyTheme(state.settings.theme);
        renderSidebar();
        toast("Settings updated", "success", 1500);
      }
      break;
    }
    case "openUrl":
      if (A) window.open(A, "_blank");
      break;
    case "copy":
      navigator.clipboard
        .writeText(String(A ?? ""))
        .then(() => toast("Copied", "success", 1300))
        .catch(() => {});
      break;
    case "theme":
      if (A) applyTheme(A);
      break;
    case "toggleTerminal":
      toggleTerminal();
      break;
    case "toggleSidebar":
      ui.toggleSidebar();
      break;
    case "zenMode":
      toggleZen();
      break;
    case "format":
      formatActiveDoc();
      break;
    case "newFile": {
      const nm = (A && A.name) || "untitled.txt";
      createFile(nm, (A && A.content) || "", null, null, false);
      break;
    }
    case "save":
      ui.save();
      break;
    case "multi":
      (Array.isArray(A) ? A : []).forEach((st) =>
        runExtCommand({
          type: st.action || st.type,
          arg: st.arg,
          title: st.title,
        }),
      );
      break;
    default:
      toast(c.title + " — " + (A || ""), "info");
  }
}

function rebuildKeybindings() {
  _extKeybinds.length = 0;
  state.extensions.forEach(installKeybindings);
}
function rebuildCommands() {
  _extCommands.length = 0;
  state.extensions.forEach(installCommands);
}

/* ---------- extensions ---------- */
const EXT_MANIFEST_TEMPLATE = `{
  "id": "my.extension",
  "name": "My Extension",
  "version": "1.0.0",
  "publisher": "you",
  "description": "What it does",
  "icon": "🧩",
  "activationEvents": ["onStartup"],
  "contributes": {
    "ui": { "accent": "#ff5f56", "radius": 10, "brandName": "Ban Code",
            "css": ".tab.active{color:#ffd166}", "hide": [] },
    "commands": [
      { "id": "my.hello", "title": "Say Hello", "action": "toast", "arg": "Hello!" },
      { "id": "my.js", "title": "Run Some JS", "action": "javascript",
        "arg": "ban.toast('Hi from JS! ' + ban.state().project)" },
      { "id": "my.multi", "title": "Do Several Things", "action": "multi",
        "arg": [ { "action": "toast", "arg": "Step 1" }, { "action": "insert", "arg": "// TODO" } ] }
    ],
    "themes": [
      { "id": "my.synth", "label": "Synthwave", "base": "vs-dark",
        "colors": { "editor.background": "#241b2f" },
        "chrome": { "accent": "#ff7edb", "sidebar": "#2a1f3d", "titlebar": "#1d1530" },
        "rules": [ { "token": "comment", "foreground": "#6a5c84", "fontStyle": "italic" } ] }
    ],
    "snippets": {
      "javascript": [ { "prefix": "log", "body": ["console.log($1);"], "description": "log" } ]
    },
    "terminalCommands": { "hello": { "description": "greets you", "output": "👋 Hello!" } },
    "statusBarItems": [ { "text": "⚡ Boost", "tooltip": "Say hi", "alignment": "right", "command": "my.hello" } ],
    "activityBarButtons": [ { "icon": "🌟", "label": "Star", "command": "my.hello" } ],
    "views": [ { "id": "my.panel", "title": "My Panel", "icon": "🗂", "html": "<b>Hello!</b>" } ],
    "menus": [
      { "menu": "file", "items": [ { "command": "my.hello", "title": "Say Hello" } ] },
      { "label": "My Tools", "items": [ { "command": "my.multi", "title": "Do Several Things" } ] }
    ],
    "languages": [ { "id": "python", "extensions": ["pyi"] } ],
    "fileIcons": { "log": "📜", "env": "🔐" },
    "keybindings": [ { "key": "Ctrl+Alt+H", "command": "my.hello" } ]
  }
}`;
function renderExtensions(body) {
  body.innerHTML =
    '<div class="dropzone" id="ext-drop"><b>Install Extension</b><br><span class="muted">Click to pick a .json extension, or drop one anywhere</span></div>' +
    '<button class="btn primary sm block" id="ext-install">Choose Extension JSON</button>' +
    '<div class="divider"></div>' +
    '<div class="sec-title">Installed (' +
    state.extensions.length +
    ")</div>" +
    '<div class="ext-grid" id="ext-installed"></div>' +
    '<div class="divider"></div>' +
    '<div class="sec-title">Manifest reference</div>' +
    '<div class="codeblock" id="ext-manifest"></div>';
  $("#ext-install").onclick = () => $("#install-ext-input").click();
  const dz = $("#ext-drop");
  dz.onclick = () => $("#install-ext-input").click();
  const list = $("#ext-installed");
  if (!state.extensions.length)
    list.innerHTML =
      '<div class="muted" style="text-align:center;padding:18px;font-size:12px">Nothing installed yet.<br>Install a .json extension to add commands, themes, snippets & more.</div>';
  else list.innerHTML = state.extensions.map(extCard).join("");
  $("#ext-manifest").textContent = EXT_MANIFEST_TEMPLATE;
  $$("#ext-installed .ext-uninstall").forEach(
    (b) => (b.onclick = () => uninstallExtension(b.getAttribute("data-id"))),
  );
  $$("#ext-installed [data-edit]").forEach(
    (b) => (b.onclick = () => viewExtension(b.getAttribute("data-edit"))),
  );
  updateExtCount();
}
function extCard(x) {
  const c = x.contributes || {};
  const chips = [];
  if (c.commands && c.commands.length)
    chips.push('<span class="chip">⌘ ' + c.commands.length + " cmd</span>");
  if (c.themes && c.themes.length)
    chips.push('<span class="chip">🎨 ' + c.themes.length + " theme</span>");
  if (c.snippets && Object.keys(c.snippets).length)
    chips.push(
      '<span class="chip">✂ ' +
        Object.values(c.snippets).reduce((a, b) => a + b.length, 0) +
        " snippets</span>",
    );
  if (c.terminalCommands && Object.keys(c.terminalCommands).length)
    chips.push(
      '<span class="chip">⌨ ' +
        Object.keys(c.terminalCommands).length +
        " term</span>",
    );
  if (c.keybindings && c.keybindings.length)
    chips.push('<span class="chip">🔧 ' + c.keybindings.length + " kbd</span>");
  if (c.ui) chips.push('<span class="chip">🖌 ui</span>');
  if (c.statusBarItems && c.statusBarItems.length)
    chips.push(
      '<span class="chip">📊 ' + c.statusBarItems.length + " sb</span>",
    );
  if (c.activityBarButtons && c.activityBarButtons.length)
    chips.push(
      '<span class="chip">📌 ' + c.activityBarButtons.length + " abtn</span>",
    );
  if (
    c.views &&
    (Array.isArray(c.views) ? c.views.length : Object.keys(c.views).length)
  )
    chips.push(
      '<span class="chip">🪟 ' +
        (Array.isArray(c.views)
          ? c.views.length
          : Object.keys(c.views).length) +
        " view</span>",
    );
  if (c.menus && c.menus.length)
    chips.push('<span class="chip">☰ ' + c.menus.length + " menu</span>");
  if (c.languages && c.languages.length)
    chips.push('<span class="chip">🌐 ' + c.languages.length + " lang</span>");
  if (!chips.length) chips.push('<span class="chip">contributes: -</span>');
  return (
    '<div class="ext-card"><div class="ext-top"><div class="ext-icon">' +
    esc(x.icon || "🧩") +
    '</div><div class="ext-info">' +
    '<div class="ext-name">' +
    esc(x.name) +
    ' <span class="ext-ver">v' +
    esc(x.version || "1.0.0") +
    "</span></div>" +
    '<div class="ext-pub">' +
    esc(x.publisher || "unknown") +
    "</div>" +
    '<div class="ext-desc">' +
    esc(x.description || "No description") +
    "</div></div></div>" +
    '<div class="ext-badges">' +
    chips.join("") +
    "</div>" +
    '<div class="ext-actions"><button class="btn sm" data-edit="' +
    x.id +
    '">👁 View</button><button class="btn sm danger ext-uninstall" data-id="' +
    x.id +
    '">🗑 Uninstall</button></div></div>'
  );
}
function updateExtCount() {
  $("#ext-count").textContent = "🧩 " + state.extensions.length + " ext";
  const w = $("#wfec");
  if (w) w.textContent = state.extensions.length;
}
function validateManifest(m) {
  if (!m || typeof m !== "object" || Array.isArray(m))
    return "must be a JSON object";
  if (!m.id || typeof m.id !== "string") return 'missing string "id"';
  if (!m.name || typeof m.name !== "string") return 'missing string "name"';
  const c = m.contributes || {};
  if (c.commands && !Array.isArray(c.commands))
    return '"commands" must be an array';
  if (c.themes && !Array.isArray(c.themes)) return '"themes" must be an array';
  if (c.snippets && typeof c.snippets !== "object")
    return '"snippets" must be an object';
  if (c.terminalCommands && typeof c.terminalCommands !== "object")
    return '"terminalCommands" must be an object';
  if (c.keybindings && !Array.isArray(c.keybindings))
    return '"keybindings" must be an array';
  if (c.ui && typeof c.ui !== "object") return '"ui" must be an object';
  if (c.statusBarItems && !Array.isArray(c.statusBarItems))
    return '"statusBarItems" must be an array';
  if (c.activityBarButtons && !Array.isArray(c.activityBarButtons))
    return '"activityBarButtons" must be an array';
  if (c.views && !(Array.isArray(c.views) || typeof c.views === "object"))
    return '"views" must be an array or object';
  if (c.menus && !Array.isArray(c.menus)) return '"menus" must be an array';
  if (c.languages && !Array.isArray(c.languages))
    return '"languages" must be an array';
  if (c.fileIcons && typeof c.fileIcons !== "object")
    return '"fileIcons" must be an object';
  if (c.settingsDefaults && typeof c.settingsDefaults !== "object")
    return '"settingsDefaults" must be an object';
  return null;
}
function installExtension(manifest, source) {
  const err = validateManifest(manifest);
  if (err) return toast("Invalid extension: " + err, "error", 5200);
  if (state.extensions.find((x) => x.id === manifest.id))
    return toast(
      'Extension "' + manifest.id + '" already installed. Uninstall first.',
      "error",
    );
  manifest.source = source;
  state.extensions.push(manifest);
  persist();
  if (state.monacoReady && manifest.contributes && manifest.contributes.themes)
    defineExtensionThemes(manifest.contributes.themes);
  rebuildExtensionRuntime();
  // one-time settings defaults from the extension
  const sd = manifest.contributes && manifest.contributes.settingsDefaults;
  if (sd && typeof sd === "object") {
    Object.assign(state.settings, sd);
    persistSettings();
    applyEditorSettings();
    applyTheme(state.settings.theme);
  }
  activateStartupExtensions();
  renderAll();
  toast('Installed "' + manifest.name + '"', "success");
  openExtensionsPanel();
}
function uninstallExtension(id) {
  const x = state.extensions.find((e) => e.id === id);
  if (!x) return;
  state.extensions = state.extensions.filter((e) => e.id !== id);
  persist();
  ((x.contributes && x.contributes.themes) || []).forEach((t) => {
    delete _themes[t.id];
  });
  if (
    state.settings.theme &&
    !themeList().find((t) => t.id === state.settings.theme)
  )
    state.settings.theme = "ban-dark";
  rebuildExtensionRuntime();
  renderAll();
  toast('Uninstalled "' + x.name + '"', "info");
}
function viewExtension(id) {
  const x = state.extensions.find((e) => e.id === id);
  if (!x) return;
  openModal(
    "<h2>🧩 " +
      esc(x.name) +
      "</h2><p>" +
      esc(x.description || "") +
      " · v" +
      esc(x.version || "") +
      " · by " +
      esc(x.publisher || "") +
      "</p><textarea readonly>" +
      esc(JSON.stringify(x, null, 2)) +
      '</textarea><div class="row"><button class="btn" onclick="ui.closeModal()">Close</button></div>',
  );
}
function showExtGuideModal() {
  openModal(
    '<h2>🧩 Extension Contribution Points</h2><p>Everything an extension .json file can contribute:</p><div class="codeblock">' +
      "ui                accent, bg, sidebar, titlebar, card, radius,\n                  fontFamily, brandName, logo, css, hide[]\n" +
      "commands          action: toast | alert | terminal | insert | open |\n                  javascript | copy | openUrl | theme | setSetting |\n                  toggleTerminal | toggleSidebar | zenMode | format |\n                  newFile | save | multi\n" +
      "themes            colors + rules + chrome (page colors)\n" +
      'snippets          { "language": [ {prefix, body[]} ] }\n' +
      'terminalCommands  { "cmd": "output" | {description, output} }\n' +
      "keybindings       [ {key, command} ]\n" +
      "statusBarItems    [ {text, tooltip, alignment, command} ]\n" +
      "activityBarButtons [ {icon, label, command | view} ]\n" +
      "views             [ {id, title, icon, html} ]   custom side panels\n" +
      'menus             [ {menu:"file|edit|view|help", items[]} ] or\n                  [ {label:"My Menu", items[]} ] for a new menu\n' +
      "languages         [ {id, extensions[]} ]\n" +
      'fileIcons         { "ext": "emoji" }\n' +
      "settingsDefaults  { fontSize:16, ... } applied on install\n" +
      'activationEvents ["onStartup"] + startupCommands [commandIds]\n\n' +
      "JS commands receive a `ban` API: toast, insert, getText, setText,\ngetSelection, activeFile, openFile, files, setting(k,v), theme,\nterminal, runCommand, zen, format, saveWorkspace, state</div>" +
      '<div class="row"><button class="btn" onclick="ui.closeModal()">Close</button></div>',
  );
}
function loadProjectData(t, fname) {
  if (!(t && t.files && Array.isArray(t.files))) return false;
  let fl = t.files;
  if (
    fl.length >= 1 &&
    fl[0].type === "folder" &&
    fl[0].name === (t.name || "project")
  )
    fl = fl[0].children || [];
  state.lazyImport = false;
  state.fileList = [
    {
      id: uid(),
      name: t.name || "project",
      type: "folder",
      isOpen: true,
      children: buildNodeTree(fl, t.name || "project"),
      path: t.name || "project",
    },
  ];
  state.projectJson = t;
  state.projectDirty = false;
  pushRecentProject(t.name || fname || "project");
  renderAll();
  toast('Loaded project "' + (t.name || fname || "project") + '"', "success");
  return true;
}
function installFromFile(file) {
  const reader = new FileReader();
  reader.onload = () => {
    try {
      const m = JSON.parse(reader.result);
      // smart detection: a project file ({files:[...]}) loads as a project instead of erroring
      if (loadProjectData(m, file.name)) return;
      installExtension(m, file.name);
    } catch (e) {
      toast("That JSON is not valid JSON: " + e.message, "error");
    }
  };
  reader.readAsText(file);
}
// drag & drop: handle files, folders, and .json extensions
