import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { createApi } from "./server/api.mjs";
function attach(server) {
  const api = createApi();
  server.middlewares.use(api.handler);
  server.httpServer?.once("close", api.close);
}
export default defineConfig({
  base: "./",
  server: { host: "localhost", port: 5173, strictPort: true },
  preview: { host: "localhost" },
  plugins: [
    react(),
    {
      name: "tripiary-accounts",
      configureServer: attach,
      configurePreviewServer: attach,
    },
  ],
});
