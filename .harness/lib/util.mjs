// Shared helpers. This file lives in an entry repo at .harness/lib/util.mjs.
import { readFileSync, existsSync, readdirSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';

export const ROOT = process.env.HARNESS_ROOT || new URL('../../', import.meta.url).pathname.replace(/\/$/, '');
// Load a gitignored .env (test keys) without overriding variables already set.
try {
  for (const line of readFileSync(join(ROOT, '.env'), 'utf8').split('\n')) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m && process.env[m[1]] === undefined) process.env[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2');
  }
} catch { /* no .env */ }

export const PASS = 'PASS', FAIL = 'FAIL', PENDING = 'PENDING';
export const result = (status, detail) => ({ status, detail });
export const exists = (p) => existsSync(join(ROOT, p));
export const read = (p) => readFileSync(join(ROOT, p), 'utf8');
export const readJson = (p, d = null) => { try { return JSON.parse(read(p)); } catch { return d; } };
export const EVENT = readJson('event.json', null);
export const sha256 = (buf) => createHash('sha256').update(buf).digest('hex');
export const git = (...args) => { try { return execFileSync('git', ['-C', ROOT, ...args], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }); } catch { return ''; } };

const SKIP_DIRS = new Set(['node_modules', '.git', 'dist', 'build', '.next', 'coverage', 'target', '__pycache__']);
export function walk(dir) {
  const abs = join(ROOT, dir); const out = [];
  if (!existsSync(abs)) return out;
  if (statSync(abs).isFile()) return [dir];
  const rec = (d) => {
    for (const name of readdirSync(d)) {
      if (SKIP_DIRS.has(name)) continue;
      const p = join(d, name); const s = statSync(p);
      if (s.isDirectory()) rec(p); else out.push(relative(ROOT, p).split(sep).join('/'));
    }
  };
  rec(abs); return out;
}
export const isTestFile = (f) => /(^|\/)(tests?|__tests__|spec)\//.test(f) || /\.(test|spec)\.[cm]?[jt]sx?$/.test(f) || /(^|\/)test_[^/]+\.py$/.test(f);
export const productDirs = () => (EVENT && EVENT.product_dirs) || ['src'];
export const productFiles = () => productDirs().flatMap(walk).filter((f) => !f.endsWith('.gitkeep'));
