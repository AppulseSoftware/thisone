import cloudflare from "@astrojs/cloudflare";
import nimbus, { defineConfig as defineNimbusConfig } from "@cloudflare/nimbus-docs";
import { tableScroll } from "@cloudflare/nimbus-docs/markdown";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "astro/config";
import { docsFromRepository } from "./scripts/sync-docs.mjs";

const nimbusConfig = defineNimbusConfig({
  site: "https://appulse.software",
  title: "Thisone",
  description: "Fix your app while you’re using it.",
  locale: "en",
  github: "https://github.com/AppulseSoftware/thisone",
  socialImageAlt: "Thisone documentation",
  // The website of Appulse owns the root of the domain.
  agents: { discovery: false },
  sidebar: {
    items: [
      { label: "Use it", items: ["index", "vite", "widget", "deployed-apps", "security"] },
      { label: "Build on it", items: ["custom-ui", "backends", "cli"] },
    ],
  },
});

export default defineConfig({
  base: "/thisone/docs",
  // nimbus:adapter
  output: "static",
  adapter: cloudflare({ prerenderEnvironment: "node", imageService: "compile" }),
  session: false,
  vite: { plugins: [tailwindcss()] },
  prefetch: { prefetchAll: true, defaultStrategy: "hover" },
  integrations: [
    docsFromRepository(),
    nimbus(nimbusConfig, {
      rules: { "nimbus/frontmatter-shape": "error", "nimbus/internal-link": "error" },
      markdown: { hastPlugins: [tableScroll()] },
    }),
  ],
});
