import { defineConfig } from "@playwright/test";
const port=process.env.PW_PORT??"5197";
const url=`http://127.0.0.1:${port}`;
export default defineConfig({
  testDir: "./e2e",
  timeout: 60000,
  use: { baseURL: url, headless: true, channel: process.env.PW_BROWSER??"msedge" },
  webServer: {
    command: `npm run dev -- --port ${port} --strictPort`,
    url,
    reuseExistingServer: false,
  },
});
