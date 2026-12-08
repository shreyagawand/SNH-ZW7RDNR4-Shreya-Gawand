import { defineConfig } from "@playwright/test";

export default defineConfig({
  testDir: "tests/e2e",
  timeout: 60_000,
  workers: 1, // tests share one database and the fault-injection switch
  reporter: "list",
  use: { baseURL: "http://127.0.0.1:3100", screenshot: "only-on-failure" },
  webServer: { command: "npm run build && npx next start -p 3100", url: "http://127.0.0.1:3100/login", reuseExistingServer: true, timeout: 240_000, env: { NODE_ENV: "production", NEXT_DIST_DIR: ".next-e2e" } },
});
