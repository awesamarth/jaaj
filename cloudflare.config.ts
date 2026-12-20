// Deploy: bun site/build.ts && bunx cf deploy dist
import { defineConfig } from "cf/config";

export default defineConfig({
  worker: {
    name: "jaaj",
    compatibilityDate: "2026-12-01",
    domains: ["jaaj.awesamarth.dev"],
    assets: { notFoundHandling: "single-page-application" },
  },
});
