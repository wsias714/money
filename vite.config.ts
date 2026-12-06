import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { VitePWA } from "vite-plugin-pwa";

// GitHub Pages serves a project site from /<repo>/. The workflow sets DEPLOY_TARGET.
const base = process.env.DEPLOY_TARGET === "gh-pages" ? "/money/" : "/";

export default defineConfig({
  base,
  define: { __BUILD__: JSON.stringify(new Date().toISOString().slice(5, 16).replace("T", " ")) },
  plugins: [
    react(),
    VitePWA({
      registerType: "autoUpdate",
      manifest: {
        name: "Money",
        short_name: "Money",
        description: "Overview, spending and the plan, from the CFO desk.",
        theme_color: "#22345a",
        background_color: "#f4f3ef",
        display: "standalone",
        orientation: "portrait",
        start_url: base,
        scope: base,
        icons: [
          { src: `${base}icons/money-192.png`, sizes: "192x192", type: "image/png", purpose: "any" },
          { src: `${base}icons/money-512.png`, sizes: "512x512", type: "image/png", purpose: "any" },
          { src: `${base}icons/money-maskable-512.png`, sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
      },
      // Only the app shell is precached; the figures are fetched from Dropbox at runtime.
      workbox: { globPatterns: ["**/*.{js,css,html,png,svg}"] },
    }),
  ],
});
