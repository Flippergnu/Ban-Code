import React, { useMemo } from "react";
import { useStore } from "../core/store";
import { daysUntilChristmas, isChristmasDay } from "../core/xmas";
import { collectContributions } from "../core/extensions";
import { createBanApi, executeAction } from "../core/extensions";

export default function StatusBar() {
  const s = useStore();
  const file = findActive(s.files, s.activeId);
  const contrib = collectContributions(s.extensions);
  const runCmd = async (id, arg) => {
    const cmd = contrib.commands.find((c) => c.id === id);
    if (cmd) executeAction(cmd, arg, createBanApi(runCmd), runCmd);
  };

  const words = file && typeof file.content === "string" && !file.binary
    ? file.content.split(/\s+/).filter(Boolean).length
    : 0;
  const chars = file && typeof file.content === "string" ? file.content.length : 0;
  const days = daysUntilChristmas();

  return (
    <div className="statusbar">
      <button className="sb-item sb-click" title="Switch project view" onClick={() => s.setSidebarView("explorer")}>
        {s.fsMode ? "📂 disk" : "🗂️ memory"} · {s.projectName}
      </button>
      <span className="sb-item">Ln {s.cursor.line}, Col {s.cursor.col}{s.cursor.sel ? ` (${s.cursor.sel} sel)` : ""}</span>
      {file && !file.binary && <span className="sb-item">{words} words · {chars} chars</span>}
      <span className="c" />
      {/* 5.0: extension status bar items */}
      {contrib.statusBarItems.map((item) => (
        <button
          key={item.id || item.text}
          className="sb-item sb-click"
          title={item.tooltip || ""}
          onClick={() => item.command && runCmd(item.command)}
        >
          {item.text}
        </button>
      ))}
      <button className="sb-item sb-click" title="Toggle snowfall (Ctrl+Shift+.)" onClick={() => s.toggleSnow()}>
        {s.snow ? "❄️ snowing" : "🎄 snow off"}
      </button>
      {s.settings.xmasCountdown && (
        <span className="sb-item xmas">
          {isChristmasDay() ? "🎅 Merry Christmas!" : `🎄 ${days}d to Christmas`}
        </span>
      )}
      <span className="sb-item">{s.extensions.length} ext</span>
      <span className="sb-item">v5.0.2</span>
    </div>
  );
}

function findActive(nodes, id) {
  for (const n of nodes) {
    if (n.id === id) return n;
    if (n.children) {
      const f = findActive(n.children, id);
      if (f) return f;
    }
  }
  return null;
}
