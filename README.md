# Ban-Code
A VS Code Remake in HTML

Website at https://202011.my.canva.site/ban-code-editor

# 🚫 Ban Code v4.0 — Reorganized

A complete, self-contained code editor that runs from a **single `index.html`** file.
App-like workspace with a file explorer, Monaco-powered editing, terminal, command palette,
search, themes, settings — **plus a powerful extension system driven by plain `.json` files**.

No build step. Just open `index.html` in a browser (internet needed on first load for Monaco).

---

## ✨ What's new in v4.0

### Extensions can now restyle & extend everything 🎨
- **`ui`** — change accent color, background, sidebar, titlebar, corner radius, fonts,
  brand name/logo, inject custom CSS, or hide UI parts.
- **Themes with `chrome`** — contributed themes now paint *the whole page*, not just the editor.
- **`statusBarItems`** — add clickable items to the status bar.
- **`activityBarButtons`** — add buttons to the activity bar.
- **`views`** — custom sidebar panels with your own HTML.
- **`menus`** — contribute items into File/Edit/View/Help **or create brand-new top-level menus**.
- **`languages` & `fileIcons`** — register extensions → languages and custom file icons.
- **JavaScript commands** — `"action": "javascript"` runs code with a full `ban` API
  (read/replace text & selection, switch themes, open files, tweak settings…).
- **Multi-step commands** (`multi`), `setSetting`, `copy`, `openUrl`, `theme`, `zenMode`,
  `format`, `newFile`, `save`.
- **Startup activation** — run commands automatically when the editor boots.

### Editor features
- 📁 **Folder-first projects** — edit real files and folders directly on disk. Modern projects do not use a JSON workspace format.
- 🧘 **Zen mode** (`Ctrl+Alt+Z`, Esc exits).
- 🖱️ Tab middle-click close, right-click tab menu (close others / copy path…).
- 🔍 Search results now **jump to the exact line** and highlight the match.
- 🧠 Fuzzy matching in Command Palette & Quick Open.
- ⌨️ Richer terminal: `cat`, `touch`, `mkdir`, `rm`, `open`, `wc`, `grep`, `history`, and more.
- New editor settings: font ligatures, line height, indent guides, sticky scroll,
  smooth caret, whitespace rendering, cursor blink styles.
- Smarter status bar: Ln/Col + selection size + word/char count.
- Smart drag-and-drop: dropping an extension `.json` installs it; dropping a folder imports its files.

### 🖼️ Media viewers & HTML live preview
- **Images** (`png jpg jpeg gif webp bmp ico cur avif`) open in a viewer — plus natural size info.
- **Audio** (`mp3 wav ogg m4a flac aac opus`…) and **video** (`mp4 webm mov mkv`…)
  get native playback controls right in the editor area.
- **HTML files** show a Code / Preview split bar: edit in Monaco or flip to a
  sandboxed **live preview** that refreshes as you type. `↗ Browser` opens the page in a real tab.
  Toggle via **View → Toggle HTML Preview**, the Command Palette, or right-click an `.html` file.
- Media files are handled as regular files on disk (SVG stays editable text), and search/word-count skip binary media automatically.

### Theme layering (fixed)
- Switching from an extension theme back to a **built-in theme now applies fully**:
  every inline CSS variable is wiped on each switch, so no colors leak between themes.
- Extension `ui` **color** contributions only overlay when a *contributed* theme is active —
  picking Ban Dark / Ban Light / High Contrast always looks like the real built-in theme.
  Non-color reskinning (radius, fonts, brand, custom CSS) still applies everywhere.

---

## 📦 Migrating legacy Ban Code projects

Modern Ban Code projects are ordinary folders on your computer. The editor no longer
creates or saves project-workspace JSON files.

To migrate an older Ban Code `.json` project:
1. Choose **File → Import Legacy Ban Code Project...**.
2. Select the old Ban Code project JSON file.
3. Confirm the conversion and choose a parent folder.
4. Ban Code creates a normal project folder and writes the legacy files into it.
5. The converted project opens in folder mode. Edit, create, rename, and organize files
   normally; changes are saved to disk.

The original JSON file is left untouched. This is a one-way migration tool.
JSON extension manifests remain supported because they are extension packages,
not project storage.

## 🧩 The extension system

Extensions are **plain `.json` files**. Install via the Extensions panel (🧩) or drag onto the window.

### Contribution points

| Contribution          | What it does                                                                     |
|-----------------------|----------------------------------------------------------------------------------|
| `commands`            | Runnable commands shown in palette/menus — actions: `toast`, `alert`, `terminal`, `insert`, `open`, `javascript`, `multi`, `setSetting`, `copy`, `openUrl`, `theme`, `toggleTerminal`, `toggleSidebar`, `zenMode`, `format`, `newFile`, `save` |
| `ui`                  | Live UI theming: `accent`, `bg`, `sidebar`, `titlebar`, `card`, `radius`, `fontFamily`, `brandName`, `logo`, `css`, `hide[]` — color keys overlay when a contributed theme is active; radius/fonts/css/brand apply always |
| `themes`              | Color themes with Monaco `colors`/`rules` **plus `chrome` page colors**            |
| `snippets`            | Autocomplete snippets per language                                                |
| `terminalCommands`    | Terminal commands: `"cmd": "output"` or `{description, output}`                   |
| `keybindings`         | Keyboard shortcuts bound to commands                                              |
| `statusBarItems`      | `{text, tooltip, alignment, command}` items in the status bar                     |
| `activityBarButtons`  | `{icon, label, command \| view}` buttons in the activity bar                      |
| `views`               | Custom sidebar panels: `{id, title, icon, html}`                                  |
| `menus`               | `{menu:"file\|edit\|view\|help", items[]}` merge into built-ins; `{label, items[]}` creates a new menu |
| `languages`           | Map file extensions to languages                                                  |
| `fileIcons`           | Custom icons per file extension                                                   |
| `settingsDefaults`    | Settings applied when the extension is installed                                  |
| `activationEvents` + `startupCommands` | Run commands at startup                                          |

### The `ban` JavaScript API (for `javascript` commands)

```js
ban.toast(msg)           ban.insert(text)        ban.getText()      ban.setText(t)
ban.getSelection()       ban.activeFile()        ban.openFile(name) ban.files()
ban.setting(key[, val])  ban.theme(id)           ban.terminal(msg)  ban.runCommand(id)
ban.zen()                ban.format()            ban.saveWorkspace() ban.state()
```

### Minimal example

```json
{
  "id": "my.hello",
  "name": "My Extension",
  "version": "1.0.0",
  "publisher": "you",
  "description": "Says hello.",
  "icon": "👋",
  "contributes": {
    "ui": { "accent": "#ff5f56", "radius": 10 },
    "commands": [
      { "id": "my.hello", "title": "Say Hello", "action": "toast", "arg": "Hello!" },
      { "id": "my.js", "title": "Hi from JS", "action": "javascript", "arg": "ban.toast('Hi!')" }
    ],
    "statusBarItems": [
      { "text": "👋 Hi", "alignment": "right", "command": "my.hello" }
    ],
    "keybindings": [
      { "key": "Ctrl+Alt+H", "command": "my.hello", "title": "Say Hello" }
    ]
  }
}
```

> There's a full reference inside the app: **Help → Extension Guide**, plus a live
> manifest template in the Extensions panel.

### Try the included samples (`extensions/` folder)

| File                       | Adds                                                                          |
| -------------------------- | ----------------------------------------------------------------------------- |
| `ui-studio.json`           | Full UI reskin + Synthwave chrome theme, side panel, status bar & activity bar items, custom menu, JS commands |
| `productivity-pack.json`   | Snippets, text transforms, timestamps, extra languages/icons, terminal helpers |
| `console-snippets.json`    | JS/TS snippets + commands + terminal commands                                  |
| `git-tools.json`           | Git commands + a `Ctrl+Shift+G` keybinding                                     |
| `demo-project.json`        | Legacy migration fixture — import via **Import Legacy Ban Code Project...** |

Install an extension:
1. Open the **Extensions** panel (🧩 in the activity bar).
2. Click **Choose extension .json** and pick a `.json` file.
3. Or just **drag the `.json` file** onto the window.

Uninstall: open the **Extensions** panel and click **Uninstall** on any card.

---

## ⌨️ Shortcuts

| Shortcut              | Action                        |
| --------------------- | ----------------------------- |
| `Ctrl+N`              | New project                   |
| `Ctrl+S`              | Save file                     |
| `Ctrl+Shift+S`        | (Reserved)                     |
| `Ctrl+W`              | Close editor tab              |
| `Ctrl+Shift+P`        | Command Palette               |
| `Ctrl+P`              | Quick Open                    |
| `Ctrl+Shift+F`        | Search everywhere             |
| `Ctrl+Shift+X`        | Extensions panel              |
| `Ctrl+` `` ` ``       | Terminal                      |
| `Ctrl+B`              | Toggle sidebar                |
| `Ctrl+,`              | Settings                      |
| `Ctrl+=` / `Ctrl+-`   | Zoom in / out                 |
| `Ctrl+Alt+Z`          | Zen mode (Esc exits)          |
| `Shift+Alt+F`         | Format document               |
| Middle-click tab      | Close tab                     |
| Right-click tab       | Tab menu (close others…)      |

---

## 🔌 Connecting the terminal to your system (Windows / macOS / Linux)

Ban Code's built-in terminal is a safe, in-browser shell. To run real commands on your
machine (or SSH into a server), connect a **local WebSocket bridge**:

1. Run a bridge on your computer (any tiny WebSocket→shell relay), e.g. listening on
   `ws://localhost:8765`.
2. In Ban Code, open the terminal and run `connect ws://localhost:8765`, or set
   **Settings → Terminal Bridge URL**.
3. Optionally set **Terminal Working Directory** (Settings) so the bridge `cd`s into
   your project folder on connect (e.g. `C:\Users\you\project` on Windows or
   `/home/you/project` on macOS/Linux).
4. Type commands normally, or `ssh user@host` to jump to a remote machine.
   `disconnect` returns to the local terminal.

The bridge URL and working directory persist in browser storage.

---

## 🗂️ Code layout

The editor is split into **small feature modules** so each part can be modified
safely on its own. There is still **no build step**: `index.html` loads plain
`<script>`/`<link>` tags, and the numeric file names define the load order
(they must stay in that order — later modules may depend on earlier ones).

- `index.html` — markup + module includes (each `js/app/*.js` is `defer`red,
  so they execute in listed order after the DOM is ready).
- `css/` — one stylesheet per UI component, loaded in cascade order:
  `base` → `titlebar` → `activitybar` → `sidebar` → `editor` → `forms` →
  `terminal` → `statusbar` → `toasts` → `overlays` → `panels` → `context`.
- `js/app/` — all logic, one file per feature (see table below).
- `extensions/` — sample `.json` extensions and a legacy project fixture used to test migration.

### JS module map (load order matters!)

| File | Responsibility |
| --- | --- |
| `01-core.js` | DOM helpers, toast, localStorage wrapper, Monaco loader |
| `02-languages.js` | Language detection, file icons, media types |
| `03-state.js` | Default settings + global app state |
| `04-filesystem.js` | File System Access API (open real folders, disk sync) |
| `05-terminal.js` | Terminal: session, remote bridge, commands, UI |
| `06-files.js` | Create/open/save/rename/delete, recents, welcome |
| `07-tabs.js` | Editor tabs + tab context menu |
| `08-explorer.js` | Explorer tree rendering & paging |
| `09-editor.js` | Monaco lifecycle, breadcrumbs, previews, zen mode |
| `10-theming.js` | Themes, CSS variables, extension UI overrides |
| `11-statusbar.js` | Status bar rendering |
| `12-activitybar.js` | Activity bar + sidebar views |
| `13-search.js` | Project-wide search |
| `14-extensions.js` | Extension runtime, `ban` API, commands, keybinds |
| `15-import.js` | Drag & drop import of files/folders |
| `16-settings.js` | Settings panel |
| `17-menus.js` | Menu bar |
| `18-palette.js` | Command palette / quick open |
| `19-dialogs.js` | Prompt / confirm / alert modals |
| `20-ui.js` | Central `ui` DOM helper object |
| `21-io.js` | ZIP export/import with progress |
| `22-workspace.js` | Auto-save & restore workspace |
| `23-contextmenu.js` | File-tree context menu |
| `24-shortcuts.js` | Global keyboard shortcuts |
| `25-main.js` | `boot()` + global exports — **must stay last** |

> ⚠️ If you add a module, name it with the next free number and add its
> `<script>` tag to `index.html` in the right slot. Files execute in this
> order; `25-main.js` triggers startup, so nothing may load after it.

There is no build step; open `index.html` in a browser.

---

## 📁 File layout

```
ban-code-editor/
├── index.html            ← markup + module includes (open this)
├── css/                  ← one stylesheet per UI component
│   ├── base.css … context.css
├── js/app/               ← one JS module per feature (01-core → 25-main)
├── extensions/           ← sample .json extensions & demo project
│   ├── ui-studio.json
│   ├── productivity-pack.json
│   ├── console-snippets.json
│   ├── git-tools.json
│   └── demo-project.json
└── README.md
```

> Requires internet for the Monaco editor and for ZIP export.
> Everything else works offline.
