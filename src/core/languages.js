/* === src/core/languages.js — extension → language mapping, file icons, media types === */

export const EXT_LANG = {
  js: "javascript", mjs: "javascript", cjs: "javascript", jsx: "javascript",
  ts: "typescript", tsx: "typescript",
  json: "json", jsonc: "json",
  html: "html", htm: "html",
  css: "css", scss: "scss", sass: "scss", less: "less",
  md: "markdown", markdown: "markdown", mdx: "markdown",
  py: "python", pyw: "python", rb: "ruby", rs: "rust", go: "go", java: "java",
  c: "c", h: "c", cpp: "cpp", cc: "cpp", cxx: "cpp", hpp: "cpp", hh: "cpp",
  cs: "csharp", php: "php", swift: "swift", kt: "kotlin", scala: "scala",
  sh: "shell", bash: "shell", zsh: "shell", fish: "shell", bat: "bat", cmd: "bat",
  ps1: "powershell", sql: "sql", xml: "xml", svg: "xml", yaml: "yaml", yml: "yaml",
  toml: "ini", ini: "ini", cfg: "ini", conf: "ini", env: "ini", properties: "ini",
  lua: "lua", pl: "perl", r: "r", dart: "dart", vue: "html", svelte: "html",
  astro: "html", ejs: "html", hbs: "html", pug: "pug", twig: "twig",
  graphql: "graphql", gql: "graphql", proto: "proto", dockerfile: "dockerfile",
  makefile: "makefile", diff: "diff", patch: "diff", log: "log", txt: "plaintext",
  csv: "plaintext", tsv: "plaintext",
};

export const SPECIAL_FILES = {
  dockerfile: "dockerfile", makefile: "makefile",
  "license": "plaintext", "readme.md": "markdown",
};

export const IMAGE_EXTS = ["png", "jpg", "jpeg", "gif", "webp", "bmp", "ico", "cur", "avif"];
export const AUDIO_EXTS = ["mp3", "wav", "ogg", "oga", "m4a", "flac", "aac", "opus", "weba"];
export const VIDEO_EXTS = ["mp4", "webm", "mov", "mkv", "avi", "m4v", "ogv"];

export const MIME = {
  png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg", gif: "image/gif",
  webp: "image/webp", bmp: "image/bmp", ico: "image/x-icon", cur: "image/x-icon",
  avif: "image/avif", svg: "image/svg+xml",
  mp3: "audio/mpeg", wav: "audio/wav", ogg: "audio/ogg", oga: "audio/ogg",
  m4a: "audio/mp4", flac: "audio/flac", aac: "audio/aac", opus: "audio/opus", weba: "audio/webm",
  mp4: "video/mp4", webm: "video/webm", mov: "video/quicktime", mkv: "video/x-matroska",
  avi: "video/x-msvideo", m4v: "video/mp4", ogv: "video/ogg",
  pdf: "application/pdf", zip: "application/zip", wasm: "application/wasm",
};

const BINARY_EXTS = new Set([...IMAGE_EXTS, ...AUDIO_EXTS, ...VIDEO_EXTS,
  "pdf", "zip", "wasm", "exe", "dll", "so", "dylib", "bin", "dat", "class",
  "jar", "7z", "rar", "gz", "tar", "bz2", "xz", "psd", "ai", "sketch", "ttf",
  "otf", "woff", "woff2", "eot", "mp3p", "pyc", "pyo", "o", "a", "lib", "pdb"]);

export const extOf = (name) => {
  const low = String(name || "").toLowerCase();
  const i = low.lastIndexOf(".");
  return i > 0 && i < low.length - 1 ? low.slice(i + 1) : low === "dockerfile" || low === "makefile" ? low : "";
};

export function langFor(name, extraLangs) {
  const low = String(name || "").toLowerCase();
  if (SPECIAL_FILES[low]) return SPECIAL_FILES[low];
  const ext = extOf(low);
  if (extraLangs && extraLangs[ext]) return extraLangs[ext];
  return EXT_LANG[ext] || "plaintext";
}

export const isBinaryName = (name) => BINARY_EXTS.has(extOf(name));
export const isMediaName = (name) => {
  const ext = extOf(name);
  return IMAGE_EXTS.includes(ext) || AUDIO_EXTS.includes(ext) || VIDEO_EXTS.includes(ext);
};
export const mediaKind = (name) => {
  const ext = extOf(name);
  if (IMAGE_EXTS.includes(ext)) return "image";
  if (AUDIO_EXTS.includes(ext)) return "audio";
  if (VIDEO_EXTS.includes(ext)) return "video";
  return null;
};
export const mimeFor = (name) => MIME[extOf(name)] || "application/octet-stream";

/* Emoji file icons keyed by extension, with fallbacks by name. */
const ICONS = {
  js: "🟨", mjs: "🟨", cjs: "🟨", jsx: "⚛️", ts: "🔷", tsx: "⚛️",
  json: "🧾", jsonc: "🧾", html: "🌐", htm: "🌐", css: "🎨", scss: "🎨",
  sass: "🎨", less: "🎨", md: "📘", markdown: "📘", mdx: "📘",
  py: "🐍", rb: "💎", rs: "🦀", go: "🐹", java: "☕", c: "🔧", h: "🔧",
  cpp: "🧱", cc: "🧱", cxx: "🧱", hpp: "🧱", cs: "🎯", php: "🐘", swift: "🕊️",
  kt: "🖨️", sh: "🐚", bash: "🐚", zsh: "🐚", ps1: "🖥️", sql: "🗃️",
  xml: "🗂️", svg: "🖌️", yaml: "⚙️", yml: "⚙️", toml: "⚙️", ini: "⚙️",
  env: "🔐", lua: "🌙", pl: "🐪", r: "📊", dart: "🎯", vue: "💚", svelte: "🔥",
  txt: "📄", log: "📜", csv: "📊", tsv: "📊", zip: "🗜️", pdf: "📕",
  png: "🖼️", jpg: "🖼️", jpeg: "🖼️", gif: "🖼️", webp: "🖼️", bmp: "🖼️",
  ico: "🖼️", avif: "🖼️", mp3: "🎵", wav: "🎵", ogg: "🎵", flac: "🎵",
  m4a: "🎵", opus: "🎵", mp4: "🎬", webm: "🎬", mov: "🎬", mkv: "🎬",
  dockerfile: "🐳", makefile: "🛠️", lock: "🔒", gitignore: "🙈",
  graphql: "◈", gql: "◈", wasm: "⚡", diff: "🔀", patch: "🔀",
};

const NAME_ICONS = {
  "package.json": "📦", "package-lock.json": "🔒", "yarn.lock": "🔒",
  "readme.md": "📌", license: "⚖️", ".gitignore": "🙈", ".env": "🔐",
  "dockerfile": "🐳", "makefile": "🛠️", "vite.config.js": "⚡",
  "tsconfig.json": "🧭", "cargo.toml": "🦀",
};

export function fileIcon(name, extraIcons) {
  const low = String(name || "").toLowerCase();
  if (NAME_ICONS[low]) return NAME_ICONS[low];
  const ext = extOf(low);
  if (extraIcons && extraIcons[ext]) return extraIcons[ext];
  return ICONS[ext] || "📄";
}

export const folderIcon = (open) => (open ? "📂" : "📁");

/* Media bytes → data URL. Uses base64 chunking to avoid call-stack limits. */
export function bytesToDataUrl(bytes, mime) {
  let bin = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
  }
  return `data:${mime};base64,` + btoa(bin);
}
