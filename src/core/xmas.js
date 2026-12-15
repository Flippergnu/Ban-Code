/* === src/core/xmas.js — 🎄 Christmas 5.0 helpers: countdown & snow math === */

/* Days until Dec 25 (handles the rollover to next year). */
export function daysUntilChristmas(now = new Date()) {
  const y = now.getMonth() === 11 && now.getDate() > 25 ? now.getFullYear() + 1 : now.getFullYear();
  const xmas = new Date(y, 11, 25, 0, 0, 0);
  return Math.ceil((xmas - now) / 86400000);
}

export function isChristmasEve(now = new Date()) {
  return now.getMonth() === 11 && now.getDate() === 24;
}

export function isChristmasDay(now = new Date()) {
  return now.getMonth() === 11 && now.getDate() === 25;
}

/* Deterministic-ish random flake parameters for one mount. */
export function makeFlakes(n = 70) {
  const flakes = [];
  for (let i = 0; i < n; i++) {
    flakes.push({
      left: Math.random() * 100,
      size: 6 + Math.random() * 12,
      duration: 7 + Math.random() * 14,
      delay: -Math.random() * 20,
      drift: (Math.random() - 0.5) * 160,
      opacity: 0.35 + Math.random() * 0.55,
      glyph: Math.random() < 0.85 ? "❄" : Math.random() < 0.5 ? "❅" : "❆",
    });
  }
  return flakes;
}

export const FESTIVE_GREETINGS = [
  "Merry Christmas from Ban Code 5.0! 🎄",
  "Ho ho ho — v5.0 is here 🎅",
  "Frosty builds and warm commits ❄️🔥",
  "May your diffs be green this Christmas 🎄",
];
