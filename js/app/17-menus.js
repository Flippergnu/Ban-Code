/* === js/app/17-menus.js — Menu bar: build/close menus (plus legacy rebuild aliases) === */

const rebuildMenus = buildMenus;
const rebuildPalette = () => {};
let _openMenu = null;
function buildMenus() {
  const menus = [
    {
      id: "file",
      label: "File",
      items: [
        ["Open Project Folder...", "Ctrl+O", "", () => ui.openProjectFolder()],
        ["Import Legacy Ban Code Project...", "", "", () => ui.importLegacyProject()],
        ["Sync Folder", "", "", () => ui.syncProject()],
        ["SEP"],
        ["New File", "", "", () => ui.newFile()],
        ["New Folder", "", "", () => ui.newFolder()],
        ["Add Files to Project...", "", "", () => ui.importFilesInto()],
        ["Add Folder to Project...", "", "", () => ui.importFolderInto()],
        ["SEP"],
        ["Install Extension...", "", "", () => ui.installExtension()],
        ["SEP"],
        ["Save File", "Ctrl+S", "", () => ui.save()],
        ["Save All", "", "", () => ui.saveAll()],
        ["Export as ZIP", "", "", () => ui.exportZip()],
        ["SEP"],
        ["Close Editor", "Ctrl+W", "", () => ui.closeActive()],
        ["Close All", "", "", () => ui.closeAll()],
      ],
    },
    {
      id: "edit",
      label: "Edit",
      items: [
        ["Command Palette...", "Ctrl+Shift+P", "", () => ui.showPalette("cmd")],
        ["Quick Open File", "Ctrl+P", "", () => ui.showPalette("files")],
        ["SEP"],
        ["Undo", "Ctrl+Z", "", () => ui.exec("undo")],
        ["Redo", "Ctrl+Y", "", () => ui.exec("redo")],
        ["SEP"],
        ["Find", "Ctrl+F", "", () => ui.exec("find")],
        ["Replace", "Ctrl+H", "", () => ui.exec("replace")],
        ["Format Document", "Shift+Alt+F", "", () => formatActiveDoc()],
        ["Go to Line...", "Ctrl+G", "", () => ui.goToLine()],
      ],
    },
    {
      id: "view",
      label: "View",
      items: [
        ["Toggle Sidebar", "Ctrl+B", "", () => ui.toggleSidebar()],
        ["Toggle Terminal", "Ctrl+`", "", () => toggleTerminal()],
        ["Toggle Zen Mode", "Ctrl+Alt+Z", "", () => toggleZen()],
        ["Toggle HTML Preview", "", "", () => toggleHtmlPreview()],
        ["SEP"],
        ["Explorer", "Ctrl+Shift+E", "", () => ui.activate("explorer")],
        ["Search", "Ctrl+Shift+F", "", () => ui.activate("search")],
        ["Extensions", "Ctrl+Shift+X", "", () => ui.activate("extensions")],
        ["Settings", "Ctrl+,", "", () => ui.activate("settings")],
        ["SEP"],
        ["Zoom In", "Ctrl+=", "", () => ui.zoom(1)],
        ["Zoom Out", "Ctrl+-", "", () => ui.zoom(-1)],
        ["Reset Zoom", "Ctrl+0", "", () => ui.resetZoom()],
      ],
    },
    {
      id: "help",
      label: "Help",
      items: [
        ["Welcome", "", "", () => ui.showWelcome()],
        ["Keyboard Shortcuts", "", "", () => ui.showShortcuts()],
        ["Extension Guide", "", "", () => showExtGuideModal()],
        ["About Ban Code", "", "", () => ui.about()],
        ["SEP"],
        [
          "Documentation (VS Code)",
          "",
          "",
          () => window.open("https://code.visualstudio.com/docs", "_blank"),
        ],
      ],
    },
  ];
  // extension-contributed menu items: merge into built-in menus or create new top-level menus
  _extMenuDefs.forEach((def) => {
    const mapped = def.items.map((mi) => [
      mi.title || mi.command || "Item",
      "",
      mi.icon || "🧩",
      () => runExtCommandById(mi.command),
    ]);
    if (def.target) {
      const t = menus.find((m) => m.id === def.target);
      if (t) {
        if (
          t.items[t.items.length - 1] &&
          t.items[t.items.length - 1][0] !== "SEP"
        )
          t.items.push(["SEP"]);
        t.items.push(...mapped);
        return;
      }
    }
    menus.push({
      id: "extmenu-" + (def.label || uid()),
      label: def.label || "More",
      items: mapped,
    });
  });
  // inject extension commands into a "Commands" menu
  if (_extCommands.length) {
    menus.push({
      id: "ext",
      label: "Commands",
      items: _extCommands.map((c) => [
        c.title,
        "",
        c.icon || "🧩",
        () => runExtCommand(c),
      ]),
    });
  }
  const bar = $("#menubar");
  bar.innerHTML = menus
    .map((m) => '<button data-m="' + m.id + '">' + m.label + "</button>")
    .join("");
  $$("#menubar>button").forEach(
    (b) =>
      (b.onclick = () => {
        if (_openMenu === b.getAttribute("data-m")) {
          closeMenus();
          return;
        }
        closeMenus();
        _openMenu = b.getAttribute("data-m");
        const m = menus.find((x) => x.id === _openMenu);
        b.classList.add("open");
        const dd = document.createElement("div");
        dd.className = "dropdown";
        dd.innerHTML = m.items
          .map((it) => {
            if (it[0] === "SEP") return '<div class="menu-sep"></div>';
            return (
              '<button class="menu-item" data-idx="' +
              m.items.indexOf(it) +
              '" data-mid="' +
              m.id +
              '"><span class="ic">' +
              it[2] +
              '</span><span class="label">' +
              it[0] +
              '</span><span class="kbd">' +
              esc(it[1] || "") +
              "</span></button>"
            );
          })
          .join("");
        b.appendChild(dd);
        $$(".menu-item", dd).forEach(
          (mi) =>
            (mi.onclick = () => {
              const mm = menus.find(
                (x) => x.id === mi.getAttribute("data-mid"),
              );
              mm.items[+mi.getAttribute("data-idx")][3]();
              closeMenus();
            }),
        );
      }),
  );
  document.addEventListener("click", (e) => {
    if (!e.target.closest("#menubar")) closeMenus();
  });
}
function closeMenus() {
  _openMenu = null;
  $$("#menubar .open").forEach((x) => {
    x.classList.remove("open");
    $$(".dropdown", x).forEach((d) => d.remove());
  });
}

/* ---------- command palette / quick open ---------- */
