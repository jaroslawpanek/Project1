// @ts-check
import { defineConfig, envField } from "astro/config";

import react from "@astrojs/react";
import sitemap from "@astrojs/sitemap";
import tailwindcss from "@tailwindcss/vite";
import cloudflare from "@astrojs/cloudflare";

// Dev-only visual gate page (src/dev/kitchen-sink.astro): the route is injected for `astro dev` only,
// so it never reaches a production build or the sitemap.
const devKitchenSink = {
  name: "dev-kitchen-sink",
  hooks: {
    /** @param {{ command: string, injectRoute: (route: { pattern: string, entrypoint: string }) => void }} ctx */
    "astro:config:setup": ({ command, injectRoute }) => {
      if (command === "dev") injectRoute({ pattern: "/dev/kitchen-sink", entrypoint: "./src/dev/kitchen-sink.astro" });
    },
  },
};

// https://astro.build/config
export default defineConfig({
  site: "https://flashgen.jaroslaw-panek.workers.dev",
  output: "server",
  // Auth uses Supabase cookies; Astro sessions are unused, so don't provision the SESSION KV namespace.
  session: false,
  integrations: [react(), sitemap(), devKitchenSink],
  vite: {
    plugins: [tailwindcss()],
  },
  adapter: cloudflare(),
  env: {
    schema: {
      SUPABASE_URL: envField.string({ context: "server", access: "secret", optional: true }),
      SUPABASE_KEY: envField.string({ context: "server", access: "secret", optional: true }),
      LLM_API_KEY: envField.string({ context: "server", access: "secret", optional: true }),
    },
  },
});
