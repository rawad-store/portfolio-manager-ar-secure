import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { execFileSync } from 'node:child_process';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const candidates = [
  path.join(root, 'index.html'),
  path.join(root, 'sw.js'),
  path.join(root, 'mahfazati', 'index.html'),
  path.join(root, 'mahfazati', 'sw.js'),
  path.join(root, 'basira', 'index.html'),
  path.join(root, 'basira', 'sw.js'),
];
const targets = candidates.filter(p => fs.existsSync(p));
if (!targets.length) {
  console.error('No index.html or sw.js found at repo root or mahfazati/basira subfolders.');
  process.exit(1);
}

let checked = 0;
let failures = 0;
const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'mf-check-'));

try {
  for (const file of targets) {
    if (file.endsWith('.js')) {
      try {
        execFileSync(process.execPath, ['--check', file], { stdio: 'pipe' });
        checked++;
      } catch (err) {
        failures++;
        console.error(`[FAIL] ${path.relative(root, file)}:\n${err.stderr?.toString() || err.message}`);
      }
      continue;
    }
    const html = fs.readFileSync(file, 'utf8');
    const re = /<script\b([^>]*)>([\s\S]*?)<\/script>/gi;
    let m;
    let idx = 0;
    while ((m = re.exec(html)) !== null) {
      idx++;
      const attrs = m[1] || '';
      if (/\bsrc\s*=/.test(attrs)) continue;
      if (/type\s*=\s*["']application\/(ld\+)?json["']/i.test(attrs)) continue;
      const code = m[2];
      if (!code.trim()) continue;
      const lineOffset = html.slice(0, m.index).split('\n').length;
      const tmpFile = path.join(tmpDir, `${path.basename(path.dirname(file))}_block_${idx}.js`);
      fs.writeFileSync(tmpFile, code, 'utf8');
      try {
        execFileSync(process.execPath, ['--check', tmpFile], { stdio: 'pipe' });
        checked++;
      } catch (err) {
        failures++;
        console.error(`[FAIL] ${path.relative(root, file)} script #${idx} (starts line ~${lineOffset}):\n${err.stderr?.toString() || err.message}`);
      }
    }
  }
} finally {
  fs.rmSync(tmpDir, { recursive: true, force: true });
}

if (failures > 0) {
  console.error(`Script syntax check failed: ${failures} error(s) across ${checked + failures} blocks.`);
  process.exit(1);
}
console.log(`PASS: ${checked} script blocks/files passed node --check.`);
