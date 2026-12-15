import React from "react";
import { useStore } from "../core/store";
import { collectContributions } from "../core/extensions";

const VIEWS = [
  { id: "explorer", icon: "📁", label: "Explorer" },
  { id: "search", icon: "🔍", label: "Search" },
  { id: "extensions", icon: "🧩", label: "Extensions" },
  { id: "settings", icon: "⚙️", label: "Settings" },
  { id: "notes", icon: "📝", label: "Notes" },
];

export default function ActivityBar() {
  const view = useStore((st) => st.sidebarView);
  const visible = useStore((st) => st.sidebarVisible);
  const setSidebarView = useStore((st) => st.setSidebarView);
  const toggleTerminal = useStore((st) => st.toggleTerminal);
  const terminalVisible = useStore((st) => st.terminalVisible);
  const toggleSnow = useStore((st) => st.toggleSnow);
  const snow = useStore((st) => st.snow);
  const extensions = useStore((st) => st.extensions);
  const extButtons = collectContributions(extensions).activityBarButtons;

  return (
    <div className="activitybar">
      {VIEWS.map((v) => (
        <button
          key={v.id}
          className={`act-btn ${view === v.id && visible ? "on" : ""}`}
          title={v.label}
          onClick={() => setSidebarView(v.id)}
        >
          {v.icon}
        </button>
      ))}
      {/* extension-contributed sidebar panels (v4 parity) */}
      {extButtons.map((b) => (
        <button
          key={b.id}
          className={`act-btn ${view === `extview:${b.view}` && visible ? "on" : ""}`}
          title={b.label || b.id}
          onClick={() => setSidebarView(`extview:${b.view}`)}
        >
          {b.icon || "🧩"}
        </button>
      ))}
      <div className="act-spacer" />
      <button className={`act-btn ${snow ? "snow-on" : ""}`} title="❄️ Toggle snowfall (Ctrl+Shift+.)" onClick={toggleSnow}>
        {snow ? "❄️" : "🎄"}
      </button>
      <button className={`act-btn ${terminalVisible ? "on" : ""}`} title="Terminal (Ctrl+`)" onClick={toggleTerminal}>
        ▶_
      </button>
    </div>
  );
}
