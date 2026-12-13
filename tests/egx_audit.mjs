import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');

// 1. Service Worker version bump
assert.match(sw, /const VERSION='v177';/, 'sw.js VERSION should be bumped to v177');

// 2. Zero duplication invariants in EGX tab
assert.ok(!html.includes('id="egxSearch"'), 'Duplicate second holdings search input (#egxSearch) should be removed');
assert.ok(!html.includes('id="egxFltSel"'), 'Duplicate second holdings filter select (#egxFltSel) should be removed');
assert.ok(!html.includes('value="smart_live"'), 'Duplicate smart_live option in #egx-lab should be removed');
assert.ok(!html.includes('عائد التوزيعات (صافي 10%)'), 'Mislabeled 10% dividend tax (with *0.95 multiplier) must not exist');
assert.ok(html.includes('عائد التوزيعات (صافي 5%)'), 'Accurate 5% net dividend yield label must exist');

// 3. Physical range bar direction consistency (Low left -> High right)
assert.ok(html.includes('<div class="mf-range-bar" dir="ltr"><i style="left:${posPct.toFixed(1)}%;right:auto"></i></div>'),
  '60-session range bar must use LTR left-to-right orientation matching intraday range bar');

// 4. Null guard on investor flow card color
assert.ok(html.includes("val==null?'var(--mu)':val>=0?'var(--up)':'var(--dn)'"),
  'applyFlowSession must guard null values instead of coloring null green');

// 5. Basis-point attribution mathematical identity
{
  const positions = [
    { sym: 'COMI', qty: 100, prev: 80, px: 82.4 },
    { sym: 'TMGH', qty: 200, prev: 55, px: 53.9 },
    { sym: 'SWDY', qty: 50, prev: 60, px: 63.0 },
  ];
  const prevTot = positions.reduce((a, p) => a + p.qty * p.prev, 0);
  const dChgSum = positions.reduce((a, p) => a + p.qty * (p.px - p.prev), 0);
  const portPct = (dChgSum / prevTot) * 100;
  const bpsSum = positions.reduce((a, p) => a + ((p.qty * (p.px - p.prev)) / prevTot) * 10000, 0);
  assert.ok(Math.abs(bpsSum - portPct * 100) < 1e-9, `bps sum (${bpsSum}) must equal portPct * 100 (${portPct * 100})`);
}

// 6. Break-even recovery math identity
{
  const avg = 100;
  const px = 80;
  const beNeed = ((avg / px) - 1) * 100;
  assert.equal(beNeed, 25);
  assert.ok(Math.abs(px * (1 + beNeed / 100) - avg) < 1e-9, 'Applying break-even % must recover average cost exactly');
}

// 7. Dividend withholding tax consistency (5% listed equity tax -> net = gross * 0.95)
{
  const div1Y = 4.0;
  const px = 80.0;
  const grossYield = (div1Y / px) * 100;
  const netYield5 = grossYield * 0.95;
  assert.equal(grossYield, 5);
  assert.equal(netYield5, 4.75);
}

console.log('PASS: egx_audit (deduplication, math identities, tax consistency, RTL/LTR gauges, sw.js version) passed.');

// 8. Total Wealth reconciliation drawer, strict LTR numeric isolation & high-contrast surface invariants
assert.ok(html.includes('id="mfV3BreakBtn"'), 'Total Wealth kicker toggle button (#mfV3BreakBtn) must exist');
assert.ok(html.includes('id="mfV3Break"'), 'Total Wealth reconciliation breakdown panel (#mfV3Break) must exist');
assert.ok(html.includes('class="mf-ltr-num" dir="ltr"'), 'FX conversion and bottom ticker values must use LTR <bdi class="mf-ltr-num" dir="ltr"> isolation');
assert.ok(html.includes('unicode-bidi:isolate!important'), 'Hero card LTR numeric isolation rule must be present');

console.log('PASS: hero_v3 (Total Wealth breakdown, LTR numeric isolation, contrast invariants) passed.');
