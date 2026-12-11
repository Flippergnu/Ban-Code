/* === js/app/16-settings.js — Settings panel UI and reset === */

function renderSettings(body) {
  const s = state.settings;
  const setRow = (id, label, desc, control) =>
    '<div class="set-row"><div><div class="lbl">' +
    label +
    '</div><div class="desc">' +
    desc +
    "</div></div>" +
    control +
    "</div>";
  body.innerHTML =
    '<div class="sec-title">Editor</div>' +
    setRow(
      "theme",
      "Color Theme",
      "Applied live",
      '<select id="st-theme">' +
        themeList()
          .map(
            (t) =>
              '<option value="' +
              t.id +
              '" ' +
              (s.theme === t.id ? "selected" : "") +
              ">" +
              esc(t.label) +
              "</option>",
          )
          .join("") +
        "</select>",
    ) +
    setRow(
      "fontSize",
      "Font Size",
      "px",
      '<input type="number" id="st-font" min="8" max="40" value="' +
        s.fontSize +
        '" style="width:60px">',
    ) +
    setRow(
      "tabSize",
      "Tab Size",
      "spaces per tab",
      '<input type="number" id="st-tab" min="1" max="8" value="' +
        s.tabSize +
        '" style="width:60px">',
    ) +
    setRow(
      "lineHeight",
      "Line Height",
      "px (0 = auto)",
      '<input type="number" id="st-lh" min="0" max="48" value="' +
        (s.lineHeight || 0) +
        '" style="width:60px">',
    ) +
    setRow(
      "wordWrap",
      "Word Wrap",
      "wrap at viewport",
      '<span class="switch ' +
        (s.wordWrap ? "on" : "") +
        '" id="st-wrap"></span>',
    ) +
    setRow(
      "minimap",
      "Minimap",
      "show minimap",
      '<span class="switch ' +
        (s.minimap ? "on" : "") +
        '" id="st-mini"></span>',
    ) +
    setRow(
      "lineNumbers",
      "Line Numbers",
      "show line numbers",
      '<span class="switch ' +
        (s.lineNumbers ? "on" : "") +
        '" id="st-line"></span>',
    ) +
    setRow(
      "bracketPairColorization",
      "Bracket Color",
      "colorize pairs",
      '<span class="switch ' +
        (s.bracketPairColorization ? "on" : "") +
        '" id="st-brk"></span>',
    ) +
    setRow(
      "ligatures",
      "Font Ligatures",
      "=> !== etc. join up",
      '<span class="switch ' +
        (s.ligatures ? "on" : "") +
        '" id="st-lig"></span>',
    ) +
    setRow(
      "indentGuides",
      "Indent Guides",
      "vertical indent lines",
      '<span class="switch ' +
        (s.indentGuides ? "on" : "") +
        '" id="st-ind"></span>',
    ) +
    setRow(
      "stickyScroll",
      "Sticky Scroll",
      "pin scope headers at top",
      '<span class="switch ' +
        (s.stickyScroll ? "on" : "") +
        '" id="st-sticky"></span>',
    ) +
    setRow(
      "smoothCaret",
      "Smooth Caret",
      "animated cursor movement",
      '<span class="switch ' +
        (s.smoothCaret ? "on" : "") +
        '" id="st-caret"></span>',
    ) +
    setRow(
      "cursorBlinking",
      "Cursor Blink",
      "style",
      '<select id="st-cur"><option ' +
        (s.cursorBlinking === "blink" ? "selected" : "") +
        ">blink</option><option " +
        (s.cursorBlinking === "smooth" ? "selected" : "") +
        ">smooth</option><option " +
        (s.cursorBlinking === "phase" ? "selected" : "") +
        ">phase</option><option " +
        (s.cursorBlinking === "solid" ? "selected" : "") +
        ">solid</option></select>",
    ) +
    setRow(
      "renderWhitespace",
      "Render Whitespace",
      "what whitespace to show",
      '<select id="st-rws">' +
        ["none", "boundary", "selection", "all"]
          .map(
            (w) =>
              "<option " +
              (s.renderWhitespace === w ? "selected" : "") +
              ">" +
              w +
              "</option>",
          )
          .join("") +
        "</select>",
    ) +
    setRow(
      "formatOnSave",
      "Format on Save",
      "format document when saving",
      '<span class="switch ' +
        (s.formatOnSave ? "on" : "") +
        '" id="st-fos"></span>',
    ) +
    setRow(
      "trimTrailingWhitespace",
      "Trim Trailing Space",
      "remove trailing spaces on save",
      '<span class="switch ' +
        (s.trimTrailingWhitespace ? "on" : "") +
        '" id="st-trim"></span>',
    ) +
    '<div class="divider"></div><div class="sec-title">Workspace</div>' +
    setRow(
      "autoSave",
      "Auto-save Workspace",
      "continuously save to browser storage",
      '<span class="switch ' +
        (s.autoSave ? "on" : "") +
        '" id="st-auto"></span>',
    ) +
    setRow(
      "restoreSession",
      "Restore on Start",
      "reopen last workspace after reload",
      '<span class="switch ' +
        (s.restoreSession ? "on" : "") +
        '" id="st-restore"></span>',
    ) +
    '<div class="divider"></div><div class="sec-title">Terminal</div>' +
    setRow(
      "termbridge-row",
      "Terminal Bridge URL",
      "Local WebSocket bridge for real shell/SSH (e.g. ws://localhost:8765)",
      '<input type="text" id="st-termbridge" value="' +
        esc(s.terminalBridge || "") +
        '" placeholder="ws://localhost:8765" style="width:220px">',
    ) +
    setRow(
      "termcwd-row",
      "Terminal Working Directory",
      "Local folder to cd into after connect (browser cannot auto-detect full path)",
      '<input type="text" id="st-termcwd" value="' +
        esc(s.terminalCwd || "") +
        '" placeholder="C:\\path\\to\\project" style="width:260px">',
    ) +
    '<div style="font-size:12px;color:var(--muted);line-height:1.7;margin:4px 0 8px">SSH: connect a local bridge, then run <code style="background:var(--card);padding:1px 5px;border-radius:4px">ssh user@host</code>. Extensions can use <code style="background:var(--card);padding:1px 5px;border-radius:4px">ban.terminal</code>. On connect, Ban Code sends <code style="background:var(--card);padding:1px 5px;border-radius:4px">Set-Location</code> for the working directory.</div>' +
    '<div class="divider"></div><div class="sec-title">Reset</div><button class="btn sm block" onclick="ui.resetSettings()">Reset to defaults</button>' +
    '<div class="divider"></div><div class="sec-title">Data</div><button class="btn sm block danger" onclick="ui.clearAllData()">Clear All Data</button>';
  $("#st-theme").onchange = (e) => {
    s.theme = e.target.value;
    persistSettings();
    applyTheme(s.theme);
  };
  const fontEl = $("#st-font");
  fontEl.oninput = (e) => {
    const v = parseInt(e.target.value);
    if (v >= 8 && v <= 40) {
      s.fontSize = v;
      persistSettings();
      applyEditorSettings();
    }
  };
  fontEl.onchange = (e) => {
    s.fontSize = parseInt(e.target.value) || 14;
    persistSettings();
    applyEditorSettings();
    renderStatusbar();
  };
  const tabEl = $("#st-tab");
  tabEl.oninput = (e) => {
    const v = parseInt(e.target.value);
    if (v >= 1 && v <= 8) {
      s.tabSize = v;
      persistSettings();
      applyEditorSettings();
    }
  };
  tabEl.onchange = (e) => {
    s.tabSize = parseInt(e.target.value) || 2;
    persistSettings();
    applyEditorSettings();
    renderStatusbar();
  };
  const lhEl = $("#st-lh");
  lhEl.onchange = (e) => {
    const v = parseInt(e.target.value);
    s.lineHeight = v >= 0 && v <= 48 ? v : 0;
    persistSettings();
    applyEditorSettings();
  };
  sw("#st-wrap", (v) => {
    s.wordWrap = v;
    persistSettings();
    applyEditorSettings();
  });
  sw("#st-mini", (v) => {
    s.minimap = v;
    persistSettings();
    applyEditorSettings();
  });
  sw("#st-line", (v) => {
    s.lineNumbers = v;
    persistSettings();
    applyEditorSettings();
  });
  sw("#st-brk", (v) => {
    s.bracketPairColorization = v;
    persistSettings();
    applyEditorSettings();
  });
  sw("#st-lig", (v) => {
    s.ligatures = v;
    persistSettings();
    applyEditorSettings();
  });
  sw("#st-ind", (v) => {
    s.indentGuides = v;
    persistSettings();
    applyEditorSettings();
  });
  sw("#st-sticky", (v) => {
    s.stickyScroll = v;
    persistSettings();
    applyEditorSettings();
  });
  sw("#st-caret", (v) => {
    s.smoothCaret = v;
    persistSettings();
    applyEditorSettings();
  });
  $("#st-cur").onchange = (e) => {
    s.cursorBlinking = e.target.value;
    persistSettings();
    applyEditorSettings();
  };
  $("#st-rws").onchange = (e) => {
    s.renderWhitespace = e.target.value;
    persistSettings();
    applyEditorSettings();
  };
  const tb = $("#st-termbridge");
  if (tb) {
    tb.onchange = (e) => {
      s.terminalBridge = e.target.value.trim();
      persistSettings();
    };
  }
  const tcwd = $("#st-termcwd");
  if (tcwd) {
    tcwd.onchange = (e) => {
      s.terminalCwd = e.target.value.trim();
      persistSettings();
    };
  }
  sw("#st-fos", (v) => {
    s.formatOnSave = v;
    persistSettings();
  });
  sw("#st-trim", (v) => {
    s.trimTrailingWhitespace = v;
    persistSettings();
  });
  sw("#st-auto", (v) => {
    s.autoSave = v;
    persistSettings();
    if (v) {
      saveWorkspace(true);
      toast("Workspace saved", "success", 1400);
    }
  });
  sw("#st-restore", (v) => {
    s.restoreSession = v;
    persistSettings();
  });
}
function resetSettings() {
  state.settings = Object.assign({}, DEFAULT_SETTINGS);
  persistSettings();
  applyTheme("ban-dark");
  applyEditorSettings();
  if (document.body.classList.contains("zen"))
    document.body.classList.remove("zen");
  renderSidebar();
  renderStatusbar();
  toast("Settings reset to defaults", "success");
}

/* ---------- menus ---------- */
