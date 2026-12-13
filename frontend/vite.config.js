import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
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
          react: ["react", "react-dom", "react-router-dom"]
        }
      }
    }
  }
});
