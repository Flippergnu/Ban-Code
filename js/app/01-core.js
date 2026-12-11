/* === js/app/01-core.js — Core helpers: DOM shorthands, toast, localStorage wrapper, Monaco loader === */

/* ---------- helpers ---------- */
const APP_VERSION = "4.0.0";
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
const uid = () =>
  "n" + Math.random().toString(36).slice(2, 9) + Date.now().toString(36);
const esc = (s) =>
  String(s ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const MONO =
  "ui-monospace,SFMono-Regular,'JetBrains Mono','Fira Code',Consolas,Monaco,monospace";
let _toastSeq = 0;
function toast(msg, type = "info", ms = 2600) {
  const el = document.createElement("div");
  el.className = "toast " + type;
  el.textContent = msg;
  $("#toasts").appendChild(el);
  setTimeout(() => {
    el.classList.add("out");
    setTimeout(() => {
      if (el.parentNode) el.parentNode.removeChild(el);
    }, 260);
  }, ms);
}
const LS = {
  get(k, d) {
    try {
      const v = localStorage.getItem("ban." + k);
      return v == null ? d : JSON.parse(v);
    } catch (e) {
      return d;
    }
  },
  set(k, v) {
    try {
      localStorage.setItem("ban." + k, JSON.stringify(v));
    } catch (e) {}
  },
  del(k) {
    try {
      localStorage.removeItem("ban." + k);
    } catch (e) {}
  },
};

/* ---------- global switch helper ---------- */
function sw(sel, cb) {
  const el = $(sel);
  if (!el) return;
  el.onclick = () => {
    el.classList.toggle("on");
    cb(el.classList.contains("on"));
  };
}

/* ---------- languages ---------- */
