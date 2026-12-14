```text
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

let chromium;
try {
  ({ chromium } = await import('playwright'));
} catch {
  console.log('SKIP: playwright is not installed locally. Install with `npm i -D playwright@1.49.1` or run in GitHub Actions.');
  process.exit(0);
}

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const mfPath = [
  path.join(root, 'index.html'),
  path.join(root, 'mahfazati', 'index.html'),
].find(p => fs.existsSync(p));
assert.ok(mfPath, 'mahfazati index.html not found');

const browser = await chromium.launch({ headless: true });
try {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  const page = await context.newPage();
  await page.route('**/*', route => /^https?:/i.test(route.request().url()) ? route.abort() : route.continue());
  const pageErrors = [];
  page.on('pageerror', err => pageErrors.push(err.message));

  await page.goto(pathToFileURL(mfPath).href, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(400);

  // 1. Test validBackup() accepts valid synthetic backup & rejects corrupted ones
  const validation = await page.evaluate(() => {
    const cyc = zakatCycle();
    const good = {
      schemaVersion: 1,
      usd: 50,
      oz: 3110.34768,
      cut: '',
      due: cyc.due || '',
      tx: [
        ['Gold', '2026-01-10', 'اختبار ذهب', 0, 10, 40000],
      ],
      man: { cr: 0, cd: '', sm: 0, sc: 0, cb: 0, lv: 0, sd: '', dv: 0 },
      cash: [['حساب تجريبي', 'EGP', 25000]],
      cert: { p: 0, c: 0, rates: [], bd: '' },
      q: [],
      zk: { paid: 0, h: [], year: 2026, cycleStartYear: cyc.startYear || 1447, start: cyc.start || '', due: cyc.due || '', base: 0, last: null, manual: false, incZ: 0, incCycle: '', debts: [] },
      im: [],
      re: { up: 0, mo: 0, n: 0, start: '', x: [] },
      plan: { Stocks: 50, Gold: 20, Crypto: 0, Library: 0, Cash: 30 },
      alloc: { Gold: 20, Stocks: 25, Cert: 15, Crypto: 5, Cash: 23, RE: 12, Library: 0 },
      pd: '',
      ack: {},
      goals: [],
      hb: 0,
      oxb: {},
      mh: [],
      car: {},
      cy: {},
      egx: { px: 'https://yahoo-proxy.tarek500500.workers.dev/', auto: true, lim: 30, lastFetch: 0, h: [], q: {}, ovSm: false, ovCb: false, trades: [], notes: {} }
    };
    return {
      goodOk: validBackup(good),
      nullOk: validBackup(null),
      emptyOk: validBackup({}),
      badSchemaOk: validBackup({ ...good, schemaVersion: 'bad' }),
      badTxOk: validBackup({ ...good, tx: 'not-array' }),
      cycle: cyc,
      good,
    };
  });

  assert.equal(validation.goodOk, true, 'validBackup should accept valid synthetic backup');
  assert.equal(validation.nullOk, false, 'validBackup should reject null');
  assert.equal(validation.emptyOk, false, 'validBackup should reject empty object');
  assert.equal(validation.badSchemaOk, false, 'validBackup should reject invalid schemaVersion');
  assert.equal(validation.badTxOk, false, 'validBackup should reject non-array tx');
  assert.ok(validation.cycle && Number(validation.cycle.startYear) >= 1400, 'zakatCycle() should return valid Hijri startYear');

  // 2. Import -> mig() -> C() -> save() -> reload -> verify exact same numbers
  const beforeReload = await page.evaluate(good => {
    S = JSON.parse(JSON.stringify(good));
    mig();
    const ok = save();
    const calc = C();
    // With usd=50, oz=3110.34768 -> gp = (3110.34768 / 31.1034768) * 50 = 5000 EGP/g
    // 10g Gold = 50,000 EGP; Cash = 25,000 EGP; Total = 75,000 EGP
    return {
      saved: ok,
      goldV: Math.round(calc.goldV * 100) / 100,
      cash: Math.round(calc.cash * 100) / 100,
      total: Math.round(calc.total * 100) / 100,
      schemaVersion: S.schemaVersion,
    };
  }, validation.good);

  assert.equal(beforeReload.saved, true, 'save() should succeed');
  assert.equal(beforeReload.goldV, 50000, 'Gold value should be 50,000');
  assert.equal(beforeReload.cash, 25000, 'Cash value should be 25,000');
  assert.equal(beforeReload.total, 75000, 'Total wealth should be 75,000');
  assert.equal(beforeReload.schemaVersion, 1, 'schemaVersion should be 1');

  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(400);

  const afterReload = await page.evaluate(() => {
    const calc = C();
    return {
      goldV: Math.round(calc.goldV * 100) / 100,
      cash: Math.round(calc.cash * 100) / 100,
      total: Math.round(calc.total * 100) / 100,
      schemaVersion: S.schemaVersion,
    };
  });

  assert.deepEqual(afterReload, {
    goldV: beforeReload.goldV,
    cash: beforeReload.cash,
    total: beforeReload.total,
    schemaVersion: beforeReload.schemaVersion,
  }, 'Calculated totals after page.reload() must match pre-reload totals');

  assert.equal(pageErrors.length, 0, `Unexpected pageerror: ${pageErrors.join('; ')}`);
  console.log('PASS: app_behavior (validBackup, mig, C, zakatCycle, save + reload persistence) passed.');
} finally {
  await browser.close();
}
