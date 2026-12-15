import React from "react";
import { useStore } from "../core/store";

export default function Toasts() {
  const toasts = useStore((st) => st.toasts);
  if (!toasts.length) return null;
  return (
    <div className="toasts">
      {toasts.map((t) => (
        <div key={t.id} className={`toast toast-${t.kind}`}>
          {t.text}
        </div>
      ))}
    </div>
  );
}
