// Loads the unpacked extension in Chromium, enters the App Check debug token, runs both tasks and
// saves screenshots. The token comes from the environment only: APPCHECK_DEBUG_TOKEN=... node test/e2e.mjs
import { readFileSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium } from 'playwright';

const root = resolve(import.meta.dirname, '..');
const dist = resolve(root, 'dist');
const shots = resolve(root, 'screenshots');
mkdirSync(shots, { recursive: true });
const token = process.env.APPCHECK_DEBUG_TOKEN;
if (!token) throw new Error('Set APPCHECK_DEBUG_TOKEN');

const ctx = await chromium.launchPersistentContext('', {
  headless: false,
  executablePath: process.env.CHROMIUM_PATH || undefined,
  viewport: { width: 400, height: 900 },
  args: [`--disable-extensions-except=${dist}`, `--load-extension=${dist}`],
});
let [sw] = ctx.serviceWorkers();
if (!sw) sw = await ctx.waitForEvent('serviceworker');
const id = new URL(sw.url()).host;
console.log('extension id', id);

const page = ctx.pages()[0] ?? (await ctx.newPage());
page.on('console', (m) => m.text().includes('[snagproof]') && console.log('panel:', m.text()));
await page.goto(`chrome-extension://${id}/sidepanel.html`);

// Headed Chromium sometimes refuses one capture while the window settles; retry.
async function shot(opts) {
  await page.evaluate(() => window.scrollTo(0, 0));
  // Grow the window to the content so there's no scrollbar (a real side panel is about 400 px wide).
  await page.setViewportSize({ width: 400, height: 720 });
  const h = await page.evaluate(() => document.documentElement.scrollHeight);
  await page.setViewportSize({ width: 400, height: Math.max(720, h) });
  opts = { ...opts, fullPage: false };
  await page.waitForTimeout(400); // let the item press-on finish
  for (let i = 0; ; i++) {
    try {
      await page.bringToFront();
      return await page.screenshot(opts);
    } catch (err) {
      if (i >= 4) throw err;
      await page.waitForTimeout(800);
    }
  }
}
await page.getByLabel('App Check debug token (from the Devpost testing notes)').waitFor();
await shot({ path: resolve(shots, '01-setup-token.png'), fullPage: true });
await page.getByLabel('App Check debug token (from the Devpost testing notes)').fill(token);
await page.getByRole('button', { name: 'Save and start' }).click();
await page.getByRole('button', { name: 'Find punch items' }).waitFor();
await shot({ path: resolve(shots, '02-empty.png'), fullPage: true });

const email = readFileSync(resolve(root, 'test/sample-email.txt'), 'utf8');
await page.getByLabel('Text to check').fill(email);
await page.getByRole('button', { name: 'Find punch items' }).click();
await page.getByTestId('items-heading').waitFor({ timeout: 90_000 }).catch(async () => {
  console.log('notice:', await page.getByTestId('notice').textContent().catch(() => null));
});
const heading = await page.getByTestId('items-heading').textContent().catch(() => null);
console.log('result:', heading);
const itemTitles = await page.$$eval('[data-testid=item] .item-top input', (els) => els.map((e) => e.value));
console.log('items:', itemTitles);
const pill = await page.locator('.result-head .pill').first().textContent();
console.log('pill:', pill);
await page.locator('.result-head .pill').first().click();
await shot({ path: resolve(shots, '03-results.png'), fullPage: true });

await page.getByRole('button', { name: 'Save to my project' }).click();
await page.waitForFunction(() => !document.querySelector('[data-testid=notice]')?.textContent?.startsWith('Saving'), null, { timeout: 30_000 }).catch(() => {});
console.log('save:', await page.getByTestId('notice').textContent().catch(() => null));
await page.getByRole('tab', { name: 'Trade message' }).click();
await page.locator('#panel-message').getByRole('combobox').first().selectOption('electrical');
await page.getByLabel('Company').fill('Ace Electric');
await page.locator('#panel-message').getByLabel('Items', { exact: true }).fill('3');
await page.getByLabel('Safety items').fill('1');
await page.getByLabel('Project').fill('Maple Court, unit 4B');
await page.getByLabel('Your name').fill('Dana Park');
await page.getByRole('button', { name: 'Draft the message' }).click();
await page.getByTestId('message-heading').waitFor({ timeout: 90_000 });
console.log('subject:', await page.getByTestId('subject').inputValue());
console.log('intro:', await page.getByTestId('intro').inputValue());
await page.locator('details.calls summary').click();
await shot({ path: resolve(shots, '04-trade-message.png'), fullPage: true });

// Right-click hand-off: the background worker stores the selection; the panel picks it up and runs.
await page.getByRole('tab', { name: 'Punch items' }).click();
await page.evaluate(() => chrome.storage.session.set({ pendingSelection: { text: 'Bedroom 2: the smoke alarm is missing from the ceiling.', at: Date.now() } }));
await page.waitForFunction(() => document.querySelector('[data-testid=items-heading]')?.textContent?.includes('1 item'), null, { timeout: 90_000 }).catch(() => {});
console.log('handoff result:', await page.getByTestId('items-heading').textContent().catch(() => null));
await shot({ path: resolve(shots, '05-selection-handoff.png'), fullPage: true });

await ctx.close();
