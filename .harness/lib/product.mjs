// Helpers for an entry's checks/product/*.mjs. Product checks test behaviour from outside the app.
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { ROOT, PENDING, FAIL, result } from './util.mjs';

/** PENDING if a required file isn't built yet or required env vars are missing; else null. */
export function notReady({ files = [], env = [] } = {}) {
  const missing = files.find((f) => !existsSync(join(ROOT, f)));
  if (missing) return result(PENDING, `${missing} not built yet`);
  const vars = env.filter((k) => !process.env[k]);
  return vars.length ? result(PENDING, `test env missing: ${vars.join(', ')} (see .env.example)`) : null;
}
/** Run `node <script> <command> '<json>'` and parse the single JSON object it prints. */
export function jsonCli(script, command, args, env = {}) {
  let out;
  try { out = execFileSync('node', [join(ROOT, script), command, JSON.stringify(args)], { env: { ...process.env, ...env }, encoding: 'utf8', timeout: 180000, stdio: ['ignore', 'pipe', 'pipe'] }); }
  catch (e) { throw new Error(`${command} crashed (exit ${e.status}): ${(e.stderr || '').toString().slice(-400)}`); }
  try { return JSON.parse(out.trim().split('\n').pop()); } catch { throw new Error(`${command} did not print one JSON object: ${out.slice(0, 200)}`); }
}
/** Poll until fn() resolves, retrying on error. */
export async function eventually(fn, { tries = 6, ms = 5000 } = {}) {
  let last; for (let i = 0; i < tries; i++) { try { return await fn(); } catch (e) { last = e; await new Promise((r) => setTimeout(r, ms)); } }
  throw last;
}
export const fail = (msg) => result(FAIL, msg);
export const wait = (ms) => new Promise((r) => setTimeout(r, ms));
