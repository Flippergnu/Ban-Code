/* === js/app/20-ui.js — Central `ui` DOM helper object === */

const ui = {
  async openProjectFolder() {
    await fsOpenProjectFolder();
  },
  async syncProject() {
    if (!fsMode()) {
      toast("No real folder is open. Use Open Project Folder.", "info");
      return;
    }
    await syncProjectFromDisk(true);
  },
  // legacy aliases kept for older extension calls
  newProject() {
    this.openProjectFolder();
  },
  loadProjectJson() {
    this.importLegacyProject();
  },
  importLegacyProject() {
    const input = $("#legacy-project-input");
    if (input) input.click();
    else toast("Legacy project importer is unavailable.", "error");
  },
  importFolder() {
    this.openProjectFolder();
  },
  saveProject() {
    this.exportZip();
  },

  newFileAt(parentId) {
    if (!state.fileList.length) {
      toast("Open a folder first", "info");
      return;
    }
    appPrompt(
      "New File",
      "untitled.txt",
      async (name) => {
        if (name && name.trim())
          await createFile(name.trim(), "", null, parentId);
      },
      "Example: index.html",
    );
  },
  newFile() {
    this.newFileAt((state.fileList[0] && state.fileList[0].id) || null);
  },
  newFolderAt(parentId) {
    if (!state.fileList.length) {
      toast("Open a folder first", "info");
      return;
    }
    appPrompt("New Folder", "new-folder", async (name) => {
      if (name && name.trim()) await createFolder(name.trim(), parentId);
    });
  },
  newFolder() {
    this.newFolderAt((state.fileList[0] && state.fileList[0].id) || null);
  },
  installExtension() {
    $("#install-ext-input").click();
  },
  importFilesInto() {
    if (!state.fileList.length) {
      toast("Open a folder first", "info");
      return;
    }
    $("#import-files-input").click();
  },
  importFolderInto() {
    if (!state.fileList.length) {
      toast("Open a folder first", "info");
      return;
    }
    $("#import-folder-into-input").click();
  },
  importFilesAt(folderId) {
    $("#import-files-input").setAttribute("data-target-folder", folderId);
    $("#import-files-input").click();
  },
  importFolderAt(folderId) {
    $("#import-folder-into-input").setAttribute("data-target-folder", folderId);
    $("#import-folder-into-input").click();
  },

  save() {
    const f = currentOpen();
    if (!f) return toast("No file open", "info");
    const doSave = async () => {
      let content = f.content;
      if (state.settings.trimTrailingWhitespace && !f.binary) {
        content = content
          .split("\n")
          .map((l) => l.replace(/[ \t]+$/, ""))
          .join("\n");
        f.content = content;
        if (state.editor && state.editor.getValue() !== content) {
          const pos = state.editor.getPosition();
          state.editor.setValue(content);
          if (pos) state.editor.setPosition(pos);
        }
      }
      if (fsMode()) {
        await saveFileById(f.id);
      } else {
        download(f.name, content);
        f.modified = false;
        renderTabs();
        renderStatusbar();
        toast("Saved " + f.name, "success");
      }
      const node = findNode(state.fileList, f.id);
      if (node) {
        node.content = f.content;
      }
    };
    if (state.settings.formatOnSave && state.editor && !f.binary) {
      const a = state.editor.getAction("editor.action.formatDocument");
      if (a) {
        a.run()
          .then(() => {
            setTimeout(() => {
              doSave();
            }, 120);
          })
          .catch(() => doSave());
        return;
      }
    }
    doSave();
  },
  async saveAll() {
    await saveAllOpenFiles();
  },
  saveAs() {
    const f = currentOpen();
    if (!f) return toast("No file open", "info");
    appPrompt("Save As", f.name, (n) => {
      if (n && n.trim()) {
        download(n.trim(), f.content);
        toast("Downloaded as " + n, "success");
      }
    });
  },
  closeActive() {
    if (state.activeFileId) closeFile(state.activeFileId);
  },
  closeAll() {
    state.openFiles.slice().forEach((f) => closeFile(f.id));
    toast("Closed all editors", "info");
  },
  toggleSidebar() {
    state.sidebarVisible = !state.sidebarVisible;
    renderSidebar();
  },
  activate(v) {
    state.activityView = v;
    state.sidebarVisible = true;
    renderActivityBar();
    renderSidebar();
  },
  showPalette(m) {
    openPalette(m);
  },
  showWelcome() {
    state.openFiles.slice().forEach((f) => closeFile(f.id));
    renderEditor();
  },

  connectTerminal() {
    const def = state.settings.terminalBridge || "ws://localhost:8765";
    appPrompt(
      "Connect Terminal Bridge",
      "",
      async (url) => {
        if (!url || !url.trim()) return;
        state.settings.terminalBridge = url.trim();
        persistSettings();
        if (!state.terminalVisible) toggleTerminal();
        const cwd = state.settings.terminalCwd || "";
        if (!cwd) {
          appPrompt(
            "Project working directory (optional)",
            "",
            (dir) => {
              if (dir && dir.trim()) {
                state.settings.terminalCwd = dir.trim();
                persistSettings();
                termConnectBridge(url.trim(), dir.trim());
              } else {
                termConnectBridge(url.trim(), "");
              }
            },
            "Example: C:\\Users\\Admin\\Downloads\\Ban-Code-main (browser cannot auto-detect full local path)",
          );
        } else {
          termConnectBridge(url.trim(), cwd);
        }
      },
      "WebSocket URL, e.g. ws://localhost:8765 (bridge runs on your computer and can run ssh)",
    );
    setTimeout(() => {
      const inp = document.getElementById("ban-dialog-input");
      if (inp && !inp.value) inp.value = def;
    }, 30);
  },
  disconnectTerminal() {
    termDisconnectBridge();
  },
  showShortcuts() {
    openModal(
      '<h2>Keyboard Shortcuts</h2><p>Common shortcuts you can use.</p><div class="codeblock">' +
        "Ctrl+O       Open Folder\nCtrl+S       Save File\nCtrl+Shift+S Save All\nCtrl+W       Close Editor\n" +
        "Ctrl+`       Terminal\nCtrl+B       Sidebar\n" +
        "Ctrl+Shift+P Command Palette\nCtrl+P       Quick Open\n" +
        "Ctrl+Shift+F Search\nCtrl+Shift+X Extensions\n" +
        "Ctrl+,       Settings\nCtrl+= / Ctrl+- Zoom\n" +
        "Ctrl+Alt+Z   Zen Mode (Esc exits)\nShift+Alt+F  Format Document\n" +
        "Middle-click tab: close · Right-click tab: tab menu\n" +
        'Tip: Use the File menu or Command Palette for import actions.</div><div class="row"><button class="btn" onclick="ui.closeModal()">Close</button></div>',
    );
  },
  about() {
    toast("Ban Code v" + APP_VERSION, "info");
    openModal(
      "<h2>Ban Code v" +
        APP_VERSION +
        '</h2><p>A lightweight, extension-powered code editor that runs in the browser.<br>Extensions are plain .json files - they can add commands, themes, snippets, keybindings, file icons, CSS, JavaScript hooks and more.</p><p class="muted" style="margin-top:12px">No build step. No tracking.</p><div class="row" style="margin-top:16px"><button class="btn" onclick="ui.closeModal()">Close</button></div>',
    );
  },
  exec(a) {
    if (a === "undo" && state.editor) state.editor.trigger("", "undo");
    if (a === "redo" && state.editor) state.editor.trigger("", "redo");
    if (a === "find" && state.editor) state.editor.trigger("", "actions.find");
    if (a === "replace" && state.editor)
      state.editor.trigger("", "editor.action.startFindReplaceAction");
    if (a === "cycleTab") {
      const sizes = [2, 4, 8];
      const i = Math.max(0, sizes.indexOf(state.settings.tabSize));
      state.settings.tabSize = sizes[(i + 1) % sizes.length];
      persistSettings();
      applyEditorSettings();
      renderStatusbar();
    }
  },
  zoom(d) {
    const n = Math.max(8, Math.min(40, (state.settings.fontSize || 14) + d));
    state.settings.fontSize = n;
    persistSettings();
    applyEditorSettings();
    renderStatusbar();
    const fontInput = $("#st-font");
    if (fontInput) fontInput.value = n;
  },
  resetZoom() {
    state.settings.fontSize = 14;
    persistSettings();
    applyEditorSettings();
    renderStatusbar();
    const fontInput = $("#st-font");
    if (fontInput) fontInput.value = 14;
  },
  resetSettings() {
    resetSettings();
  },
  closeModal() {
    _modalLocked = false;
    closeModal();
  },
  goToLine() {
    const f = currentOpen();
    if (!f || !state.editor) {
      toast("Open a file first", "info");
      return;
    }
    appPrompt(
      "Go to Line",
      "1",
      (v) => {
        const n = parseInt(String(v || "").trim(), 10);
        if (!n || n < 1) return;
        jumpToLine(n);
      },
      "Enter a line number",
    );
  },
  toggleFormatOnSave() {
    state.settings.formatOnSave = !state.settings.formatOnSave;
    persistSettings();
    renderSidebar();
    toast(
      "Format on save: " + (state.settings.formatOnSave ? "On" : "Off"),
      "info",
      1600,
    );
  },
  clearAllData() {
    appConfirm(
      "Delete ALL data?",
      (ok) => {
        if (!ok) return;
        state.fileList = [];
        state.openFiles = [];
        state.activeFileId = null;
        state.projectDirty = false;
        state.extensions = [];
        state.lazyImport = false;
        state.settings = Object.assign({}, DEFAULT_SETTINGS);
        if (state.editor) {
          state.editor.dispose();
          state.editor = null;
        }
        try {
          const keys = [];
          for (let i = 0; i < localStorage.length; i++) {
            const k = localStorage.key(i);
            if (k.startsWith("ban.")) keys.push(k);
          }
          keys.forEach((k) => localStorage.removeItem(k));
        } catch (e) {}
        rebuildExtensionRuntime();
        renderAll();
        applyTheme("ban-dark");
        toast("All data cleared — starting fresh", "success");
      },
      "This will remove all extensions, the workspace, and settings from browser storage. This cannot be undone.",
    );
  },
  exportZip() {
    exportZip();
  },
};
