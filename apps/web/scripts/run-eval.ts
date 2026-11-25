// Runs /eval in a browser for each mode and saves results to eval/results/web/<mode>.json.
// Usage: APPCHECK_DEBUG_TOKEN=... CHROME_PATH=... node scripts/run-eval.ts [baseUrl] [modes...]
import { chromium } from '@playwright/test';
import fs from 'node:fs/promises';
import path from 'node:path';

const [base = 'http://localhost:5173', ...modesArg] = process.argv.slice(2);
const modes = modesArg.length ? modesArg : ['cloud', 'hybrid', 'rules'];
const token = process.env.APPCHECK_DEBUG_TOKEN ?? '';
const outDir = path.resolve(import.meta.dirname, '../../../eval/results/web');
await fs.mkdir(outDir, { recursive: true });

const browser = await chromium.launch({ headless: !process.env.HEADED, executablePath: process.env.CHROME_PATH || undefined });
for (const mode of modes) {
  const page = await browser.newPage();
  await page.goto(`${base}/eval?judge=${encodeURIComponent(token)}`);
  await page.getByTestId(`run-${mode}`).click();
  await page.waitForFunction(() => Boolean((window as unknown as { __evalResult?: unknown }).__evalResult), null, { timeout: 15 * 60_000, polling: 1000 });
  const result = (await page.evaluate(() => (window as unknown as { __evalResult?: unknown }).__evalResult)) as { records: unknown[] } | undefined;
  const file = path.join(outDir, `${mode}.json`);
  await fs.writeFile(file, JSON.stringify(result, null, 1));
  console.log(`${mode}: ${result?.records.length} calls -> ${file}`);
  await page.close();
}
await browser.close();
