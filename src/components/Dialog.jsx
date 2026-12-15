import React, { useEffect, useRef, useState } from "react";
import { useStore } from "../core/store";

export default function Dialog() {
  const dialog = useStore((st) => st.dialog);
  const closeDialog = useStore((st) => st.closeDialog);
  const [value, setValue] = useState("");
  const inputRef = useRef(null);

  useEffect(() => {
    setValue(dialog?.default || "");
    setTimeout(() => inputRef.current?.focus(), 30);
  }, [dialog]);

  if (!dialog) return null;
  const submit = () => closeDialog(dialog.kind === "prompt" ? value : true);
  const cancel = () => closeDialog(dialog.kind === "prompt" ? null : false);

  return (
    <div className="modal-backdrop" onMouseDown={(e) => { if (e.target === e.currentTarget) cancel(); }}>
      <div className={`dialog ${dialog.danger ? "danger" : ""}`}>
        <div className="dialog-title">{dialog.title || "Ban Code"}</div>
        <div className="dialog-message">{dialog.message}</div>
        {dialog.kind === "prompt" && (
          <input
            ref={inputRef}
            className="dialog-input"
            value={value}
            placeholder={dialog.placeholder || ""}
            onChange={(e) => setValue(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") submit();
              if (e.key === "Escape") cancel();
            }}
          />
        )}
        <div className="dialog-btns">
          <button className="btn" onClick={cancel}>Cancel</button>
          <button className={`btn primary ${dialog.danger ? "danger" : ""}`} onClick={submit}>
            {dialog.okLabel || "OK"}
          </button>
        </div>
      </div>
    </div>
  );
}
