#!/usr/bin/env node
// Claude Code PreToolUse guard (wired up in .claude/settings.json). Exit 2 blocks the tool call and
// shows the reason to the agent. A guardrail against agents cutting corners, not a security boundary:
// the human reviews every change to locked files before relocking.
import { readFileSync, existsSync } from 'node:fs';
import { join, relative } from 'node:path';

const input = JSON.parse(readFileSync(0, 'utf8') || '{}');
const root = process.env.CLAUDE_PROJECT_DIR || process.cwd();
const locked = existsSync(join(root, 'checks/CHECKSUMS'));
const tool = input.tool_name || '';
const ti = input.tool_input || {};
const safeRead = (p) => { try { return readFileSync(join(root, p), 'utf8'); } catch { return ''; } };
const block = (why) => { process.stderr.write(`Blocked by harness: ${why}\nSee AGENTS.md. If this rule is wrong, write harness/findings/ and stop.\n`); process.exit(2); };
const rel = (p) => relative(root, p.startsWith('/') ? p : join(root, p)).replace(/\\/g, '/');

const RULES = [
  [(p) => p.startsWith('.harness/'), 'the harness engine is human-only (updated with `harness update`)'],
  [(p) => locked && (p === 'event.json' || p.startsWith('checks/')), 'checks and event.json are locked; only the human changes them'],
  [(p) => p === 'harness/BRIEF.md' && /\*\*Status:\s*APPROVED\*\*/.test(safeRead('harness/BRIEF.md')), 'the brief is approved; only the human edits it'],
  [(p) => p === 'evidence/attestations.json', 'attestations are signed by the human only'],
  [(p) => p.startsWith('.githooks/') || p.startsWith('.claude/'), 'harness configuration is human-only'],
];

if (['Edit', 'Write', 'MultiEdit', 'NotebookEdit'].includes(tool)) {
  const p = rel(ti.file_path || ti.notebook_path || '');
  for (const [hit, why] of RULES) if (hit(p)) block(why);
}
if (tool === 'Bash') {
  const cmd = String(ti.command || '');
  if (/--no-verify\b|core\.hooksPath|commit\s+-n\b|HUSKY=0/.test(cmd)) block('git hooks must not be bypassed or reconfigured');
  if (locked && /(checks:lock|lock\.mjs|harness\s+update)/.test(cmd)) block('relocking and harness updates are human-only');
  const writesTo = (re) => new RegExp(`(>|>>|\\btee\\b|\\bsed\\s+-i|\\bmv\\b|\\bcp\\b|\\brm\\b|\\btouch\\b|\\bperl\\s+-pi|\\bgit\\s+(checkout|restore)\\b)[^;&|]*${re}`).test(cmd);
  if (writesTo('\\.harness/')) block('the harness engine is human-only');
  if (locked && (writesTo('checks/') || writesTo('event\\.json'))) block('checks and event.json are locked; only the human changes them');
  if (writesTo('evidence/attestations\\.json')) block('attestations are signed by the human only');
  if (writesTo('\\.githooks/|\\.claude/')) block('harness configuration is human-only');
}
process.exit(0);
