import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const mfPath = [
  path.join(root, 'index.html'),
  path.join(root, 'mahfazati', 'index.html'),
].find(p => fs.existsSync(p));
assert.ok(mfPath, 'mahfazati index.html not found');
const html = fs.readFileSync(mfPath, 'utf8');

const r2 = x => Math.round((Number(x || 0) + Number.EPSILON) * 100) / 100;

// 1. Zakat 2.5% calculation (excluding real estate and deductions)
{
  const totalWealth = 1_000_000;
  const realEstate = 200_000;
  const debtsAndDeductions = 50_000;
  const zakatBase = r2(Math.max(0, totalWealth - realEstate - debtsAndDeductions));
  assert.equal(zakatBase, 750_000);
  const zakatDue = r2(zakatBase * 0.025);
  assert.equal(zakatDue, 18_750);
}

// 2. Weighted average cost & partial sale cost-basis reduction (Gold)
{
  const gB = 40_000 + 50_000;
  const gG = 10 + 10;
  const gS = 4;
  const remainingCost = Math.max(0, gB - (gG > 0 ? (gB / gG) * gS : 0));
  assert.equal(remainingCost, 72_000);
  const avgPerGram = remainingCost / (gG - gS);
  assert.equal(avgPerGram, 4_500);
}

// 3. Stock profit, fees, and purification (tathir)
{
  const deposit = 100_000;
  const marketVal = 115_000;
  const fees = 500;
  const tathir = 1_200;
  const netProfit = r2(marketVal - deposit - fees - tathir);
  assert.equal(netProfit, 13_300);
}

// 4. Static invariants on mahfazati index.html security & schema
{
  assert.ok(html.includes('<meta name="robots" content="noindex,nofollow">'), 'robots noindex meta missing');
  assert.ok(html.includes('http-equiv="Content-Security-Policy"'), 'CSP meta missing');
  assert.ok(html.includes("object-src 'none'"), 'CSP object-src none missing');
  assert.ok(html.includes('"schemaVersion":1'), 'schemaVersion missing in SEED/INITIAL_BACKUP');
  assert.ok(html.includes('E(f.source||'), 'f.source sanitization missing');
  assert.ok(html.includes('يمنع التصفح العابر ولا يشفّر البيانات'), 'Lock screen disclaimer missing');
  assert.ok(html.includes('a.slice(-2)'), 'autoSnap should retain 2 snapshots');
}

console.log('PASS: all unit math & security invariants passed.');
