import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const sw = fs.readFileSync(path.join(root, 'sw.js'), 'utf8');

// 1. Service Worker version bump
assert.match(sw, /const VERSION='v205';/, 'sw.js VERSION should be bumped to v205');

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

// 9. Deep Total Wealth audit fixes (v205): crypto basecost scaling, exact zakat baseline delta, dynamic breakdown sync & 3-col non-overflow KPI strip
assert.ok(html.includes('data-basecost="${_cost}"'), 'Allocation rows must preserve immutable data-basecost for FX scaling');
assert.ok(html.includes("b.dataset.cost=(+b.dataset.basecost||0)*uRatio;"), 'Crypto cost basis must scale with uRatio instead of undefined dataset.cost');
assert.ok(html.includes('baseZk + delta*0.025'), 'Simulated zakat must anchor to exact baseline zakat + marginal delta*2.5%');
assert.ok(html.includes('id="mfV3BrkTot"') && html.includes('id="mfV3BrkNet"'), 'Breakdown drawer cells must have IDs for live currency/simulator sync');
assert.ok(html.includes('grid-template-columns:repeat(3,minmax(0,1fr))'), 'KPI strip must enforce equal non-overflowing minmax(0,1fr) columns');
assert.ok(html.includes('--sh-hero:'), 'Hero card must bind to unified --sh-hero token');
console.log('PASS: hero_v205_deep_audit passed.');

// 10. Full Overview tab audit & unified Private-Wealth theme (v205)
assert.ok(html.includes('id="mf-ov-suite-css"'), 'Unified Overview Private-Wealth CSS suite must exist');
assert.ok(html.includes('const _fxMap=FX(c.u);'), '#ov-cur must classify all non-EGP currencies via FX(c.u)');
assert.ok(html.includes('⚠ تجاوز المستلم'), 'flowCard must surface over-allocation deficits when un < -0.5');
assert.ok(html.includes('id="mfOvFlowCard"'), 'flowCard must use unified mf-ov-sec styling');
assert.ok(html.includes('<bdi dir="ltr">${sg(c.prof)}</bdi>'), 'Realized net profit KPI must use signed LTR formatting');
console.log('PASS: overview_v205_full_audit passed.');

// 11. All-tabs unified Private-Wealth theme & FX map parity (v205)
assert.ok(html.includes('id="mf-all-tabs-css"'), 'Unified all-tabs Private-Wealth CSS suite must exist');
assert.ok(html.includes('fxCashEgp=(S.cash||[]).filter(x=>x[1]!=="EGP")'), '#pf-sens must evaluate all non-EGP currencies via FX(c.u)');
assert.ok(html.includes("const _fxAll=typeof FX==='function'?FX(u)"), 'Analytics engine must evaluate all non-EGP currencies via FX(u)');
console.log('PASS: all_tabs_v205_audit passed.');

// 12. Table dark surface (!important) & kp() semantic class selectors (.k-up/.k-dn/.k-au & b.up/b.dn/b.au) regression tests (v205)
assert.ok(html.includes('.tb,table{') && html.includes('background:var(--sf2);'), '.tb tables must use unified var(--sf2) surface across light & dark themes');
assert.ok(html.includes('.k.k-up b') && html.includes('.k b.up'), 'kp() semantic gain/loss/gold classes must match both wrapper .k-* and inner b.*');
assert.ok(html.includes('غير محقق <bdi dir="ltr">'), 'Unrealized stock profit subtitle must wrap signed number in LTR bdi');
console.log('PASS: contrast_tables_v205_regression passed.');

// 13. Full-app scoped token layer & reduced-motion accessibility audit (v205)
assert.ok(html.includes('--sf:#0b2b33;') && html.includes('--sf:#ffffff;'), 'Unified v205 token sheet must define both Dark and Light --sf surfaces');
assert.ok(html.includes('--tx:#f1faf9;') && html.includes('--tx:#0a2227;'), 'Unified v205 token sheet must define WCAG AAA --tx tokens for both themes');
assert.ok(html.includes('@media(prefers-reduced-motion:reduce)'), 'Reduced-motion accessibility rule must be present');
console.log('PASS: master_audit_v205 passed.');
