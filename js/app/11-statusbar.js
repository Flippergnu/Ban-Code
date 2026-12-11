/* === js/app/11-statusbar.js — Status bar: rendering, cursor state, completion setup === */

function setupCompletion() {
  monaco.languages.registerCompletionItemProvider("*", {
    provideCompletionItems(model, position) {
      const lang = model.getLanguageId();
      const sn = _snippets[lang] || [];
      const range = {
        startLineNumber: position.lineNumber,
        startColumn: position.column,
        endLineNumber: position.lineNumber,
        endColumn: position.column,
      };
      return {
        suggestions: sn.map((s) => ({
          label: s.prefix,
          kind: monaco.languages.CompletionItemKind.Snippet,
          insertText: s.body.join("\n"),
          detail: s.description || s.label,
          documentation: { value: s.body.join("\n") },
          insertTextRules:
            monaco.languages.CompletionItemInsertTextRule.InsertAsSnippet,
          range,
        })),
      };
    },
  });
}
function insertAtCursor(text) {
  const f = currentOpen();
  if (!f) return toast("Open a file first", "info");
  if (state.editor) {
    const sel = state.editor.getSelection();
    const p = state.editor.getPosition();
    const range =
      sel && !sel.isEmpty()
        ? sel
        : new monaco.Range(p.lineNumber, p.column, p.lineNumber, p.column);
    state.editor.executeEdits("extension", [{ range: range, text: text }]);
    state.editor.focus();
  }
}

/* ---------- status bar ---------- */
function countWords(c) {
  const t = (c || "").trim();
  return t ? t.split(/\s+/).length : 0;
}
function sbExtItem(i) {
  const cmd = i.command ? esc(i.command) : "";
  return (
    '<span class="sb" title="' +
    esc(i.tooltip) +
    '" ' +
    (cmd ? "onclick=\"runExtCommandById('" + cmd + "')\"" : "") +
    ">" +
    esc(i.text) +
    "</span>"
  );
}
function renderStatusbar() {
  const f = currentOpen();
  const projName = state.fileList.length ? esc(state.fileList[0].name) : "";
  const cur = state.cursor || { line: 1, col: 1, selChars: 0 };
  let left =
    (projName
      ? '<span class="sb sb-project" title="Workspace">' +
        projName +
        (fsMode() ? " (disk)" : "") +
        "</span>"
      : '<span class="sb" style="opacity:.6">No folder open</span>') +
    '<span class="sb sb-click" onclick="toggleTerminal()" title="Terminal">' +
    (_termSession.connected ? "bridge" : "local") +
    "</span>";
  _extStatusBarItems
    .filter((i) => i.alignment === "left")
    .forEach((i) => {
      left += sbExtItem(i);
    });
  $("#sb-left").innerHTML = left;
  let r = "";
  if (f) {
    r +=
      '<span class="sb">Ln ' +
      cur.line +
      ", Col " +
      cur.col +
      (cur.selChars ? " (" + cur.selChars + " selected)" : "") +
      "</span>";
    if (!f.binary && f.content && f.content.length < 100000)
      r +=
        '<span class="sb" title="words · characters">' +
        countWords(f.content) +
        "w · " +
        f.content.length +
        "c</span>";
    r +=
      '<span class="sb" onclick="ui.exec(\'cycleTab\')" title="Click to cycle indent">Spaces: ' +
      state.settings.tabSize +
      "</span>" +
      '<span class="sb">UTF-8</span>' +
      '<span class="sb" style="text-transform:uppercase">' +
      esc(f.language) +
      "</span>";
    if (f.modified) r += '<span class="sb">● Unsaved</span>';
  } else r = '<span class="sb">Ready</span>';
  _extStatusBarItems
    .filter((i) => i.alignment === "right")
    .forEach((i) => {
      r += sbExtItem(i);
    });
  r +=
    '<span class="sb sb-click" onclick="toggleTerminal()" title="Toggle Terminal">Terminal</span><span class="sb" id="sbver">Ban Code v' +
    APP_VERSION +
    "</span>";
  $("#sb-right").innerHTML = r;
}
function countLines(c) {
  return c ? c.split("\n").length : 1;
}

/* ---------- terminal ---------- */
