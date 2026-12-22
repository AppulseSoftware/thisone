import thisone from "@appulse/thisone-vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  // In `pnpm dev`, every comment starts a Claude thread in this project.
  plugins: [react(), thisone()],
  // "hidden": the bundle does not link to its maps. `thisone` reads them from dist on your machine,
  // so do not deploy the .map files.
  build: { sourcemap: "hidden" },
});
