import React from "react";
import { useStore } from "../core/store";
import { collectContributions } from "../core/extensions";
import Explorer from "./Explorer.jsx";
import SearchPanel from "./SearchPanel.jsx";
import ExtensionsPanel from "./ExtensionsPanel.jsx";
import SettingsPanel from "./SettingsPanel.jsx";
import NotesPanel from "./NotesPanel.jsx";

export default function Sidebar() {
  const view = useStore((st) => st.sidebarView);
  const extensions = useStore((st) => st.extensions);
  const contrib = collectContributions(extensions);

  if (view.startsWith("extview:")) {
    const id = view.slice("extview:".length);
    const v = contrib.views.find((x) => x.id === id);
    return (
      <div className="sidebar">
        <div className="side-head">{v?.title || id}</div>
        <div className="side-body ext-view" dangerouslySetInnerHTML={{ __html: v?.html || "<p>Empty panel</p>" }} />
      </div>
    );
  }

  const HEADS = { explorer: "Explorer", search: "Search", extensions: "Extensions", settings: "Settings", notes: "Notes" };
  return (
    <div className="sidebar">
      <div className="side-head">{HEADS[view] || view}</div>
      <div className="side-body">
        {view === "explorer" && <Explorer />}
        {view === "search" && <SearchPanel />}
        {view === "extensions" && <ExtensionsPanel />}
        {view === "settings" && <SettingsPanel />}
        {view === "notes" && <NotesPanel />}
      </div>
    </div>
  );
}
