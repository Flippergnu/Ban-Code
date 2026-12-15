import React from "react";
import { createRoot } from "react-dom/client";
import App from "./App.jsx";
import "./styles/app.css";
import { useStore } from "./core/store";
import { runCommandById, collectContributions, createBanApi, executeAction } from "./core/extensions";
import { runTerminalCommand } from "./core/terminal";

/* Debug/testing bridge (also usable from extension devtools):
 * window.ban5.store.getState() … window.ban5.runTerminal("help") … */
window.ban5 = {
  store: useStore,
  runCommandById,
  async runTerminal(input) {
    const s = useStore.getState();
    const contrib = collectContributions(s.extensions);
    await runTerminalCommand(input, {
      contributed: contrib.terminalCommands,
      runCommand: async (id, arg) => {
        const cmd = contrib.commands.find((c) => c.id === id);
        if (cmd) await executeAction(cmd, arg, createBanApi(null), null);
      },
    });
    return useStore.getState().termLines.slice(-20);
  },
};

createRoot(document.getElementById("root")).render(<App />);
