// Renders the Snagproof mark (.design/logo/snagproof-mark.svg) to the extension's PNG icons.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium } from 'playwright';

const root = resolve(import.meta.dirname, '..');
const svg = readFileSync(resolve(root, '../../.design/logo/snagproof-mark.svg'), 'utf8');
const executablePath = process.env.CHROMIUM_PATH || undefined;
const browser = await chromium.launch({ executablePath });
for (const size of [16, 32, 48, 128]) {
  const page = await browser.newPage({ viewport: { width: size, height: size } });
  const pad = size <= 16 ? 0 : Math.round(size * 0.04);
  await page.setContent(
    `<html><body style="margin:0;background:transparent;width:${size}px;height:${size}px;display:grid;place-items:center">
      <div style="width:${size - pad * 2}px;height:${size - pad * 2}px">${svg.replace('<svg ', '<svg width="100%" height="100%" ')}</div></body></html>`,
  );
  await page.screenshot({ path: resolve(root, `public/icons/icon-${size}.png`), omitBackground: true });
  await page.close();
}
await browser.close();
console.log('icons written to public/icons');
