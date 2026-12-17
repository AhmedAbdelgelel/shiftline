import {defineConfig,devices} from '@playwright/test';
export default defineConfig({
 testDir:'./e2e',
 use:{...devices['Desktop Chrome'],baseURL:process.env.WAQT_WEB_URL??'http://localhost:5173'},
 workers:1,
 fullyParallel:false,
});
