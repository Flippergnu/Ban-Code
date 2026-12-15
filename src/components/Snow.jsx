import React, { useMemo } from "react";
import { makeFlakes } from "../core/xmas";

/* ❄️ Christmas 5.0 — CSS-animated snowfall overlay. Purely decorative,
 * pointer-events: none, and disabled automatically for reduced motion. */
export default function Snow() {
  const flakes = useMemo(() => makeFlakes(70), []);
  return (
    <div className="snow-overlay" aria-hidden="true">
      {flakes.map((f, i) => (
        <span
          key={i}
          className="flake"
          style={{
            left: `${f.left}%`,
            fontSize: `${f.size}px`,
            opacity: f.opacity,
            animationDuration: `${f.duration}s`,
            animationDelay: `${f.delay}s`,
            "--drift": `${f.drift}px`,
          }}
        >
          {f.glyph}
        </span>
      ))}
    </div>
  );
}
