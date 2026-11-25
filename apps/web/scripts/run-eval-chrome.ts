// Runs /eval in Google Chrome with an existing profile that already has Gemini Nano downloaded,
// so the on-device modes really run on the device. Saves eval/results/web/<mode>.json.
// Usage: CHROME_PATH=<google-chrome> CHROME_PROFILE=<profile dir> APPCHECK_DEBUG_TOKEN=... node scripts/run-eval-chrome.ts [baseUrl] [modes...]
import { chromium } from '@playwright/test';
import fs from 'node:fs/promises';
import path from 'node:path';

const [base = 'https://snagproof-hybrid.web.app', ...modesArg] = process.argv.slice(2);
const modes = modesArg.length ? modesArg : ['on_device', 'hybrid'];
const outDir = path.resolve(import.meta.dirname, '../../../eval/results/web');
await fs.mkdir(outDir, { recursive: true });

const ctx = await chromium.launchPersistentContext(process.env.CHROME_PROFILE!, {
  executablePath: process.env.CHROME_PATH,
  headless: false,
  // Keep Chrome's component updater on: it holds the on-device model.
  ignoreDefaultArgs: ['--disable-component-update', '--disable-background-networking', '--disable-field-trial-config', '--disable-default-apps', '--disable-component-extensions-with-background-pages'],
  args: ['--no-first-run', '--enable-features=OptimizationGuideOnDeviceModel:BypassPerfRequirement/true,PromptAPIForGeminiNano,PromptAPIForGeminiNanoMultimodalInput'],
});
const page = ctx.pages()[0] ?? (await ctx.newPage());
page.on('console', (m) => m.text().includes('[snagproof]') && console.log(m.text().slice(0, 200)));
if (process.env.APPCHECK_DEBUG_TOKEN) await page.goto(`${base}/check?judge=${encodeURIComponent(process.env.APPCHECK_DEBUG_TOKEN)}`);
for (const mode of modes) {
  await page.goto(`${base}/eval`);
  await page.evaluate(() => { delete (window as unknown as { __evalResult?: unknown }).__evalResult; });
  await page.getByTestId(`run-${mode}`).click();
  await page.waitForFunction(() => Boolean((window as unknown as { __evalResult?: unknown }).__evalResult), null, { timeout: 30 * 60_000, polling: 1000 });
  const result = (await page.evaluate(() => (window as unknown as { __evalResult?: unknown }).__evalResult)) as { records: { inference_source: string }[]; nano: string } | undefined;
  const onDevice = result?.records.filter((r) => r.inference_source === 'on_device').length ?? 0;
  await fs.writeFile(path.join(outDir, `${mode}.json`), JSON.stringify(result, null, 1));
  console.log(`${mode}: ${result?.records.length} calls, ${onDevice} on device, Nano ${result?.nano}`);
}
await ctx.close();
