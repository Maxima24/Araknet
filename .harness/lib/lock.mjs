#!/usr/bin/env node
// Writes checks/CHECKSUMS over .harness/, event.json and checks/. The spec writer runs it once; after
// that only the human re-runs it, after reviewing the diff (README: "Changing a locked file").
import { writeFileSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { ROOT, sha256 } from './util.mjs';
import { lockedFiles } from './checks.mjs';
const lines = lockedFiles().map((f) => `${sha256(readFileSync(join(ROOT, f)))}  ${f}`);
writeFileSync(join(ROOT, 'checks/CHECKSUMS'), lines.join('\n') + '\n');
console.log(`locked ${lines.length} files in checks/CHECKSUMS. Commit it.`);
