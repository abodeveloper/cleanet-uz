#!/usr/bin/env node
// Cross-language loss check for a docs rewrite (docs/decisions/0001).
// A translation changes words but must not change: backticked code names,
// numbers, and «…» user-facing strings. This lists every such token of the
// SOURCE docs that appears nowhere in the TARGET docs — and is not part of an
// approved drop (a REDUNDANT/STALE item in the approval list).
//
// Usage: node scripts/docs-tokens.mjs <sourceDir> <approvalList.md> [--json]
//   e.g. node scripts/docs-tokens.mjs docs/audit/2026-11-30/source docs/audit/2026-11-30/approval-list.md
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const [srcArg, approvalArg] = args.filter((a, i) => !a.startsWith('--') && args[i - 1] !== '--accept');
if (!srcArg || !approvalArg) {
  console.error('usage: node scripts/docs-tokens.mjs <sourceDir> <approvalList.md> [--json]');
  process.exit(2);
}
const walk = (dir) =>
  existsSync(dir)
    ? readdirSync(dir).flatMap((n) => {
        const p = join(dir, n);
        return statSync(p).isDirectory() ? walk(p) : p.endsWith('.md') ? [p] : [];
      })
    : [];

const TARGETS = [
  ...walk(join(ROOT, 'docs/agents')),
  ...walk(join(ROOT, 'docs/decisions')),
  ...walk(join(ROOT, 'docs/legacy')),
  ...walk(join(ROOT, '.claude/rules')),
  ...walk(join(ROOT, '.claude/skills')),
  join(ROOT, 'AGENTS.md'),
  join(ROOT, 'mobile/AGENTS.md'),
].filter(existsSync);
const target = TARGETS.map((f) => readFileSync(f, 'utf8')).join('\n');
const approval = readFileSync(join(ROOT, approvalArg), 'utf8');
// --accept <file.json>: [{ "token": "`x`", "source": "...", "reason": "..." }] —
// tokens reviewed and deliberately not carried over (artifact, translated placeholder).
const acceptIdx = process.argv.indexOf('--accept');
const accepted = new Set(
  acceptIdx > 0 ? JSON.parse(readFileSync(join(ROOT, process.argv[acceptIdx + 1]), 'utf8')).map((a) => a.token) : [],
);

const tokensOf = (text) => {
  const out = new Set();
  for (const m of text.matchAll(/`([^`\n]+)`/g)) out.add('`' + m[1].trim() + '`');
  for (const m of text.matchAll(/«([^»\n]+)»/g)) out.add('«' + m[1].trim() + '»');
  for (const m of text.matchAll(/\b\d{2,}\b/g)) out.add(m[0]);
  return out;
};
// A token counts as present if its inner text appears in the target or in an
// approved drop item (dropped units legitimately disappear).
const inner = (t) => (t.startsWith('`') || t.startsWith('«') ? t.slice(1, -1) : t);
const present = (t) => {
  const s = inner(t);
  return accepted.has(t) || target.includes(s) || approval.includes(s);
};

const report = [];
let total = 0;
let missingTotal = 0;
for (const f of walk(join(ROOT, srcArg))) {
  const toks = [...tokensOf(readFileSync(f, 'utf8'))];
  const missing = toks.filter((t) => !present(t));
  total += toks.length;
  missingTotal += missing.length;
  report.push({ file: relative(ROOT, f), tokens: toks.length, missing });
}

if (process.argv.includes('--json')) {
  console.log(JSON.stringify({ total, missingTotal, report }));
} else {
  for (const r of report.sort((a, b) => b.missing.length - a.missing.length)) {
    console.log(`${r.file}: ${r.tokens} tokens, ${r.missing.length} missing`);
    for (const t of r.missing.slice(0, 15)) console.log(`    ${t}`);
    if (r.missing.length > 15) console.log(`    … +${r.missing.length - 15}`);
  }
  console.log(`TOTAL: ${total} tokens, ${missingTotal} missing (${((100 * missingTotal) / Math.max(total, 1)).toFixed(1)}%)`);
}
process.exit(missingTotal ? 1 : 0);
