import { defineConfig, devices } from "@playwright/test";
const baseURL = process.env.PLAYWRIGHT_BASE_URL || "http://127.0.0.1:3100";
export default defineConfig({
  testDir:"./tests/e2e", fullyParallel:false, workers:1, timeout:45000,
  use: { baseURL, trace:"retain-on-failure", channel:process.env.PLAYWRIGHT_CHANNEL },
  webServer: process.env.PLAYWRIGHT_BASE_URL ? undefined : {
    command:"npm run dev -- --hostname 127.0.0.1 --port 3100", url:baseURL, timeout:120000, reuseExistingServer:false,
    env:{ NEXT_PUBLIC_SUPABASE_URL:"", NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:"" },
  },
  projects:[
    { name:"desktop", use:{ ...devices["Desktop Chrome"], viewport:{width:1440,height:1000},
      launchOptions:{ args:["--use-fake-device-for-media-stream","--use-fake-ui-for-media-stream"] }, permissions:["microphone"] } },
    { name:"mobile", use:{ ...devices["Pixel 7"], viewport:{width:320,height:760},
      launchOptions:{ args:["--use-fake-device-for-media-stream","--use-fake-ui-for-media-stream"] }, permissions:["microphone"] } },
  ],
});