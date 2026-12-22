import { defineConfig, triggers } from "cf/config";

export default defineConfig({
  worker: {
    name: "thisone-docs",
    compatibilityDate: "2026-12-08",
    assets: { notFoundHandling: "404-page" },
    // Goes before the website's own Worker, which has the whole domain.
    triggers: [triggers.fetch({ pattern: "appulse.software/thisone/docs*", zone: "appulse.software" })],
  },
});
