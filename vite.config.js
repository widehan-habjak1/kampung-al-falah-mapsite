import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { readFile } from "node:fs/promises";
export default defineConfig({
  plugins: [
    react(),
    {
      name: "kaf-local-residents",
      apply: "serve",
      configureServer(server) {
        server.middlewares.use("/__local/kaf-residents", async (req, res) => {
          res.setHeader("Cache-Control", "no-store");
          res.setHeader("Content-Type", "application/json; charset=utf-8");
          try {
            res.end(
              await readFile(
                new URL("./local-data/kaf-residents.json", import.meta.url),
                "utf8",
              ),
            );
          } catch {
            res.statusCode = 404;
            res.end('{"data_warga":[]}');
          }
        });
      },
    },
  ],
  server: { host: "127.0.0.1" },
});
