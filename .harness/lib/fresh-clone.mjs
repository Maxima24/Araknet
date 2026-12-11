#!/usr/bin/env node
// The judge's experience: clone committed HEAD into an empty directory, install as the README says,
// run the tests and the checks. Uncommitted work is ignored on purpose.
import { mkdtempSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execSync } from 'node:child_process';
import { ROOT } from './util.mjs';
const dir = mkdtempSync(join(tmpdir(), 'fresh-clone-'));
const run = (cmd) => { console.log(`$ ${cmd}`); execSync(cmd, { cwd: dir, stdio: 'inherit', env: { ...process.env, CI: '1', HARNESS_ROOT: dir } }); };
try {
  run(`git clone --quiet "${ROOT}" .`);
  if (existsSync(join(dir, 'package-lock.json'))) run('npm ci --no-audit --no-fund');
  else if (existsSync(join(dir, 'package.json'))) run('npm install --no-audit --no-fund');
  run('npm test --if-present');
  run('node .harness/lib/run.mjs');
  console.log(`\nFRESH CLONE OK (${dir})`);
} catch { console.error(`\nFRESH CLONE FAILED in ${dir}. A judge would hit the same thing.`); process.exit(1); }
