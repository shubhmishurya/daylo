import { defineConfig } from "@playwright/test";

const baseURL = "http://localhost:3100";

/** Tests the production build, so run `npm run build` first. */
export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  reporter: "list",
  use: { baseURL, trace: "retain-on-failure" },
  projects: [
    { name: "phone", use: { viewport: { width: 360, height: 740 }, hasTouch: true } },
    { name: "tablet", use: { viewport: { width: 820, height: 1100 }, hasTouch: true } },
    { name: "desktop", use: { viewport: { width: 1280, height: 800 } } },
  ],
  webServer: { command: "npm start -- --port 3100", url: baseURL },
});
