import React, { useEffect, useRef } from "react";
import { useStore } from "../core/store";

export default function ContextMenu() {
  const menu = useStore((st) => st.contextMenu);
  const close = useStore((st) => st.closeContextMenu);
  const ref = useRef(null);

  useEffect(() => {
    const onDown = (e) => {
      if (!ref.current?.contains(e.target)) close();
    };
    const onKey = (e) => { if (e.key === "Escape") close(); };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [close]);

  if (!menu) return null;
  const x = Math.min(menu.x, window.innerWidth - 220);
  const y = Math.min(menu.y, window.innerHeight - menu.items.length * 32 - 16);
  return (
    <div className="ctx-menu" ref={ref} style={{ left: x, top: y }}>
      {menu.items.map((item, i) =>
        item.sep ? (
          <div key={i} className="menu-sep" />
        ) : (
          <button
            key={i}
            className="menu-item"
            onClick={() => {
              close();
              try { item.run(); } catch (e) { useStore.getState().toast(e.message, "err"); }
            }}
          >
            {item.label}
          </button>
        )
      )}
    </div>
  );
}
