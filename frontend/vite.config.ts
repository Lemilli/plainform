import react from "@vitejs/plugin-react";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5180,
    strictPort: true,
    proxy: { "/api": process.env.API_URL ?? "http://localhost:8010" },
  },
  test: { environment: "jsdom" },
});
