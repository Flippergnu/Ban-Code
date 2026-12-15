import React from "react";
import { useStore } from "../core/store";
import { validateManifest, normalizeManifest, collectContributions } from "../core/extensions";

export default function ExtensionsPanel() {
  const extensions = useStore((st) => st.extensions);
  const installExtension = useStore((st) => st.installExtension);
  const uninstallExtension = useStore((st) => st.uninstallExtension);
  const toast = useStore((st) => st.toast);
  const openPalette = useStore((st) => st.openPalette);
  const contrib = collectContributions(extensions);

  const pick = () => {
    const input = document.createElement("input");
    input.type = "file";
    input.accept = ".json,application/json";
    input.onchange = async () => {
      if (!input.files?.[0]) return;
      try {
        const raw = JSON.parse(await input.files[0].text());
        const err = validateManifest(raw);
        if (err) return toast(`Not an extension: ${err}`, "err");
        installExtension(normalizeManifest(raw));
        toast(`Installed "${raw.name}" 🧩`, "ok");
      } catch (e) {
        toast(`Failed to read extension: ${e.message}`, "err");
      }
    };
    input.click();
  };

  return (
    <div className="ext-panel">
      <div className="ext-actions">
        <button className="btn primary" onClick={pick}>Install from .json…</button>
        <button className="btn" onClick={() => openPalette("cmd")}>Run extension command…</button>
      </div>
      <div className="ext-summary">
        {extensions.length} extension(s) · {contrib.commands.length} commands · {contrib.themes.length} theme(s)
      </div>
      {!extensions.length && (
        <div className="exp-empty">
          No extensions installed.<br /><br />
          Extensions are plain <code>.json</code> manifests — drag one into the window,
          or grab one from the <code>extensions/</code> folder in the Ban Code repo.
        </div>
      )}
      {extensions.map((e) => (
        <div key={e.id} className="ext-card">
          <div className="ext-head">
            <span className="ext-icon">{e.icon || "🧩"}</span>
            <span className="ext-name">{e.name}</span>
            <span className="ext-ver">v{e.version}</span>
          </div>
          <div className="ext-desc">{e.description}</div>
          <div className="ext-meta">
            {e.publisher} · {Object.keys(e.contributes).join(", ") || "no contributions"}
          </div>
          <button className="btn danger" onClick={() => uninstallExtension(e.id)}>Uninstall</button>
        </div>
      ))}
    </div>
  );
}
