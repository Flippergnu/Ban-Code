import { describe, it, expect } from "vitest";
import {
  allFiles, findNodeByPath, buildTreeFromFlat, flattenTree, uniqueName, sortNodes, pathIndex,
} from "../src/core/store";
import { useStore } from "../src/core/store";
import { runTerminalCommand, makeCommandContext } from "../src/core/terminal";
import { fuzzyScore, fuzzyIndices, fuzzyFilter } from "../src/core/fuzzy";
import { segmentsFor, escRegex } from "../src/core/search";
import { zipFiles, unzipFiles } from "../src/core/zip";
import { daysUntilChristmas, makeFlakes } from "../src/core/xmas";
import { langFor, fileIcon, isBinaryName, mediaKind, extOf } from "../src/core/languages";
import { validateManifest, normalizeManifest, collectContributions } from "../src/core/extensions";
import { BUILTIN_THEMES, cssVarsFor } from "../src/core/themes";
import { DEFAULT_SETTINGS } from "../src/core/defaults";

describe("tree ops", () => {
  const tree = buildTreeFromFlat([
    { path: "README.md", content: "hi" },
    { path: "src/app.js", content: "console.log(1)" },
    { path: "src/core/engine.js", content: "x" },
    { path: "img/logo.png", content: "", binary: true },
  ]);

  it("nests files by path", () => {
    expect(tree.length).toBe(3); // README.md + src + img
    const src = tree.find((n) => n.name === "src");
    expect(src.type).toBe("folder");
    expect(src.children.length).toBe(2); // app.js + core/
    const core = src.children.find((n) => n.name === "core");
    expect(core.children.map((c) => c.name)).toContain("engine.js");
  });

  it("allFiles finds nested files (v4 bug #14 fixed)", () => {
    const files = allFiles(tree);
    expect(files.map((f) => f.name)).toEqual(
      expect.arrayContaining(["app.js", "engine.js", "README.md", "logo.png"])
    );
    expect(files.length).toBe(4);
  });

  it("resolves paths back from the tree", () => {
    const paths = pathIndex(tree);
    const engine = allFiles(tree).find((f) => f.name === "engine.js");
    expect(paths.get(engine.id)).toBe("src/core/engine.js");
  });

  it("round-trips flatten → build", () => {
    const flat = flattenTree(tree);
    const tree2 = buildTreeFromFlat(flat);
    expect(flattenTree(tree2)).toEqual(flat);
  });

  it("findNodeByPath is case-insensitive", () => {
    expect(findNodeByPath(tree, "readme.md").name).toBe("README.md");
    expect(findNodeByPath(tree, "SRC/app.js").name).toBe("app.js");
    expect(findNodeByPath(tree, "missing.js")).toBeNull();
  });

  it("uniqueName avoids collisions", () => {
    const children = [{ name: "a.txt" }, { name: "a 2.txt" }];
    expect(uniqueName(children, "a.txt")).toBe("a 3.txt");
    expect(uniqueName(children, "b.txt")).toBe("b.txt");
  });

  it("sortNodes puts folders first", () => {
    const sorted = sortNodes([{ name: "z.js", type: "file" }, { name: "a", type: "folder" }]);
    expect(sorted[0].type).toBe("folder");
  });
});

describe("fuzzy matcher", () => {
  it("matches sub sequences", () => {
    expect(fuzzyScore("toggleWordWrap", "tww")).not.toBeNull();
    expect(fuzzyScore("toggleWordWrap", "zzz")).toBeNull();
  });
  it("prefers prefix and boundary matches", () => {
    expect(fuzzyScore("terminal", "term")).toBeGreaterThan(fuzzyScore("intermodal", "term"));
  });
  it("fuzzyIndices returns highlight positions", () => {
    expect(fuzzyIndices("abc", "ac")).toEqual([0, 2]);
    expect(fuzzyIndices("abc", "d")).toBeNull();
  });
  it("fuzzyFilter sorts best first", () => {
    const out = fuzzyFilter(
      [{ n: "snow" }, { n: "showSnowToggle" }, { n: "no" }],
      "snow",
      (x) => x.n
    );
    expect(out[0].n).toBe("snow");
  });
});

describe("search segments (v4 bug #19 fixed)", () => {
  it("highlights raw & without breaking on entities", () => {
    const segs = segmentsFor("a && b <c>", "&");
    const hits = segs.filter((s) => s.hit);
    expect(hits.length).toBe(2);
    expect(segs.map((s) => s.text).join("")).toBe("a && b <c>");
  });
  it("is case-insensitive by default", () => {
    expect(segmentsFor("Hello World", "world").filter((s) => s.hit).length).toBe(1);
  });
  it("escapes regex metacharacters", () => {
    expect(escRegex("a.b")).toBe("a\\.b");
    expect(segmentsFor("x*y", "*").filter((s) => s.hit).length).toBe(1);
  });
});

describe("zip round-trip", () => {
  it("stores and reads back entries", () => {
    const files = [
      { path: "a.txt", content: "hello world" },
      { path: "src/b.js", content: "let x = 1;\n".repeat(50) },
    ];
    const bytes = zipFiles(files);
    expect(bytes[0]).toBe(0x50); // "P" of PK
    const out = unzipFiles(bytes);
    expect(out.length).toBe(2);
    const a = out.find((e) => e.path === "a.txt");
    expect(new TextDecoder().decode(a.data)).toBe("hello world");
    const b = out.find((e) => e.path === "src/b.js");
    expect(new TextDecoder().decode(b.data).length).toBe(550); // "let x = 1;\n" × 50
  });
});

describe("christmas helpers 🎄", () => {
  it("counts down to Dec 25", () => {
    expect(daysUntilChristmas(new Date(2026, 11, 25))).toBe(0);
    expect(daysUntilChristmas(new Date(2026, 11, 24))).toBe(1);
    expect(daysUntilChristmas(new Date(2026, 11, 26))).toBeGreaterThan(300);
    expect(daysUntilChristmas(new Date(2026, 0, 1))).toBeGreaterThan(300);
  });
  it("makes flakes with valid params", () => {
    const flakes = makeFlakes(10);
    expect(flakes.length).toBe(10);
    for (const f of flakes) {
      expect(f.left).toBeGreaterThanOrEqual(0);
      expect(f.left).toBeLessThanOrEqual(100);
      expect(f.size).toBeGreaterThan(0);
    }
  });
});

describe("languages", () => {
  it("maps extensions to Monaco languages", () => {
    expect(langFor("app.tsx")).toBe("typescript");
    expect(langFor("Dockerfile")).toBe("dockerfile");
    expect(langFor("style.scss")).toBe("scss");
    expect(langFor("data.yaml")).toBe("yaml");
    expect(langFor("unknown.xyz")).toBe("plaintext");
  });
  it("classifies binaries and media", () => {
    expect(isBinaryName("x.png")).toBe(true);
    expect(isBinaryName("x.js")).toBe(false);
    expect(mediaKind("song.mp3")).toBe("audio");
    expect(mediaKind("clip.mkv")).toBe("video");
    expect(mediaKind("pic.gif")).toBe("image");
    expect(mediaKind("code.js")).toBeNull();
    expect(extOf("archive.tar.gz")).toBe("gz");
  });
  it("gives friendly icons", () => {
    expect(fileIcon("package.json")).toBe("📦");
    expect(fileIcon("main.py")).toBe("🐍");
    expect(fileIcon("weird.zz")).toBe("📄");
  });
});

describe("extensions", () => {
  const manifest = {
    id: "test-pack", name: "Test Pack", version: "2.0",
    contributes: {
      themes: [{ id: "my-theme", label: "My Theme", kind: "dark" }],
      commands: [{ id: "say-hi", title: "Say Hi", action: "javascript", arg: "ban.toast('hi')" }],
      terminalCommands: [{ name: "report", output: "all good" }],
      fileIcons: { log: "📋" },
      statusBarItems: [{ id: "sb", text: "hello" }],
      menus: { file: [{ label: "Do thing", command: "say-hi" }] },
    },
  };
  it("accepts valid manifests", () => {
    expect(validateManifest(manifest)).toBeNull();
  });
  it("rejects non-extensions", () => {
    expect(validateManifest(null)).toBeTruthy();
    expect(validateManifest({ name: "x" })).toBeTruthy();
    expect(validateManifest({ name: "legacy", contributes: { files: [] } })).toContain("legacy");
  });
  it("normalizes missing fields", () => {
    const n = normalizeManifest({ name: "My Ext" });
    expect(n.id).toBe("my-ext");
    expect(n.version).toBe("1.0.0");
    expect(n.contributes).toEqual({});
  });
  it("aggregates contributions", () => {
    const c = collectContributions([normalizeManifest(manifest)]);
    expect(c.themes[0].id).toBe("my-theme");
    expect(c.commands[0].id).toBe("say-hi");
    expect(c.terminalCommands[0].name).toBe("report");
    expect(c.menus.file.length).toBe(1);
    expect(c.fileIcons.log).toBe("📋");
  });

  it("normalizes v4 object-shaped terminalCommands", () => {
    const m = normalizeManifest({ name: "Git Tools", contributes: { terminalCommands: { "git-status": "Clean ✓", "git-branch": { output: "main" } } } });
    const c = collectContributions([m]);
    expect(c.terminalCommands.length).toBe(2);
    expect(c.terminalCommands.find((t) => t.name === "git-status").output).toBe("Clean ✓");
    expect(c.terminalCommands.find((t) => t.name === "git-branch").output).toBe("main");
  });

  it("normalizes v4 array-shaped menus with custom top-level menus", () => {
    const m = normalizeManifest({
      name: "Studio",
      contributes: {
        menus: [
          { menu: "view", items: [{ command: "a.b", title: "In View" }] },
          { label: "🎨 Studio", items: [{ command: "a.c", title: "Party" }] },
        ],
      },
    });
    const c = collectContributions([m]);
    expect(c.menus.view.length).toBe(1);
    expect(c.menus["🎨 Studio"].length).toBe(1);
  });

  it("aggregates views and activity bar buttons", () => {
    const m = normalizeManifest({ name: "P", contributes: {
      views: [{ id: "p.panel", title: "Panel", html: "<b>hi</b>" }],
      activityBarButtons: [{ id: "pb", icon: "💠", view: "p.panel" }],
    } });
    const c = collectContributions([m]);
    expect(c.views[0].id).toBe("p.panel");
    expect(c.activityBarButtons[0].view).toBe("p.panel");
  });
});

describe("themes", () => {
  it("exposes four built-in themes including the Christmas one", () => {
    expect(Object.keys(BUILTIN_THEMES)).toEqual(
      expect.arrayContaining(["ban-dark", "ban-light", "ban-contrast", "ban-frost"])
    );
    expect(BUILTIN_THEMES["ban-frost"].label).toContain("Christmas");
  });
  it("generates css vars for every builtin theme", () => {
    for (const id of Object.keys(BUILTIN_THEMES)) {
      const vars = cssVarsFor(id, []);
      expect(Object.keys(vars).length).toBeGreaterThan(10);
      expect(vars["--bg"]).toMatch(/^#/);
    }
  });
  it("built-in themes never get extension color overlays", () => {
    const ext = normalizeManifest({ name: "Skinz", contributes: { ui: { colors: { "--accent": "#ff0000" } } } });
    expect(cssVarsFor("ban-dark", [ext])["--accent"]).toBe("#007acc");
  });
});

describe("defaults", () => {
  it("includes the 5.0 settings", () => {
    expect(DEFAULT_SETTINGS.autoCloseBrackets).toBe(true);
    expect(DEFAULT_SETTINGS.snow).toBe(false);
    expect(DEFAULT_SETTINGS.xmasCountdown).toBe(true);
  });
});

describe("settings ↔ UI sync (5.0.2 regressions)", () => {
  const st = () => useStore.getState();

  it("setSetting('zenMode') drives the live zen flag", () => {
    st().setSetting("zenMode", true);
    expect(st().zen).toBe(true);
    st().setSetting("zenMode", false);
    expect(st().zen).toBe(false);
  });

  it("setSetting('snow') drives the live snow flag", () => {
    st().setSetting("snow", true);
    expect(st().snow).toBe(true);
    st().setSetting("snow", false);
    expect(st().snow).toBe(false);
  });

  it("toggleZen keeps settings.zenMode (and the checkbox) in sync", () => {
    const before = st().zen;
    st().toggleZen();
    expect(st().settings.zenMode).toBe(!before);
    st().toggleZen();
    expect(st().settings.zenMode).toBe(before);
  });

  it("toggleSnow keeps settings.snow in sync", () => {
    const before = st().snow;
    st().toggleSnow();
    expect(st().settings.snow).toBe(!before);
    st().toggleSnow();
    expect(st().settings.snow).toBe(before);
  });

  it("resetSettings also exits zen and turns snow off", () => {
    st().setSetting("zenMode", true);
    st().setSetting("snow", true);
    st().resetSettings();
    expect(st().zen).toBe(false);
    expect(st().snow).toBe(false);
    expect(st().settings.zenMode).toBe(false);
    expect(st().settings.snow).toBe(false);
  });

  it("installExtension applies declared settingsDefaults for untouched keys", () => {
    const m = {
      name: "Prefs Pack",
      contributes: { settingsDefaults: { minimap: false, zenMode: true } },
    };
    expect(st().settings.minimap).toBe(true); // untouched → overridden
    st().installExtension(m);
    expect(st().settings.minimap).toBe(false);
    expect(st().extensions.some((e) => e.name === "Prefs Pack")).toBe(true);
    st().uninstallExtension("prefs-pack");
    st().resetSettings();
    expect(st().settings.minimap).toBe(true);
  });

  it("terminal `snow` reports the post-toggle state (not the stale one)", async () => {
    const ctx = makeCommandContext([], null);
    const before = st().snow;
    await runTerminalCommand("snow", ctx);
    const after = st().snow;
    expect(after).toBe(!before);
    const last = st().termLines.at(-1);
    if (after) expect(last.text).toContain("falling");
    else expect(last.text).toBe("snow stopped");
    await runTerminalCommand("snow", ctx); // restore
    expect(st().snow).toBe(before);
  });
});
