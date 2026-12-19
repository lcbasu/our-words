import { defineConfig } from "vitest/config";
import preact from "@preact/preset-vite";

export default defineConfig({
  plugins: [preact({ prerender: { enabled: false } })],
  build: { target: "es2022", sourcemap: true },
  server: { proxy: { "/api": "http://localhost:8788" } },
  test: {
    include: ["tests/unit/**/*.test.ts"],
    environment: "node",
  },
});
