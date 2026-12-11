// Generic checks every entry gets. Each returns { status: PASS | FAIL | PENDING, detail }.
// PENDING = not applicable yet or waiting on a human. FAIL = something is wrong now.
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { execFileSync } from 'node:child_process';
import { ROOT, EVENT, PASS, FAIL, PENDING, result, exists, read, readJson, sha256, git, walk, isTestFile, productFiles } from './util.mjs';

// ---------- harness ----------
export const LOCKED = ['.harness', 'event.json', 'checks'];
export function lockedFiles() {
  return LOCKED.flatMap(walk).filter((f) => f !== 'checks/CHECKSUMS').sort();
}
export function integrity() {
  if (!EVENT) return result(FAIL, 'event.json missing or invalid');
  if (!exists('checks/CHECKSUMS')) return result(PENDING, 'not locked yet: the spec writer runs `npm run checks:lock` once the checks are written');
  const want = Object.fromEntries(read('checks/CHECKSUMS').trim().split('\n').map((l) => l.split(/\s+/).reverse()));
  const have = Object.fromEntries(lockedFiles().map((f) => [f, sha256(readFileSync(join(ROOT, f)))]));
  const changed = [...new Set([...Object.keys(want), ...Object.keys(have)])].filter((f) => want[f] !== have[f]);
  return changed.length ? result(FAIL, `locked files changed: ${changed.join(', ')} (only the human changes these; see README)`) : result(PASS, `${Object.keys(have).length} files match CHECKSUMS`);
}
export function briefGate() {
  const approved = exists('harness/BRIEF.md') && /\*\*Status:\s*APPROVED\*\*/.test(read('harness/BRIEF.md'));
  const code = productFiles();
  if (!approved && code.length) return result(FAIL, `product code exists but harness/BRIEF.md is not APPROVED (${code.slice(0, 3).join(', ')}…)`);
  return approved ? result(PASS, 'brief approved') : result(PENDING, 'brief awaiting human approval');
}

// ---------- quality ----------
const FAKE_PATTERNS = [
  [/\b(TODO|FIXME|XXX|HACK)\b/, 'TODO/FIXME marker'],
  [/lorem ipsum/i, 'lorem ipsum'],
  [/\b(mock|fake|dummy|stub)(ed)?[A-Z_\s(=:]/i, 'mock/fake/dummy/stub in shipped code'],
  [/\bplaceholder\b(?!\s*[=:])/i, 'placeholder (HTML placeholder attributes are fine)'],
  [/(bitcoincash|bchtest|bchreg):[a-z0-9]*x{6,}/i, 'placeholder address'],
  [/\b0x0{40}\b/, 'zero address'],
  [/\b(example\.com|your[-_]api[-_]key|changeme)\b/i, 'placeholder value'],
];
const SCAN_EXT = /\.(c?m?[jt]sx?|cash|sol|move|cairo|rs|go|py|html|css|vue|svelte|json|toml|ya?ml)$/;
export function noFakes() {
  const files = productFiles().filter((f) => SCAN_EXT.test(f) && !isTestFile(f) && !/package-lock\.json|Cargo\.lock/.test(f));
  if (!files.length) return result(PASS, 'no product code yet');
  const hits = [];
  for (const f of files) read(f).split('\n').forEach((line, i) => { for (const [re, why] of FAKE_PATTERNS) if (re.test(line)) hits.push(`${f}:${i + 1} ${why}`); });
  return hits.length ? result(FAIL, hits.slice(0, 15).join('\n      ') + (hits.length > 15 ? `\n      …${hits.length - 15} more` : '')) : result(PASS, `${files.length} files clean`);
}

const SECRET_PATTERNS = [
  [/\b[5KLc][1-9A-HJ-NP-Za-km-z]{50,51}\b/, 'looks like a WIF private key'],
  [/\b(xprv|tprv)[1-9A-HJ-NP-Za-km-z]{100,}\b/, 'extended private key'],
  [/-----BEGIN (EC |RSA |OPENSSH )?PRIVATE KEY-----/, 'PEM private key'],
  [/\b(private[_ ]?key|secret[_ ]?key)\s*[:=]\s*["'`]?(0x)?[0-9a-fA-F]{64}\b/i, 'hex private key'],
  [/\b(mnemonic|seed[_ ]?phrase)\s*[:=]\s*["'`][a-z]+( [a-z]+){11,}/i, 'seed phrase'],
  [/\bgithub_pat_[A-Za-z0-9_]{20,}|\bghp_[A-Za-z0-9]{30,}|\bsk-[A-Za-z0-9-]{20,}|\bAKIA[0-9A-Z]{16}\b/, 'API token'],
];
export function secrets() {
  const tracked = git('ls-files', '--cached', '--others', '--exclude-standard').split('\n').filter(Boolean);
  const hits = tracked.filter((f) => /(^|\/)\.env(\.|$)/.test(f) && !/\.env\.example$/.test(f)).map((f) => `${f} committed (.env files must be gitignored)`);
  for (const f of tracked) {
    if (!existsSync(join(ROOT, f)) || /\.(png|jpe?g|gif|mp4|webm|pdf|lock|woff2?)$/.test(f)) continue;
    let text; try { text = readFileSync(join(ROOT, f), 'utf8'); } catch { continue; }
    if (text.length > 2e6) continue;
    for (const [re, why] of SECRET_PATTERNS) if (re.test(text)) hits.push(`${f}: ${why}`);
  }
  return hits.length ? result(FAIL, hits.join('\n      ')) : result(PASS, `${tracked.length} files scanned`);
}

export function unitTests({ fast }) {
  const pkgs = ['package.json', ...productFiles().filter((f) => f.endsWith('/package.json'))]
    .filter((f) => exists(f) && f !== 'package.json' && (readJson(f, {}).scripts || {}).test);
  if (!pkgs.length) return result(PENDING, 'no product package with a test script yet');
  const failed = [];
  for (const p of pkgs) {
    const dir = join(ROOT, p.replace(/\/?package\.json$/, ''));
    try { execFileSync('npm', ['test', '--silent'], { cwd: dir, stdio: 'pipe', timeout: fast ? 120000 : 600000 }); }
    catch (e) { failed.push(`${p}: ${(e.stdout || '').toString().split('\n').slice(-8).join(' | ')}`); }
  }
  return failed.length ? result(FAIL, failed.join('\n      ')) : result(PASS, `${pkgs.length} package(s) green`);
}

export async function productChecks(opts) {
  const dir = join(ROOT, 'checks/product');
  const files = existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.mjs') && !f.startsWith('_')).sort() : [];
  if (!files.length) return [['product: acceptance criteria', result(PENDING, 'spec writer has not written checks/product/*.mjs yet')]];
  const out = [];
  for (const f of files) {
    try { out.push([`product: ${f.replace(/\.mjs$/, '')}`, await (await import(pathToFileURL(join(dir, f)).href)).default(opts)]); }
    catch (e) { out.push([`product: ${f}`, result(FAIL, `threw: ${e.message}`)]); }
  }
  return out;
}

// ---------- packaging ----------
export function claims() {
  if (!exists('README.md')) return result(PENDING, 'no README.md yet');
  const m = read('README.md').match(/^## Claims\s*\n([\s\S]*?)(?=^## |$(?![\s\S]))/m);
  if (!m) return result(PENDING, 'README has no "## Claims" section yet');
  const onchain = Object.values(readJson('evidence/onchain.json', {})).flat().map((t) => String(t).toLowerCase());
  const lines = m[1].split('\n').filter((l) => /^\s*[-*]\s+/.test(l));
  if (!lines.length) return result(FAIL, '"## Claims" section has no bullet points');
  const bad = lines.filter((l) => {
    const paths = [...l.matchAll(/`([^`]+)`|\]\(([^)]+)\)/g)].map((x) => x[1] || x[2]).filter((p) => !/^https?:/.test(p));
    const okPath = paths.some((p) => exists(p.replace(/^\.\//, '').replace(/#.*$/, '')));
    const okTx = onchain.some((t) => l.toLowerCase().includes(t));
    return !(okPath || okTx);
  });
  return bad.length ? result(FAIL, `claims without evidence:\n      ${bad.map((l) => l.trim()).join('\n      ')}`) : result(PASS, `${lines.length} claims all cite evidence`);
}

export function builtDuringEvent() {
  const start = EVENT?.event?.start; const dirs = EVENT?.new_work_dirs || [];
  if (!start || !dirs.length) return result(PENDING, 'event.json needs event.start and new_work_dirs');
  if (!exists('docs/BUILT_DURING_EVENT.md')) return result(PENDING, 'docs/BUILT_DURING_EVENT.md not written yet');
  const log = git('log', `--since=${start}`, '--format=%h', '--', ...dirs).trim();
  return log ? result(PASS, `${log.split('\n').length} commit(s) to ${dirs.join(', ')} since ${start}`) : result(FAIL, `no commits to ${dirs.join(', ')} since ${start}`);
}
