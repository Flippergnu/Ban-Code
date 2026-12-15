import React from "react";
import { useStore } from "../core/store";
import { SETTING_META } from "../core/defaults";
import { BUILTIN_THEMES } from "../core/themes";
import { collectContributions } from "../core/extensions";

export default function SettingsPanel() {
  const settings = useStore((st) => st.settings);
  const setSetting = useStore((st) => st.setSetting);
  const resetSettings = useStore((st) => st.resetSettings);
  const toast = useStore((st) => st.toast);
  const extensions = useStore((st) => st.extensions);
  const extThemes = collectContributions(extensions).themes;

  return (
    <div className="settings-panel">
      <div className="settings-group">
        <button className="btn danger" onClick={() => { resetSettings(); toast("Settings reset to defaults", "ok"); }}>
          Reset to defaults
        </button>
      </div>
      {SETTING_META.map((m) => {
        if (m.type === "skip") return null;
        if (m.type === "theme") {
          return (
            <div key={m.key} className="setting-row">
              <label>{m.label}</label>
              <select value={settings.theme} onChange={(e) => setSetting("theme", e.target.value)}>
                <optgroup label="Built-in">
                  {Object.entries(BUILTIN_THEMES).map(([id, t]) => (
                    <option key={id} value={id}>{t.label}</option>
                  ))}
                </optgroup>
                {extThemes.length > 0 && (
                  <optgroup label="Extensions">
                    {extThemes.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
                  </optgroup>
                )}
              </select>
            </div>
          );
        }
        if (m.type === "bool") {
          return (
            <div key={m.key} className="setting-row">
              <label>{m.label}</label>
              <input type="checkbox" checked={!!settings[m.key]} onChange={(e) => setSetting(m.key, e.target.checked)} />
            </div>
          );
        }
        if (m.type === "number") {
          return (
            <div key={m.key} className="setting-row">
              <label>{m.label}</label>
              <input
                type="number"
                min={m.min}
                max={m.max}
                value={settings[m.key]}
                onChange={(e) => setSetting(m.key, Number(e.target.value))}
              />
            </div>
          );
        }
        if (m.type === "choice") {
          return (
            <div key={m.key} className="setting-row">
              <label>{m.label}</label>
              <select value={settings[m.key]} onChange={(e) => setSetting(m.key, e.target.value)}>
                {m.choices.map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </div>
          );
        }
        return null;
      })}
    </div>
  );
}
