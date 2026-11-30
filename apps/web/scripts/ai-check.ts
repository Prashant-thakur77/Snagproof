// Opens /check in a browser and prints which inference ran for one real Firebase AI Logic call.
// Usage: APPCHECK_DEBUG_TOKEN=<registered token> node scripts/ai-check.ts [baseUrl]
import { chromium } from '@playwright/test';

const base = process.argv[2] ?? 'http://localhost:5173';
const token = process.env.APPCHECK_DEBUG_TOKEN;
if (!token) {
  console.error('Set APPCHECK_DEBUG_TOKEN to a debug token registered in App Check.');
  process.exit(2);
}

const executablePath = process.env.CHROME_PATH || undefined;
const browser = await chromium.launch({ headless: !process.env.HEADED, executablePath });
const page = await browser.newPage();
page.on('console', (m) => {
  console.log('[console]', m.type(), m.text().slice(0, 400));
});
page.on('pageerror', (e) => console.log('[pageerror]', e.message));
await page.goto(`${base}/check?judge=${encodeURIComponent(token)}`);
await page.getByTestId('result').waitFor({ timeout: 90_000 });
console.log(await page.getByTestId('status').textContent());
console.log(await page.getByTestId('result').textContent());
await browser.close();
