// Prepares Gemini Nano in a dedicated Chrome profile (used for the on-device eval and demo capture).
// Usage: CHROME_PATH=/path/to/google-chrome APPCHECK_DEBUG_TOKEN=... node scripts/nano-setup.ts [baseUrl]
import { chromium } from '@playwright/test';
import os from 'node:os';
import path from 'node:path';

const base = process.argv[2] ?? 'http://localhost:5173';
const token = process.env.APPCHECK_DEBUG_TOKEN ?? '';
const profile = process.env.CHROME_PROFILE ?? path.join(os.homedir(), '.cache', 'snagproof-chrome-profile');

const ctx = await chromium.launchPersistentContext(profile, {
  executablePath: process.env.CHROME_PATH,
  headless: false,
  // Playwright normally turns off component updates, which is how Chrome downloads Gemini Nano.
  ignoreDefaultArgs: ['--disable-component-update', '--disable-background-networking', '--disable-field-trial-config', '--disable-default-apps', '--disable-component-extensions-with-background-pages'],
  args: ['--enable-features=OptimizationGuideOnDeviceModel,PromptAPIForGeminiNano,PromptAPIForGeminiNanoMultimodalInput', '--no-first-run'],
  viewport: { width: 1280, height: 860 },
});
const page = ctx.pages()[0] ?? (await ctx.newPage());
page.on('console', (m) => {
  const t = m.text();
  if (t.includes('[snagproof]') || /nano|on-device|LanguageModel/i.test(t)) console.log('[console]', t.slice(0, 300));
});
await page.goto(`${base}/check?judge=${encodeURIComponent(token)}`);
await page.getByTestId('result').waitFor({ timeout: 120_000 });
console.log('first check:', await page.getByTestId('status').textContent());
await page.getByTestId('prepare').click();
const started = Date.now();
for (;;) {
  const s = (await page.getByTestId('status').textContent()) ?? '';
  console.log(new Date().toISOString().slice(11, 19), s);
  if (!s.startsWith('Downloading') || Date.now() - started > 40 * 60_000) break;
  await page.waitForTimeout(15_000);
}
await ctx.close();
