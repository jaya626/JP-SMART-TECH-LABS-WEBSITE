import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { copyFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { generateSitemap } from "./sitemap.js";

// Vercel serves 404.html, with a real 404 status, for any path that is not a
// file and not one of the app's routes (see vercel.json). Making it a copy of
// index.html lets the app show its own "page not found" screen there.
const notFoundPage = () => ({
  name: "jp-404-page",
  apply: "build",
  async writeBundle(options) {
    const dir = options.dir || "dist";
    await copyFile(path.join(dir, "index.html"), path.join(dir, "404.html"));
  }
});

// Writes sitemap.xml with the public pages and every active product
// (see sitemap.js).
const sitemap = () => {
  let apiBaseUrl = "";
  return {
    name: "jp-sitemap",
    apply: "build",
    configResolved(config) {
      apiBaseUrl = config.env.VITE_API_BASE_URL || "";
    },
    async writeBundle(options) {
      const dir = options.dir || "dist";
      const xml = await generateSitemap(apiBaseUrl);
      await writeFile(path.join(dir, "sitemap.xml"), xml, "utf8");
    }
  };
};

export default defineConfig({
  plugins: [react(), notFoundPage(), sitemap()],
  server: {
    port: 5173,
    open: true
  },
  build: {
    target: "es2020",
    // three.js (the 3D printer and STL viewer) is one ~550 kB chunk, but it
    // loads only on demand, after the page is already usable.
    chunkSizeWarningLimit: 600,
    rollupOptions: {
      output: {
        // React and the router change rarely: keep them in their own
        // long-cached file so app updates download less.
        manualChunks: {
          react: ["react", "react-dom", "react-dom/client", "react-router-dom"]
        }
      }
    }
  }
});
