import { defineConfig } from "@playwright/test";

const baseURL = "http://localhost:3100";
const auth = "http://localhost:3110";

/** Builds the app against stand-ins for Supabase and Google, then tests that build. */
export default defineConfig({
  testDir: "./tests/e2e",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  reporter: "list",
  use: { baseURL, trace: "retain-on-failure", timezoneId: "Asia/Kolkata" },
  projects: [
    { name: "phone", use: { viewport: { width: 360, height: 740 }, hasTouch: true } },
    { name: "tablet", use: { viewport: { width: 820, height: 1100 }, hasTouch: true } },
    { name: "desktop", use: { viewport: { width: 1280, height: 800 } } },
  ],
  webServer: [
    { command: "node tests/e2e/services.mts 3110 3120", url: `${auth}/auth/v1/.well-known/jwks.json` },
    {
      command: "npm run build && npm start -- --port 3100",
      url: `${baseURL}/signin`,
      timeout: 180_000,
      env: {
        NEXT_PUBLIC_SUPABASE_URL: auth,
        NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "test",
        DATABASE_URL: "postgres://postgres:postgres@127.0.0.1:3120/postgres",
      },
    },
  ],
});
