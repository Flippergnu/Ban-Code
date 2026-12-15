import React from "react";

export default function NotesPanel() {
  return (
    <div className="notes-panel">
      <h2>What's New in Ban Code 5.0</h2>
      <ul>
        <li><strong>React GUI rebuild</strong> — title bar, menus, sidebar, tabs, terminal, command palette, dialogs, status bar — all React with zustand state</li>
        <li><strong>🎄 Ban Frost theme</strong> — navy/pink holiday theme for chrome and editor</li>
        <li><strong>Snowfall overlay</strong> — toggle with Ctrl+Shift+., View menu, or Command Palette</li>
        <li><strong>`christmas` terminal command</strong> — days-until-Christmas countdown and festive facts</li>
        <li><strong>Workspace restore fixed</strong> — open folders and tabs are remembered across reloads</li>
        <li><strong>Folder import fixed</strong> — reads everything before writing; no more empty file data loss</li>
        <li><strong>Tab restore fixed</strong> — proper path ↔ id mapping for reopened tabs</li>
        <li><strong>Project export/import as .zip</strong> — File → Export Project; drop a .zip to import</li>
        <li><strong>Extension system</strong> — all v4 JSON extensions still work</li>
      </ul>
      <div className="notes-learn-more">
        <a href="https://github.com/Flippergnu/Ban-Code" target="_blank" rel="noopener noreferrer">Learn More →</a>
      </div>
    </div>
  );
}