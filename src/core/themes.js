/* === src/core/themes.js — built-in themes, CSS variable generation, Monaco themes === */

/*
 * Every theme defines chrome CSS variables and editor (Monaco token) colors.
 * Extension themes may contribute a partial `ui` overlay (applied only while
 * the contributed theme is active — fixing the v4 color-bleed bug).
 */

export const BUILTIN_THEMES = {
  "ban-dark": {
    label: "Ban Dark",
    kind: "dark",
    vars: {
      "--bg": "#1e1e1e", "--bg2": "#252526", "--bg3": "#2d2d2d",
      "--fg": "#d4d4d4", "--fg-dim": "#9da0a6", "--border": "#3c3c3c",
      "--accent": "#007acc", "--accent-fg": "#ffffff",
      "--hover": "rgba(255,255,255,0.065)", "--sel": "264d70",
      "--tab-active-bg": "#1e1e1e", "--tab-inactive-bg": "#2d2d2d",
      "--status-bg": "#007acc", "--status-fg": "#ffffff",
      "--term-bg": "#181818", "--title-bg": "#323233", "--side-bg": "#252526",
    },
    monaco: {
      base: "vs-dark",
      colors: {
        "editor.background": "#1e1e1e", "editor.foreground": "#d4d4d4",
        "editorLineNumber.foreground": "#858585", "editorLineNumber.activeForeground": "#c6c6c6",
        "editor.selectionBackground": "#264d70", "editor.lineHighlightBackground": "#2a2a2a",
        "editorCursor.foreground": "#aeafad", "editorIndentGuide.background1": "#404040",
      },
      rules: [
        { token: "comment", foreground: "6a9955", fontStyle: "italic" },
        { token: "keyword", foreground: "c586c0" },
        { token: "string", foreground: "ce9178" },
        { token: "number", foreground: "b5cea8" },
        { token: "type", foreground: "4ec9b0" },
        { token: "function", foreground: "dcdcaa" },
        { token: "variable", foreground: "9cdcfe" },
        { token: "tag", foreground: "569cd6" },
        { token: "attribute.name", foreground: "9cdcfe" },
      ],
    },
  },
  "ban-light": {
    label: "Ban Light",
    kind: "light",
    vars: {
      "--bg": "#ffffff", "--bg2": "#f3f3f3", "--bg3": "#ececec",
      "--fg": "#333333", "--fg-dim": "#6f6f6f", "--border": "#dcdcdc",
      "--accent": "#0066b8", "--accent-fg": "#ffffff",
      "--hover": "rgba(0,0,0,0.055)", "--sel": "add6ff",
      "--tab-active-bg": "#ffffff", "--tab-inactive-bg": "#ececec",
      "--status-bg": "#0066b8", "--status-fg": "#ffffff",
      "--term-bg": "#fafafa", "--title-bg": "#dddddd", "--side-bg": "#f3f3f3",
    },
    monaco: {
      base: "vs",
      colors: {
        "editor.background": "#ffffff", "editor.foreground": "#333333",
        "editorLineNumber.foreground": "#999999", "editor.selectionBackground": "#add6ff",
        "editor.lineHighlightBackground": "#f5f5f5",
      },
      rules: [
        { token: "comment", foreground: "008000", fontStyle: "italic" },
        { token: "keyword", foreground: "0000ff" },
        { token: "string", foreground: "a31515" },
        { token: "number", foreground: "098658" },
        { token: "type", foreground: "267f99" },
        { token: "function", foreground: "795e26" },
        { token: "variable", foreground: "001080" },
      ],
    },
  },
  "ban-contrast": {
    label: "Ban High Contrast",
    kind: "dark",
    vars: {
      "--bg": "#000000", "--bg2": "#0c0c0c", "--bg3": "#141414",
      "--fg": "#ffffff", "--fg-dim": "#b8b8b8", "--border": "#6fc3ff",
      "--accent": "#00b7ff", "--accent-fg": "#000000",
      "--hover": "rgba(111,195,255,0.14)", "--sel": "3a6ea5",
      "--tab-active-bg": "#000000", "--tab-inactive-bg": "#141414",
      "--status-bg": "#00b7ff", "--status-fg": "#000000",
      "--term-bg": "#050505", "--title-bg": "#111111", "--side-bg": "#0c0c0c",
    },
    monaco: {
      base: "hc-black",
      colors: { "editor.background": "#000000", "editor.foreground": "#ffffff" },
      rules: [{ token: "comment", foreground: "7ca668" }],
    },
  },
  /* NEW in 5.0 — the Christmas theme 🎄 */
  "ban-frost": {
    label: "Ban Frost 🎄 (Christmas)",
    kind: "dark",
    vars: {
      "--bg": "#10141f", "--bg2": "#161c2c", "--bg3": "#1d2538",
      "--fg": "#dbe4f3", "--fg-dim": "#8b96ad", "--border": "#2a3550",
      "--accent": "#e05299", "--accent-fg": "#ffffff",
      "--hover": "rgba(224,82,153,0.10)", "--sel": "3d4f7c",
      "--tab-active-bg": "#10141f", "--tab-inactive-bg": "#1d2538",
      "--status-bg": "#0f5132", "--status-fg": "#eaf4ec",
      "--term-bg": "#0c101a", "--title-bg": "#1a2133", "--side-bg": "#161c2c",
      "--xmas-accent": "#4ade80",
    },
    monaco: {
      base: "vs-dark",
      colors: {
        "editor.background": "#10141f", "editor.foreground": "#dbe4f3",
        "editorLineNumber.foreground": "#5d6b8c", "editorLineNumber.activeForeground": "#9fe6b5",
        "editor.selectionBackground": "#3d4f7c", "editor.lineHighlightBackground": "#171f33",
        "editorCursor.foreground": "#e05299",
      },
      rules: [
        { token: "comment", foreground: "6a8d75", fontStyle: "italic" },
        { token: "keyword", foreground: "e05299" },
        { token: "string", foreground: "f2b866" },
        { token: "number", foreground: "7ee787" },
        { token: "type", foreground: "79c0ff" },
        { token: "function", foreground: "ffd9a0" },
        { token: "variable", foreground: "a5d6ff" },
        { token: "tag", foreground: "4ade80" },
      ],
    },
  },
};

export function themeDef(id, extensions) {
  const ext = (extensions || []).find(
    (e) => e.contributes?.themes?.some((t) => t.id === id)
  );
  if (ext) {
    const t = ext.contributes.themes.find((t) => t.id === id);
    return { id, label: t.label || id, kind: t.kind || "dark", ...t, isExtension: true, ext };
  }
  return BUILTIN_THEMES[id] || BUILTIN_THEMES["ban-dark"];
}

/* Produce the full CSS var map for a theme, applying extension ui overlays only
 * for contributed themes (built-in themes always render their true colors). */
export function cssVarsFor(id, extensions, uiOverride) {
  const def = themeDef(id, extensions);
  const base = def.vars
    ? { ...def.vars }
    : monacoColorsToVars(def.colors || {});
  // Merge any other extension themes' ui color contributions ONLY for extension themes.
  if (def.isExtension) {
    for (const e of extensions || []) {
      const ui = e.contributes?.ui;
      if (ui?.colors) Object.assign(base, ui.colors);
    }
  }
  if (uiOverride?.colors) Object.assign(base, uiOverride.colors);
  return base;
}

function monacoColorsToVars(colors) {
  return {
    "--bg": colors["editor.background"] || "#1e1e1e",
    "--bg2": "#252526", "--bg3": "#2d2d2d",
    "--fg": colors["editor.foreground"] || "#d4d4d4",
    "--fg-dim": "#9da0a6", "--border": "#3c3c3c",
    "--accent": "#007acc", "--accent-fg": "#ffffff",
    "--hover": "rgba(255,255,255,0.065)", "--sel": "264d70",
    "--tab-active-bg": colors["editor.background"] || "#1e1e1e",
    "--tab-inactive-bg": "#2d2d2d", "--status-bg": "#007acc", "--status-fg": "#ffffff",
    "--term-bg": "#181818", "--title-bg": "#323233", "--side-bg": "#252526",
  };
}

/* Monaco theme names reject dots (e.g. extension theme "uis.synthwave"). */
export function monacoThemeName(id) {
  return `ban-${String(id).replace(/[^a-zA-Z0-9_-]/g, "-")}`;
}

/* Register a Monaco theme from a theme definition. Handles both shapes:
 * built-ins use { monaco: { base, colors, rules } }, extension themes use
 * { base, colors, rules } directly. */
export function registerMonacoTheme(monaco, id, def) {
  const colors = def.monaco?.colors || def.colors || monacoColorsToVars(def.colors || {});
  monaco.editor.defineTheme(monacoThemeName(id), {
    base: def.monaco?.base || def.base || (def.kind === "light" ? "vs" : "vs-dark"),
    inherit: true,
    colors,
    rules: def.monaco?.rules || def.rules || [],
  });
}
