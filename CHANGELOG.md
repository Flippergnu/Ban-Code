# Changelog

## 5.0.2 — settings & UI bug-fix pass (2026-12-15)

Final-stage audit of the React GUI: every setting is now actually consumed,
and the whole UI was swept and smoke-tested in a real browser (38 unit tests,
zero page errors).

- **Fixed Settings → Zen mode checkbox (dead).** It wrote `settings.zenMode`,
  but the UI renders from a separate `store.zen` flag nothing synced. Zen now
  also survives reloads and is kept in sync by `Ctrl+Alt+Z`, the View menu,
  the Command Palette, `ban.zenMode()` (extension API — previously dead too),
  and `Esc`.
- **Fixed Settings → ❄️ Snowfall checkbox (dead).** Same split between
  `settings.snow` and `store.snow`; the checkbox, status bar item, activity
  bar, `snow` terminal command, and `Ctrl+Shift+.` all stay in sync now, and
  the overlay state survives reloads.
- **Fixed Tab size setting.** It was passed as a Monaco *editor* option, but
  Monaco only honors `tabSize` on the *model* — applied to the current model
  on change and on file switch.
- **Fixed Command Palette arrow keys double-stepping** — the palette input and
  the global window handler both moved the selection; the input now stops
  propagation for Enter/arrows/Esc.
- **Fixed Esc in the palette also exiting Zen mode** (overlay-close order).
- **Fixed terminal `snow` command reporting the stale (pre-toggle) state** —
  it printed the opposite of what just happened.
- **Extension `settingsDefaults` now apply on install** (v4 parity): declared
  values override only keys the user has not customized.
- `resetSettings()` now also exits zen and turns snow off; status bar and
  `ban.version` report the real version.

## 5.0.1 — GitHub Pages fix (2026-12-15)

- **Fixed white screen when hosted on GitHub Pages.** Pages was serving the
  repo root, whose `index.html` is the Vite *dev* entry (`src/main.jsx`);
  browsers receive raw JSX as `text/jsx` and refuse to run it. Added
  `.github/workflows/deploy.yml`, which builds `dist/` and publishes it to
  Pages on every push to `main` (enable once via *Settings → Pages → Source:
  GitHub Actions*). README now documents hosting for Pages and other static
  hosts; production `dist/` rebuilt and verified (`text/javascript` MIME,
  relative asset paths).

## 5.0.0 — Christmas Edition 🎄 (2026-12-15)

The biggest Ban Code release yet: the GUI is rebuilt in **React** (Vite +
zustand + `@monaco-editor/react`), all 23 audited v4 bugs are fixed, and a
sleigh-full of Christmas bonuses are added. The v4 editor is preserved
untouched in `legacy/`.

### 🎄 Christmas bonuses
- New **Ban Frost** theme (chrome + Monaco token colors).
- **Snowfall overlay** with 70 CSS-animated flakes; toggled from the View
  menu, Command Palette, status bar, activity bar, `snow` terminal command, or
  `Ctrl+Shift+.`; respects `prefers-reduced-motion`.
- **`christmas` terminal command** — countdown + festive facts + auto-snow.
- **Christmas countdown** badges in the status bar and title bar
  (`🎄 10d to Christmas`), configurable in Settings.
- **Festive boot greeting** toast (optional, Settings).

### ⚡ React GUI rebuild
- All UI chrome is React components; central zustand store (`src/core/store.js`).
- Vite build; committed `dist/` keeps the open-and-go workflow.
- Per-file Monaco models preserve undo history per tab.
- Eliminated by design: HTML injection via file names, leaked document
  listeners, focus-stealing terminal renders.

### 🐛 Fixed (all 23 audited v4 bugs)
- Workspace session restore never worked (undefined `buildNodeTree` /
  `treeToFlatSkipLazy`) — reimplemented and tested.
- Tab restore key/shape mismatch (`tabs` vs `openTabs`, path-vs-id lookup).
- `ls <dir>` / `connect <url>` "Command not found" (whole-line switch) —
  first-token parsing with arguments everywhere, including extension
  terminal commands.
- **Data loss:** importing >3000-file folders into disk projects wrote empty
  files; lazy-import placeholders removed — content is read before writing.
- `importFolderIntoNode` toasts showed "undefined files".
- Dropped folders vanished in disk mode (2s disk poller pruned them).
- Drop mask stuck open; crash on non-file drag sources.
- Quick Open missed nested files; palette HTML injection via file names.
- Search highlight broke on `&`, `<`, quotes.
- Context menu Duplicate / Copy Path were undefined functions.
- Extension APIs `ban.state()`, `ban.insert()`, `ban.getSelection()`,
  `ban.files()` threw; added missing helpers plus `ban.theme`/`ban.setting`.
- Object-shaped `terminalCommands` manifests crashed the runtime.
- Dotted extension theme ids crashed Monaco `defineTheme`.
- Stale HTML preview header when switching .html files.
- Extension static commands only matched the exact full input line.
- `autoCloseBrackets` setting was never applied to Monaco.
- Terminal re-rendered + stole focus per line; menus leaked click listeners.
- Stale lazy-import state when switching projects.

### ✨ Added
- **.zip project export/import** (dependency-free store-method zip writer;
  round-trip verified by unit tests and Python's `zipfile`).
- **Snippet completion providers** registered in Monaco from manifests.
- **Extension sidebar views** (`views`) and **activity bar buttons**
  (`activityBarButtons`) — e.g. UI Studio's 🎨 panel.
- Array-shaped and object-shaped `menus` contributions, including new
  top-level menus (UI Studio's 🎨 Studio menu).
- Extension `ui` reskin (accent/titlebar/sidebar/activity/radius/custom CSS)
  applied only while that extension's theme is active — no color bleed into
  built-in themes.
- `window.ban5` debug bridge for extension development.
- New settings: snow, Christmas countdown, festive greeting.

### 🧹 Housekeeping
- v4 moved intact to `legacy/` (runs standalone as before).
- Extension manifests moved to `public/extensions/` so they ship with builds.
- 31 vitest unit tests + 22 headless-browser E2E checks, all passing.

## 4.0.2 / 4.0.1
See `legacy/README.md` for the v4 history.
