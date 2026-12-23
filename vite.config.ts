import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { createRequire } from "node:module";
import { resolve } from "node:path";

// The login screen: a static bundle that screenhost shows full-screen (docs/screenhost.md). Relative base, so it
// loads from file:// out of the Nix store. @chris/brand is the brand repo (the Vessel logo; kept out of ui), so it
// is not an npm dependency: BRAND_DIR points at a checkout (default ../brand; the Nix build gives its copy). Its
// own imports (gsap) resolve from this project.
const here = import.meta.dirname;
const brand = resolve(here, process.env.BRAND_DIR ?? "../brand");
const require = createRequire(import.meta.url);

export default defineConfig({
  plugins: [react(), tailwindcss()],
  root: "app",
  base: "./",
  resolve: {
    alias: {
      "@chris/brand": resolve(brand, "src/index.ts"),
      gsap: require.resolve("gsap"),
    },
    dedupe: ["react", "react-dom"],
  },
  build: { outDir: "../dist", emptyOutDir: true },
  clearScreen: false,
  server: { host: "127.0.0.1", port: 1441, strictPort: true, fs: { allow: [here, brand] } },
});
