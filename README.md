# 🚫 Ban Code v5.0 — Christmas Edition 🎄

A complete, self-contained code editor that now runs on a **React** GUI.
App-like workspace with a file explorer, Monaco-powered editing, terminal,
command palette, project-wide search, themes, settings — plus the powerful
extension system driven by plain `.json` files.

> **Bonus Christmas update:** the new **Ban Frost 🎄** theme, a snowfall
> overlay (`Ctrl+Shift+.`), a `christmas` terminal command with a live
> countdown, and festive touches everywhere. Ho ho ho.

## Running it

**Pre-built:** run `npm run build`, then open `dist/index.html` in a
browser — internet is needed on first load for Monaco (it comes from a CDN).

**Development:**

```bash
npm install
npm run dev       # vite dev server (open http://localhost:5173/src/index.html)
npm test          # vitest unit tests (38 tests)
npm run build     # production build → dist/
```

`dist/` is build output (gitignored — not committed). The root `index.html`
automatically redirects to `dist/src/index.html` so opening the repo root
directly never shows a white screen.

(File System Access "Open Folder" needs Chrome/Edge and a server — opening
from `file://` still works for in-memory projects.)

## ✨ What's new in 5.0

### React GUI rebuild
- The entire shell — title bar, menus, activity bar, sidebar, tabs, terminal,
  palette, dialogs, status bar — is now **React** (`src/components/`) with
  zustand state (`src/core/store.js`).
- Vite + `@monaco-editor/react`; per-file models keep undo history per tab.
- No more `innerHTML` string assembly: file names and content can no longer
  inject HTML into the UI, and old event-listener leaks are gone by design.

### 🎄 Christmas bonuses
- **Ban Frost theme** — navy/pink holiday theme for chrome *and* editor.
- **Snowfall overlay** — toggle in View menu, Command Palette, status bar,
  terminal (`snow`), or `Ctrl+Shift+.`; disabled automatically for
  `prefers-reduced-motion`.
- **`christmas` terminal command** — days-until-Christmas countdown, random
  festive facts, and it starts the snow.
- **Status bar & title bar countdowns** — `🎄 10d to Christmas` badges.
- **Festive boot greeting** (can be turned off in Settings).

### Every v4 bug fixed
A full audit of v4 found 23 bugs; all are fixed in 5.0. Highlights:
1. Workspace restore was dead — `buildNodeTree()` / `treeToFlatSkipLazy()`
   were called but never defined. Restore now works.
2. Tab restore saved `tabs` but read `openTabs`, and resolved paths by id —
   fixed with a proper path ↔ id mapping.
3. `connect ws://…` and `ls <dir>` threw "Command not found" — commands now
   match on the first token with arguments.
4. Folder import reported "undefined files" and, for >3000-file folders into
   disk projects, **wrote empty files over your data**. Lazy import is gone;
   5.0 reads everything before writing (capped at 5000 files / 2 MB per binary).
5. Quick Open only listed top-level files — now recursively finds all files.
6. "Duplicate" and "Copy Path" in the file context menu were undefined —
   implemented.
7. `ban.state()`, `ban.insert()`, `ban.getSelection()`, `ban.files()` threw —
   the `ban` API is complete now (plus `ban.theme`, `ban.setting` aliases).
8. Extension `terminalCommands` defined as objects (like Git Tools') crashed
   the runtime — both array and object manifests are supported.
9. Extension themes named with dots (`uis.synthwave`) crashed Monaco's
   `defineTheme` — names are sanitized.
10. Drag-and-drop mask got stuck and crashed on non-file drags; dropped
    folders vanished after 2 seconds in disk mode — all fixed.
11. Search highlighting broke on `&`/`<` — highlighting now happens on raw
    text before escaping.
12. Settings `autoCloseBrackets` existed but was never applied — it is now.
13. The terminal re-rendered and stole focus on every printed line — output
    now appends incrementally and never steals focus.
14. Menus re-registered a document click listener on every rebuild — React
    handles this with proper cleanup.

### New in 5.0 (general)
- **Project export/import as `.zip`** — File → Export Project; drop a `.zip`
  to import (store-method zip writer, no dependencies; verified against
  standard unzippers).
- **`window.ban5` debug bridge** for extension authors (store, command runner,
  terminal runner).
- **Snippet completion** from extension manifests registered in Monaco.
- **Extension sidebar views & activity bar buttons** from `views` +
  `activityBarButtons` contributions.
- Settings for snow, countdown, and festive greeting.

## 🧩 The extension system

All v4 extension manifests still work — try the ones in `public/extensions/`:
drop one onto the window, or use Extensions → Install from .json.
- `productivity-pack.json`, `git-tools.json`, `ui-studio.json`,
  `console-snippets.json` — themes, commands, terminal commands, keybindings,
  snippets, menus, status bar items, sidebar views.
- `demo-project.json` is a legacy *project* file (not an extension); open it
  with File → Import Legacy Project in the app.

## 📁 Project layout

```
index.html            redirect → dist/src/index.html (no raw JSX → no white screen)
src/index.html        Vite app entry (loads ./main.jsx)
src/core/             store, fs, themes, extensions, terminal, search, zip, xmas
src/components/       React GUI (titlebar, explorer, editor, terminal, …)
src/styles/app.css    single stylesheet, CSS-variable theming
public/extensions/    shippable v4-compatible extension manifests
tests/                vitest unit tests
dist/                 build output (gitignored — run `npm run build`)
.github/              GitHub Actions deploy to GitHub Pages
```

## ⌨️ Shortcuts

| Keys | Action |
| --- | --- |
| `Ctrl+P` | Quick Open (all nested files) |
| `Ctrl+Shift+P` | Command Palette |
| `Ctrl+`` ` | Terminal |
| `Ctrl+B` | Sidebar |
| `Ctrl+S` / `Ctrl+Shift+S` | Save / Save all |
| `Ctrl+N` | New file |
| `Ctrl+W` | Close tab |
| `Ctrl+Alt+Z` | Zen mode |
| `Ctrl+Shift+F` | Project search |
| `Ctrl+,` | Settings |
| `Ctrl+Shift+.` | ❄️ Toggle snowfall |

## 🎅 Terminal

`help`, `ls`, `tree`, `cat`, `head`, `tail`, `touch`, `mkdir`, `rm`, `open`,
`wc`, `grep`, `find`, `echo`, `pwd`, `date`, `theme`, `ext`, `history`,
`clear`, `connect` (WebSocket bridge), `disconnect` — and `snow` / `christmas`.
Tab-completes commands and file paths.

## 🚀 Hosting / GitHub Pages

Ban Code is a **Vite app**: the files a web server must serve are the compiled
bundles in `dist/`, not the repo root. The root `index.html` is a tiny redirect
page — it never loads raw JSX, so opening the repo root directly never causes
a white screen.

**GitHub Pages (recommended):** this repo ships with
`.github/workflows/deploy.yml`. In your repo go to
*Settings → Pages → Source: GitHub Actions*, then every push to `main`
builds `dist/` and deploys it automatically. No other setup needed.

**Static hosting elsewhere (Netlify, Vercel, nginx, S3, …):** run
`npm ci && npm run build` and upload the contents of `dist/`. All asset
paths are relative, so it works at a domain root or any subdirectory.
Do **not** upload the `src/` folder itself — only `dist/`.

Merry Christmas! 🎄🎅
