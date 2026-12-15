import React, { useEffect, useRef, useState } from "react";
import { useStore } from "../core/store";
import { allFiles, pathIndex } from "../core/store";
import { runTerminalCommand, makeCommandContext } from "../core/terminal";
import { collectContributions, runCommandById } from "../core/extensions";

export default function Terminal() {
  const s = useStore();
  const [input, setInput] = useState("");
  const [histIdx, setHistIdx] = useState(-1);
  const bodyRef = useRef(null);
  const inputRef = useRef(null);

  const contrib = collectContributions(s.extensions);
  const runCmd = async (id, arg) => {
    await runCommandById(contrib.commands, id, arg);
  };
  const ctx = makeCommandContext(contrib.terminalCommands, runCmd);

  /* append-only scrolling: scroll to bottom when lines change; no focus steal
   * (v4 bug #20 fixed — the terminal never yanks focus from the editor) */
  useEffect(() => {
    bodyRef.current?.scrollTo({ top: bodyRef.current.scrollHeight });
  }, [s.termLines]);

  const submit = async () => {
    const value = input;
    setInput("");
    setHistIdx(-1);
    if (!value.trim()) return;
    const hist = [...s.termHistory, value];
    useStore.setState({ termHistory: hist });
    await runTerminalCommand(value, ctx);
  };

  const onKeyDown = (e) => {
    if (e.key === "Enter") { e.preventDefault(); submit(); return; }
    if (e.key === "ArrowUp") {
      e.preventDefault();
      const hist = s.termHistory;
      if (!hist.length) return;
      const idx = histIdx === -1 ? hist.length - 1 : Math.max(0, histIdx - 1);
      setHistIdx(idx);
      setInput(hist[idx]);
      return;
    }
    if (e.key === "ArrowDown") {
      e.preventDefault();
      if (histIdx === -1) return;
      const idx = histIdx + 1;
      if (idx >= s.termHistory.length) { setHistIdx(-1); setInput(""); }
      else { setHistIdx(idx); setInput(s.termHistory[idx]); }
    }
    if (e.key === "Tab") {
      e.preventDefault();
      setInput(tabComplete(input, contrib));
    }
  };

  const height = 260;

  return (
    <div className="terminal open" style={{ height }}>
      <div className="term-head">
        <span className="term-dot" />
        <span className="term-title">Terminal</span>
        <span className="term-mode">{s.fsMode ? "disk" : "local"}</span>
        {useStore.getState().bridge && <span className="term-mode bridge">bridge</span>}
        <span className="c" />
        <button className="tbtn" title="Clear" onClick={() => useStore.setState({ termLines: [] })}>clear</button>
        <button className="tbtn" title="Hide (Ctrl+`)" onClick={() => s.toggleTerminal()}>✕</button>
      </div>
      <div className="term-body" ref={bodyRef} onClick={() => inputRef.current?.focus()}>
        {s.termLines.map((l, i) => (
          <div key={i} className={`term-line ${l.cls}`}>{l.text}</div>
        ))}
        <div className="term-inputline">
          <span className="term-prompt">❯</span>
          <input
            ref={inputRef}
            className="term-input"
            value={input}
            spellCheck={false}
            autoCapitalize="off"
            autoComplete="off"
            placeholder="type help — try `christmas` 🎄"
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={onKeyDown}
          />
        </div>
      </div>
    </div>
  );
}

/* tab completion: commands, then file names */
function tabComplete(input, contrib) {
  const parts = input.split(/\s+/);
  if (parts.length === 1) {
    const names = ["help", "ls", "tree", "cat", "head", "tail", "touch", "mkdir", "rm", "open", "wc", "grep", "find", "echo", "pwd", "date", "theme", "ext", "history", "clear", "snow", "christmas", "connect", "disconnect",
      ...contrib.terminalCommands.map((c) => c.name)];
    const hits = names.filter((n) => n.startsWith(parts[0].toLowerCase()));
    if (hits.length === 1) return hits[0] + " ";
    if (hits.length > 1) useStore.getState().termPrint(hits.join("  "), "t-sys");
    return input;
  }
  /* complete the last word against file paths */
  const s = useStore.getState();
  const { allFiles, pathIndex } = storeHelpers();
  const prefix = parts[parts.length - 1].toLowerCase();
  const paths = pathIndex(s.files);
  const hits = [];
  for (const f of allFiles(s.files)) {
    const p = (paths.get(f.id) || f.name).toLowerCase();
    if (p.startsWith(prefix)) hits.push(paths.get(f.id) || f.name);
    if (hits.length > 30) break;
  }
  if (hits.length === 1) {
    parts[parts.length - 1] = hits[0];
    return parts.join(" ") + " ";
  }
  if (hits.length > 1) s.termPrint(hits.slice(0, 20).join("  "), "t-sys");
  return input;
}

function storeHelpers() {
  return { allFiles, pathIndex };
}
