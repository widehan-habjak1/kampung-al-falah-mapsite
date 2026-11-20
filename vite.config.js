import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { readFile } from "node:fs/promises";
import { publicResidents } from "./src/residents.js";
export default defineConfig({
  plugins: [
    react(),
    {
      name: "kaf-local-residents",
      apply: "serve",
      configureServer(server) {
        // Reject private paths before Vite can rewrite them to an HTML fallback.
        // fs.deny below also protects filesystem resolution and module loading.
        server.middlewares.use((req, res, next) => {
          try {
            const pathname = decodeURIComponent(
              new URL(req.url, "http://localhost").pathname,
            ).replace(/\\/g, "/");
            if (
              pathname
                .split("/")
                .some((segment) => segment.toLowerCase() === "local-data")
            ) {
              res.statusCode = 403;
              res.setHeader("Cache-Control", "no-store");
              res.end("Forbidden");
              return;
            }
          } catch {
            /* Vite handles malformed URLs. */
          }
          next();
        });
        server.middlewares.use("/__local/kaf-residents", async (req, res) => {
          res.setHeader("Cache-Control", "no-store");
          res.setHeader("X-Content-Type-Options", "nosniff");
          res.setHeader("Content-Type", "application/json; charset=utf-8");
          try {
            res.end(
              JSON.stringify({
                data_warga: publicResidents(
                  JSON.parse(
                    await readFile(
                      new URL(
                        "./local-data/kaf-residents.json",
                        import.meta.url,
                      ),
                      "utf8",
                    ),
                  ),
                ),
              }),
            );
          } catch {
            res.statusCode = 404;
            res.end('{"data_warga":[]}');
          }
        });
      },
    },
  ],
  server: {
    host: "127.0.0.1",
    fs: {
      deny: [".env", ".env.*", "*.{crt,pem}", "**/.git/**", "**/local-data/**"],
    },
  },
});
