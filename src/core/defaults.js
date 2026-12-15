/* === src/core/defaults.js — default settings (v4 parity + 5.0 additions) === */

export const DEFAULT_SETTINGS = {
  theme: "ban-dark",
  fontSize: 14,
  tabSize: 2,
  wordWrap: true,
  minimap: true,
  lineNumbers: true,
  bracketPairColorization: true,
  cursorBlinking: "smooth",
  autoSave: true,
  restoreSession: true,
  ligatures: true,
  lineHeight: 0,
  indentGuides: true,
  stickyScroll: false,
  smoothCaret: true,
  renderWhitespace: "selection",
  zenMode: false,
  formatOnSave: false,
  trimTrailingWhitespace: false,
  autoCloseBrackets: true, // applied to Monaco since 5.0 (v4 bug #23 fixed)
  terminalBridge: "",
  /* 5.0 additions */
  snow: false,             // ❄️ snowfall overlay
  xmasCountdown: true,     // 🎄 days-to-Christmas status bar item
  festiveBoot: true,       // holiday greeting toast on boot
};

export const SETTING_META = [
  { key: "theme", label: "Theme", type: "theme" },
  { key: "fontSize", label: "Font size", type: "number", min: 8, max: 40 },
  { key: "lineHeight", label: "Line height (0 = auto)", type: "number", min: 0, max: 48 },
  { key: "tabSize", label: "Tab size", type: "number", min: 1, max: 8 },
  { key: "wordWrap", label: "Word wrap", type: "bool" },
  { key: "minimap", label: "Minimap", type: "bool" },
  { key: "lineNumbers", label: "Line numbers", type: "bool" },
  { key: "bracketPairColorization", label: "Bracket colorization", type: "bool" },
  { key: "cursorBlinking", label: "Cursor blink", type: "choice", choices: ["smooth", "blink", "phase", "expand", "solid"] },
  { key: "smoothCaret", label: "Smooth caret animation", type: "bool" },
  { key: "ligatures", label: "Font ligatures", type: "bool" },
  { key: "lineHeight", label: "", type: "skip" },
  { key: "indentGuides", label: "Indent guides", type: "bool" },
  { key: "stickyScroll", label: "Sticky scroll", type: "bool" },
  { key: "renderWhitespace", label: "Render whitespace", type: "choice", choices: ["selection", "all", "none", "boundary"] },
  { key: "autoCloseBrackets", label: "Auto-close brackets", type: "bool" },
  { key: "autoSave", label: "Auto save", type: "bool" },
  { key: "formatOnSave", label: "Format on save", type: "bool" },
  { key: "trimTrailingWhitespace", label: "Trim trailing whitespace", type: "bool" },
  { key: "restoreSession", label: "Restore session on boot", type: "bool" },
  { key: "snow", label: "❄️ Snowfall overlay", type: "bool" },
  { key: "xmasCountdown", label: "🎄 Christmas countdown in status bar", type: "bool" },
  { key: "festiveBoot", label: "🎅 Festive boot greeting", type: "bool" },
  { key: "zenMode", label: "Zen mode", type: "bool" },
];
