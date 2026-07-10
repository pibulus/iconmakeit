import { sveltekit } from "@sveltejs/kit/vite";
import { defineConfig } from "vite";

export default defineConfig({
  plugins: [sveltekit()],
  server: {
    port: 3003, // Default iconmakeit dev port
    host: true,
    strictPort: true,
  },
  esbuild: {
    drop: process.env.NODE_ENV === "production" ? ["console", "debugger"] : [],
  },
  build: {
    // Never inline mascot art SVGs — <use href="data:..."> is blocked cross-origin.
    assetsInlineLimit: (file) =>
      /mascot\/art\/.*\.svg$/.test(file) ? false : undefined,
  },
});
