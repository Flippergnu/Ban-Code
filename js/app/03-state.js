/* === js/app/03-state.js — Default settings and global app state === */

const DEFAULT_SETTINGS = {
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
  autoCloseBrackets: true,
  terminalBridge: "",
};
const state = {
  fileList: [],
  openFiles: [],
  activeFileId: null,
  activityView: "explorer",
  sidebarVisible: true,
  terminalVisible: false,
  searchQuery: "",
  extensions: [],
  projectJson: null,
  projectDirty: false,
  settings: Object.assign({}, DEFAULT_SETTINGS, LS.get("settings", {})),
  monaco: null,
  monacoReady: false,
  editor: null,
  paletteMode: "cmd",
  paletteItems: [],
  paletteSel: 0,
  cursor: { line: 1, col: 1, selChars: 0 },
  uiOverride: {},
  lazyImport: false,
  viewMode: "",
  viewFileId: "",
  previewMode: {},
  fs: {
    supported: !!window.showDirectoryPicker,
    mode: "memory",
    rootHandle: null,
    rootName: "",
    handleMap: new Map(),
    dirHandleMap: new Map(),
    fileMeta: new Map(),
    poller: null,
    writing: new Set(),
    syncing: false,
    lastSync: 0,
  },
};
function persist() {
  LS.set("settings", state.settings);
  LS.set("extensions", state.extensions);
}
const persistSettings = () => LS.set("settings", state.settings);

