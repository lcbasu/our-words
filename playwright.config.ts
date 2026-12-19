import { defineConfig, devices } from "@playwright/test";

const fakeCamera = {
  launchOptions: {
    args: ["--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream"],
  },
  permissions: ["camera"],
};

export default defineConfig({
  testDir: "tests/e2e",
  timeout: 60_000,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [["github"], ["list"]] : "list",
  use: {
    baseURL: "http://localhost:8788",
    trace: "retain-on-failure",
    ...fakeCamera,
  },
  projects: [
    { name: "mobile", use: { ...devices["Pixel 7"], ...fakeCamera } },
    { name: "desktop", use: { ...devices["Desktop Chrome"], ...fakeCamera } },
  ],
  webServer: {
    // Pages Functions run locally with no API key, so the demo adapter answers.
    command: "npx vite build && npx wrangler pages dev dist --port 8788 --ip 127.0.0.1",
    url: "http://localhost:8788/api/status",
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
});
