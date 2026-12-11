/* === js/app/10-theming.js — Theming: chrome presets, CSS variable injection, extension UI overrides === */

const CHROME_PRESETS = {
  dark: {
    "--bg": "#1e1e1e",
    "--sidebar": "#252526",
    "--activity": "#333333",
    "--border": "#2a2a2a",
    "--titlebar": "#252333",
    "--accent": "#007acc",
    "--fg": "#cccccc",
    "--dim": "#858585",
    "--muted": "#6b6b6b",
    "--hover": "rgba(255,255,255,.06)",
    "--hoverStrong": "rgba(255,255,255,.12)",
    "--hoverBtn": "rgba(255,255,255,.16)",
    "--card": "#2d2d2d",
    "--cardBorder": "#3a3a3a",
    "--inputBg": "#3c3c3c",
    "--inputBorder": "#454545",
    "--selectBg": "#094771",
    "--scrollbar": "#424242",
    "--scrollbarHover": "#4f4f4f",
    "--termBg": "#161616",
    "--termHead": "#2d2d2d",
  },
  light: {
    "--bg": "#ffffff",
    "--sidebar": "#f3f3f3",
    "--activity": "#e8e8e8",
    "--border": "#e0e0e0",
    "--titlebar": "#e8e8ec",
    "--accent": "#007acc",
    "--fg": "#1e1e1e",
    "--dim": "#6e6e6e",
    "--muted": "#999999",
    "--hover": "rgba(0,0,0,.06)",
    "--hoverStrong": "rgba(0,0,0,.10)",
    "--hoverBtn": "rgba(0,0,0,.14)",
    "--card": "#f6f6f6",
    "--cardBorder": "#d8d8d8",
    "--inputBg": "#e8e8e8",
    "--inputBorder": "#c8c8c8",
    "--selectBg": "#094771",
    "--scrollbar": "#c1c1c1",
    "--scrollbarHover": "#a8a8a8",
    "--termBg": "#f0f0f0",
    "--termHead": "#e0e0e0",
  },
  hc: {
    "--bg": "#000000",
    "--sidebar": "#000000",
    "--activity": "#000000",
    "--border": "#6fc3df",
    "--titlebar": "#000000",
    "--accent": "#4fc1ff",
    "--fg": "#ffffff",
    "--dim": "#a9a9a9",
    "--muted": "#888888",
  },
};
const UI_VAR_KEYS = [
  "bg",
  "sidebar",
  "activity",
  "border",
  "titlebar",
  "accent",
  "fg",
  "dim",
  "muted",
  "hover",
  "hoverStrong",
  "hoverBtn",
  "card",
  "cardBorder",
  "inputBg",
  "inputBorder",
  "selectBg",
  "scrollbar",
  "scrollbarHover",
  "termBg",
  "termHead",
];
function prefixVars(o) {
  const out = {};
  Object.entries(o || {}).forEach(([k, v]) => {
    const bare = String(k).replace(/^--/, "");
    if (UI_VAR_KEYS.includes(bare)) out["--" + bare] = v;
  });
  return out;
}
/* Track inline CSS custom properties we put on :root so a theme switch can fully undo the previous one */
let _appliedVars = new Set();
function clearAppliedVars() {
  const r = document.documentElement.style;
  _appliedVars.forEach((k) => {
    try {
      r.removeProperty(k);
    } catch (e) {}
  });
  _appliedVars.clear();
}
function setRootVars(map) {
  const r = document.documentElement.style;
  Object.entries(map).forEach(([k, v]) => {
    r.setProperty(k, String(v));
    _appliedVars.add(k);
  });
}
function computeMergedUI() {
  const m = {};
  state.extensions.forEach((x) => {
    const u = x.contributes && x.contributes.ui;
    if (u && typeof u === "object") Object.assign(m, u);
  });
  return m;
}
const HIDE_SELECTORS = {
  statusbar: "#statusbar",
  activitybar: "#activitybar",
  tabs: "#tabs",
  titlebar: "#titlebar",
  sidebar: "#sidebar",
  terminal: "#terminal",
  docname: "#docname",
  minimap: ".monaco-editor .minimap",
};
function applyUIExtensions() {
  const u = computeMergedUI();
  state.uiOverride = u;
  const logo = $("#brand-logo"),
    bn = $("#brand-name");
  if (logo) logo.textContent = u.logo || "🚫";
  if (bn) bn.textContent = u.brandName || "Ban Code";
  document.title =
    (u.brandName || "Ban Code") +
    (u.brandTag ? " — " + u.brandTag : " — Extension-Powered Editor");
  const prev = $("#ext-ui-style");
  if (prev) prev.remove();
  const bits = [];
  if (u.radius)
    bits.push(
      ".btn,.ext-card,.modal,.dropdown,.palette,.dropzone,.toast,.ctx-menu,.import-progress,.export-progress,.task-summary{border-radius:" +
        (+u.radius || 8) +
        "px}",
    );
  if (u.fontFamily)
    bits.push(
      "body,button,input,select,textarea{font-family:" +
        String(u.fontFamily) +
        "}",
    );
  if (Array.isArray(u.hide))
    u.hide.forEach((h) => {
      const sel = HIDE_SELECTORS[h];
      if (sel) bits.push(sel + "{display:none!important}");
    });
  if (u.css) bits.push(String(u.css));
  if (bits.length) {
    const st = document.createElement("style");
    st.id = "ext-ui-style";
    st.textContent = bits.join("\n");
    document.head.appendChild(st);
  }
  applyTheme(state.settings.theme);
}
function applyTheme(id) {
  if (!id) return;
  if (id === "light") id = "ban-light";
  if (id === "dark") id = "ban-dark";
  const isDefault = id === "ban-dark" || id === "ban-light" || id === "ban-hc";
  const isLight = id === "ban-light",
    isHC = id === "ban-hc";
  const preset = isLight
    ? CHROME_PRESETS.light
    : isHC
      ? CHROME_PRESETS.hc
      : CHROME_PRESETS.dark;
  // 0) wipe every inline var from the previous theme so nothing leaks through
  clearAppliedVars();
  const root = {};
  // 1) base chrome by luminosity (hc preset is sparse - backfill the rest from dark)
  Object.entries(preset).forEach(([k, v]) => (root[k] = v));
  if (isHC)
    Object.entries(CHROME_PRESETS.dark).forEach(([k, v]) => {
      if (!(k in root)) root[k] = v;
    });
  // 2) extension theme "chrome" overrides (page colors from a contributed theme)
  const th = _themes[id];
  if (th && th.chrome)
    Object.entries(prefixVars(th.chrome)).forEach(([k, v]) => (root[k] = v));
  // 3) global extension ui color overlays only apply to contributed themes,
  //    so picking a built-in theme always looks like the real built-in theme
  if (!isDefault) {
    const ui =
      state.uiOverride && Object.keys(state.uiOverride).length
        ? state.uiOverride
        : computeMergedUI();
    Object.entries(prefixVars(ui)).forEach(([k, v]) => (root[k] = v));
  }
  setRootVars(root);
  // Apply Monaco theme
  if (state.monacoReady) {
    monaco.editor.setTheme(isDefault ? id : _themes[id] ? id : "ban-dark");
  }
  state.settings.theme = id;
}
