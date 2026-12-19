import { fileURLToPath } from "node:url";
import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";

const envDir = fileURLToPath(new URL(".", import.meta.url));

export default defineConfig(({ command, isPreview, mode }) => {
  const isDevServer = command === "serve" && !isPreview;
  const { AIKYA_DEV_PORT, AIKYA_API_PROXY_TARGET } = isDevServer ? loadEnv(mode, envDir, "AIKYA_") : {};
  const port = Number(AIKYA_DEV_PORT || 5173);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error("AIKYA_DEV_PORT must be an integer between 1 and 65535");
  }

  return {
    define: { __AIKYA_DEV_SERVER__: JSON.stringify(isDevServer) },
    plugins: [react()],
    server: {
      port,
      strictPort: Boolean(AIKYA_DEV_PORT),
      proxy: {
        "/api": {
          target: AIKYA_API_PROXY_TARGET || process.env.VITE_API_PROXY_TARGET || "http://127.0.0.1:5000",
          proxyTimeout: 15000,
          configure(proxy) {
            proxy.on("error", (_error, _request, response) => {
              if (!response.headersSent && typeof response.writeHead === "function") {
                response.writeHead(503, { "Content-Type": "application/json" });
                response.end(JSON.stringify({ error: "Campus API is unavailable. Check MONGODB_URI in server/.env and the development proxy target in client/.env." }));
              }
            });
          },
        },
      },
    },
  };
});
