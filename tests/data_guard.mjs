import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const code = fs.readFileSync(new URL('../stable-render.js', import.meta.url), 'utf8');
class Storage { constructor(){ this.m = new Map(); } getItem(k){ return this.m.has(k) ? this.m.get(k) : null; } setItem(k,v){ this.m.set(k,String(v)); } }
const localStorage = new Storage();
localStorage.setItem('wlt1', JSON.stringify({ egx:{ h:[['AB<img>"','اسم<b>',1,'قطاع',2]] }, note:'a < b' }));
const window = { localStorage };
vm.runInNewContext(code, { window, localStorage, Storage, Element: class {}, EventTarget: class {} });
const w = JSON.parse(localStorage.getItem('wlt1'));
assert.equal(w.egx.h[0][0], 'ABimg');
assert.equal(w.egx.h[0][1], 'اسمb');
assert.equal(w.note, 'a < b', 'free-text fields must stay untouched');
localStorage.setItem('u_flows_v1', JSON.stringify([{ date:'2026-12-31', source:'<svg onload=x>' }]));
assert.ok(!/[<>]/.test(localStorage.getItem('u_flows_v1')));
console.log('PASS: data guard strips markup from tickers, names and flow sources.');
