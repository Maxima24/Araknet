#!/usr/bin/env node
// node .harness/lib/run.mjs [--fast] [--submit] [--slow] [-v]
//   --fast    pre-commit mode: no network      --submit  anything not PASS fails
//   --slow    include slow product checks       -v        show detail for PASS lines too
import * as c from './checks.mjs';
import { requirements } from './requirements.mjs';
import { EVENT, PASS, FAIL, PENDING } from './util.mjs';

const argv = process.argv;
const opts = { fast: argv.includes('--fast'), slow: argv.includes('--slow') };
const submit = argv.includes('--submit');

const rows = [
  ['harness: locked files unchanged', c.integrity()],
  ['harness: brief approved before code', c.briefGate()],
  ['quality: no fakes in shipped code', c.noFakes()],
  ['quality: no secrets committed', c.secrets()],
  ['quality: unit tests', c.unitTests(opts)],
  ...(await c.productChecks(opts)),
  ...(await requirements(opts)),
  ['event: built during the event', c.builtDuringEvent()],
  ['event: README claims cite evidence', c.claims()],
];

const icon = { [PASS]: '✔ PASS   ', [FAIL]: '✘ FAIL   ', [PENDING]: '… PENDING' };
console.log(`${EVENT?.event?.name || 'unknown event'} — deadline ${EVENT?.event?.deadline_utc || '?'} UTC\n`);
for (const [name, r] of rows) {
  console.log(`${icon[r.status]}  ${name}`);
  if (r.status !== PASS || argv.includes('-v')) console.log(`      ${r.detail}`);
}
const n = (s) => rows.filter(([, r]) => r.status === s).length;
console.log(`\n${n(PASS)} pass · ${n(FAIL)} fail · ${n(PENDING)} pending${opts.fast ? ' (fast mode: no network)' : ''}`);
if (n(FAIL) || (submit && n(PENDING))) { console.log(submit ? 'NOT READY TO SUBMIT.' : 'Fix the FAIL lines before committing.'); process.exit(1); }
if (submit) console.log('READY TO SUBMIT. A human submits on the platform.');
