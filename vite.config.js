import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import path from "path";
import fs from "fs";

export default defineConfig({
  plugins: [
    react(),
    {
      name: "dev-entry-fallback",
      configureServer(server) {
        // In dev, Vite serves root index.html (the redirect page).
        // Internally serve the real app entry at /src/index.html instead.
        server.middlewares.use((req, res, next) => {
          if (req.url === "/") {
            req.url = "/src/index.html";
          }
          next();
        });
      },
    },
    {
      name: "flatten-html-output",
      closeBundle() {
        const src = path.resolve(__dirname, "dist/src/index.html");
        const dest = path.resolve(__dirname, "dist/index.html");
        if (fs.existsSync(src)) {
          let html = fs.readFileSync(src, "utf-8");
          // Fix asset paths: ../assets/ → ./assets/ (HTML moves up one level)
          html = html.replace(/\.\.\/assets\//g, "./assets/");
          fs.writeFileSync(dest, html);
          fs.rmSync(path.dirname(src), { recursive: true });
        }
      },
    },
  ],
  base: "./",
  build: {
    rollupOptions: {
      // The actual app entry lives in src/index.html so the root index.html
      // can stay a simple redirect page (no raw JSX → no white screen).
      input: path.resolve(__dirname, "src/index.html"),
    },
    outDir: "dist",
    // Monaco is loaded from CDN by @monaco-editor/react; keep chunks readable.
    chunkSizeWarningLimit: 1200,
  },
  test: {
    environment: "jsdom",
    include: ["tests/**/*.test.js"],
  },
});
