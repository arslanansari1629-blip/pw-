import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// https://vitejs.dev/config/
export default defineConfig({
  plugins: [react()],
  server: {
    host: true,
    port: 5173,
    // Allow the Arena/Vercel preview proxies to reach the dev server.
    allowedHosts: true,
  },
  preview: {
    host: true,
    port: 4173,
    allowedHosts: true,
  },
  // Output the SPA build to dist/ (wrangler serves this as static assets).
  build: {
    outDir: "dist",
  },
});
