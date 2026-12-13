import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

let chromium;
try {
  ({ chromium } = await import('playwright'));
} catch {
  console.log('SKIP: playwright is not installed locally. Install with `npm i -D playwright` or run in GitHub Actions.');
  process.exit(0);
}

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const pages = [
  path.join(root, 'index.html'),
  path.join(root, 'mahfazati', 'index.html'),
  path.join(root, 'basira', 'index.html'),
].filter(p => fs.existsSync(p));

const browser = await chromium.launch({ headless: true });
try {
  for (const file of pages) {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
    const page = await context.newPage();
    const errors = [];
    page.on('pageerror', err => errors.push(err.message));

    await page.goto(pathToFileURL(file).href, { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(800);

    assert.equal(errors.length, 0, `pageerror in ${path.relative(root, file)}: ${errors.join('; ')}`);
    const hasApp = await page.locator('#app').count();
    assert.ok(hasApp > 0, `#app missing in ${file}`);
    await context.close();
  }
  console.log('PASS: Playwright smoke check passed with 0 pageerror.');
} finally {
  await browser.close();
}
