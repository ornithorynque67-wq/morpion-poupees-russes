import { cloudflareTest } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    projects: [
      { test: { name: "regles", include: ["tests/engine.test.ts", "tests/ai.test.ts", "tests/ai-large.test.ts", "tests/stats.test.ts", "tests/puzzle.test.ts"] } },
      {
        // Le serveur est testé dans le vrai moteur d'exécution de Cloudflare.
        plugins: [cloudflareTest({ wrangler: { configPath: "./wrangler.jsonc" }, miniflare: { bindings: { ADMIN_PASSWORD: "mot-de-passe-été" } } })],
        test: { name: "serveur", include: ["tests/server/*.test.ts"] },
      },
    ],
  },
});
