/* === js/app/02-languages.js — Language detection, file icons, media types & smart file reading === */

const LANG_MAP = {
  js: "javascript",
  jsx: "javascript",
  mjs: "javascript",
  cjs: "javascript",
  ts: "typescript",
  tsx: "typescript",
  mts: "typescript",
  py: "python",
  pyw: "python",
  rb: "ruby",
  go: "go",
  rs: "rust",
  java: "java",
  c: "c",
  h: "c",
  cpp: "cpp",
  cc: "cpp",
  cxx: "cpp",
  hpp: "cpp",
  cs: "csharp",
  php: "php",
  swift: "swift",
  kt: "kotlin",
  html: "html",
  htm: "html",
  css: "css",
  scss: "scss",
  less: "less",
  sass: "scss",
  json: "json",
  jsonc: "json",
  yaml: "yaml",
  yml: "yaml",
  xml: "xml",
  svg: "xml",
  md: "markdown",
  markdown: "markdown",
  sh: "shell",
  bash: "shell",
  zsh: "shell",
  sql: "sql",
  ini: "ini",
  toml: "ini",
  conf: "ini",
  txt: "plaintext",
  vue: "html",
  svelte: "html",
  lua: "lua",
  r: "r",
  dart: "dart",
  fs: "fsharp",
  pl: "perl",
};
const _extLangMap = {},
  _extFileIcons = {}; // filled by extension "languages" & "fileIcons" contributions
function langFromName(name) {
  const e = name.includes(".") ? name.split(".").pop().toLowerCase() : "";
  return _extLangMap[e] || LANG_MAP[e] || "plaintext";
}
function fileIcon(name) {
  const e = (name.includes(".") ? name.split(".").pop() : "").toLowerCase();
  if (_extFileIcons[e]) return _extFileIcons[e];
  const m = {
    js: "JS",
    jsx: "JSX",
    ts: "TS",
    tsx: "TSX",
    mjs: "JS",
    cjs: "JS",
    py: "PY",
    json: "{}",
    html: "<>",
    htm: "<>",
    css: "#",
    scss: "#",
    less: "#",
    md: "MD",
    txt: "TXT",
    java: "JV",
    go: "GO",
    rs: "RS",
    rb: "RB",
    php: "PHP",
    c: "C",
    cpp: "C+",
    h: "H",
    cs: "C#",
    swift: "SW",
    kt: "KT",
    vue: "V",
    svelte: "SV",
    sql: "SQL",
    sh: "SH",
    bat: "BAT",
    ps1: "PS",
    yaml: "YML",
    yml: "YML",
    xml: "XML",
    toml: "TOML",
    ini: "INI",
    conf: "CFG",
    svg: "SVG",
    png: "IMG",
    jpg: "IMG",
    jpeg: "IMG",
    gif: "IMG",
    webp: "IMG",
    ico: "IMG",
    bmp: "IMG",
    mp3: "AUD",
    wav: "AUD",
    ogg: "AUD",
    flac: "AUD",
    mp4: "VID",
    webm: "VID",
    mov: "VID",
    mkv: "VID",
    zip: "ZIP",
    rar: "ZIP",
    "7z": "ZIP",
    env: "ENV",
    gitignore: "GIT",
    lock: "LCK",
    map: "MAP",
    ttf: "FNT",
    woff: "FNT",
    woff2: "FNT",
  };
  if (m[e]) return m[e];
  if (!e) return "FILE";
  return e.slice(0, 4).toUpperCase();
}

function extOf(name) {
  return name.includes(".") ? name.split(".").pop().toLowerCase() : "";
}
const IMAGE_EXTS = new Set([
  "png",
  "jpg",
  "jpeg",
  "gif",
  "webp",
  "bmp",
  "ico",
  "cur",
  "avif",
  "svg",
]);
const AUDIO_EXTS = new Set([
  "mp3",
  "wav",
  "ogg",
  "oga",
  "m4a",
  "flac",
  "aac",
  "opus",
  "weba",
]);
const VIDEO_EXTS = new Set(["mp4", "m4v", "webm", "mov", "mkv"]);
const MIME_BY_EXT = {
  png: "image/png",
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  gif: "image/gif",
  webp: "image/webp",
  bmp: "image/bmp",
  ico: "image/x-icon",
  cur: "image/x-icon",
  avif: "image/avif",
  svg: "image/svg+xml",
  mp3: "audio/mpeg",
  wav: "audio/wave",
  ogg: "audio/ogg",
  oga: "audio/ogg",
  m4a: "audio/mp4",
  flac: "audio/flac",
  aac: "audio/aac",
  opus: "audio/opus",
  weba: "audio/webm",
  mp4: "video/mp4",
  m4v: "video/mp4",
  webm: "video/webm",
  mov: "video/quicktime",
  mkv: "video/x-matroska",
};
function mediaKindOf(name) {
  const e = extOf(name);
  if (IMAGE_EXTS.has(e)) return "image";
  if (AUDIO_EXTS.has(e)) return "audio";
  if (VIDEO_EXTS.has(e)) return "video";
  return null;
}
/* Read any file: media types become data URLs so they can be viewed, everything else stays text */
async function readFileSmart(file, nameHint) {
  nameHint = nameHint || file.name;
  const kind = mediaKindOf(nameHint);
  if (kind && extOf(nameHint) !== "svg") {
    // svg stays editable text
    try {
      const dataUrl = await new Promise((res, rej) => {
        const r = new FileReader();
        r.onload = () => res(r.result);
        r.onerror = rej;
        r.readAsDataURL(file);
      });
      return {
        content: String(dataUrl),
        binary: true,
        mime:
          MIME_BY_EXT[extOf(nameHint)] ||
          file.type ||
          "application/octet-stream",
      };
    } catch (e) {
      /* fall through to text */
    }
  }
  const content = await file.text();
  return { content, binary: false, mime: "" };
}
/* Best <img>/<audio>/<video> source for a node (data URL, or svg text wrapped) */
function mediaSrcFor(node) {
  const c = node.content || "";
  if (c.startsWith("data:")) return c;
  if (extOf(node.name) === "svg")
    return "data:image/svg+xml;utf8," + encodeURIComponent(c);
  return "";
}

/* ---------- state ---------- */
