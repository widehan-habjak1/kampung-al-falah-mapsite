import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import { readFile } from "node:fs/promises";
import { normalizeResidents, publicResidents } from "./src/residents.js";

const loopbackHosts = new Set(["localhost", "127.0.0.1", "::1"]);

function isLocalBrowserRequest(req) {
  const address = req.socket.remoteAddress?.replace(/^::ffff:/, "");
  const { host, origin } = req.headers;
  return (
    loopbackHosts.has(address) &&
    /^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/.test(host || "") &&
    (!origin || origin === `http://${host}` || origin === `https://${host}`) &&
    (!req.headers["sec-fetch-site"] ||
      ["same-origin", "none"].includes(req.headers["sec-fetch-site"]))
  );
}
export default defineConfig({
  // Fase 7: vendor libraries change rarely; separate chunks cache across deploys
  // and download in parallel with the app code.
  build: {
    chunkSizeWarningLimit: 2500,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes("node_modules/maplibre-gl")) return "maplibre";
          if (id.includes("node_modules/three")) return "three";
          if (/node_modules\/(react|react-dom|scheduler)\//.test(id)) return "react";
        },
      },
    },
  },
  plugins: [
    react(),
    {
      name: "kaf-local-residents",
      apply: "serve",
      configureServer(server) {
        const { KAF_LOCAL_RESIDENT_DETAILS } = loadEnv(
          server.config.mode,
          server.config.envDir || server.config.root,
          "KAF_LOCAL_",
        );
        const showLocalDetails =
          KAF_LOCAL_RESIDENT_DETAILS === "1" &&
          loopbackHosts.has(server.config.server.host);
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
          res.setHeader("Cross-Origin-Resource-Policy", "same-origin");
          res.setHeader("Content-Type", "application/json; charset=utf-8");
          try {
            const source = JSON.parse(
              await readFile(
                new URL("./local-data/kaf-residents.json", import.meta.url),
                "utf8",
              ),
            );
            const localDetails = showLocalDetails && isLocalBrowserRequest(req);
            const data_warga = localDetails
              ? normalizeResidents(source).filter(
                  (resident) => resident.visibility !== "tersembunyi",
                )
              : publicResidents(source);
            res.end(
              JSON.stringify({ data_warga, localDetails }),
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
