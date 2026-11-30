#!/usr/bin/env node
// Agent hujjatlaridagi kod havolalari kodda BORmi — deterministik tekshiruv.
// Kod nomni o'zgartirsa, hujjat esa yo'q nomni aytib qolsa, shu skript qizil
// bo'ladi (2026-11-30 auditida ~80 ta shunday eskirgan da'vo topilgan).
//
// Tekshiriladi: docs/agents/**/*.md, .claude/rules/*.md, docs/ARCHITECTURE.md —
// `backtick` ichidagi:
//   - fayl yo'li ("/" va kengaytma bor) → repodagi fayl yoki uning oxiri;
//   - identifikator (camelCase / PascalCase / SCREAMING_SNAKE, ≥ 6 belgi) →
//     manba fayllarida so'z sifatida uchraydi. `Klass.metod` — metod tekshiriladi.
// Ataylab tarixiy nom (kodda yo'q, lekin hujjatda aytilishi kerak) — ~~`nom`~~.
// Hali tuzatilmagan eski nomlar — scripts/docs-refs.baseline.txt (qisqaradi,
// o'smaydi: ro'yxatdagi nom kodda paydo bo'lsa yoki hujjatdan ketsa ham qizil).
//
// Ishlatish: node scripts/docs-refs.mjs [--json]
import { execFileSync } from 'node:child_process';
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const BASELINE = join(ROOT, 'scripts/docs-refs.baseline.txt');
const SOURCE_EXT = /\.(ts|tsx|js|mjs|cjs|sql|json|sh|yml|yaml|xml|toml)$/;

const files = execFileSync('git', ['-C', ROOT, 'ls-files', '-co', '--exclude-standard'], {
  encoding: 'utf8',
  maxBuffer: 1 << 27,
})
  .split('\n')
  .filter(Boolean);

const words = new Set();
for (const f of files) {
  if (!SOURCE_EXT.test(f) || f.includes('package-lock') || f.startsWith('docs/')) continue;
  let text;
  try {
    text = readFileSync(join(ROOT, f), 'utf8');
  } catch {
    continue;
  }
  for (const m of text.matchAll(/[A-Za-z_$][A-Za-z0-9_$]*/g)) words.add(m[0]);
}

const walk = (dir) =>
  existsSync(dir)
    ? readdirSync(dir).flatMap((n) => {
        const p = join(dir, n);
        return statSync(p).isDirectory() ? walk(p) : p.endsWith('.md') ? [p] : [];
      })
    : [];
const docs = [
  ...walk(join(ROOT, 'docs/agents')),
  ...walk(join(ROOT, '.claude/rules')),
  join(ROOT, 'docs/ARCHITECTURE.md'),
].filter(existsSync);

// `~/...` va `/abs/...` — repo fayli emas (home / tizim yo'li), tekshirilmaydi.
const isPath = (s) =>
  s.includes('/') && /\.[a-z]{2,4}$/.test(s) && !/[\s*<>:]/.test(s) && !/^(https?:|~|\/)/.test(s);
const isIdent = (s) =>
  /^[A-Za-z_][A-Za-z0-9_]{5,}$/.test(s) && (/[a-z][A-Z]/.test(s) || (/^[A-Z0-9_]+$/.test(s) && s.includes('_')));
const pathExists = (s) => files.some((f) => f === s || f.endsWith('/' + s));

const missing = [];
for (const doc of docs) {
  const text = readFileSync(doc, 'utf8').replace(/~~[^~\n]*~~/g, (m) => ' '.repeat(m.length));
  for (const m of text.matchAll(/`([^`\n]+)`/g)) {
    const raw = m[1].trim().replace(/\(.*$/, '').replace(/[.,;:]+$/, '');
    let token = null;
    if (isPath(raw)) token = pathExists(raw) ? null : raw;
    else {
      const id = raw.includes('.') ? raw.split('.').pop() : raw;
      if (isIdent(id) && !words.has(id)) token = id;
    }
    if (token) {
      const line = text.slice(0, m.index).split('\n').length;
      missing.push({ file: relative(ROOT, doc), line, token });
    }
  }
}

const baseline = existsSync(BASELINE)
  ? new Set(
      readFileSync(BASELINE, 'utf8')
        .split('\n')
        .map((l) => l.trim())
        .filter((l) => l && !l.startsWith('#')),
    )
  : new Set();
const missingTokens = new Set(missing.map((m) => m.token));
const unknown = missing.filter((m) => !baseline.has(m.token));
const staleBaseline = [...baseline].filter((t) => !missingTokens.has(t));

if (process.argv.includes('--json')) {
  console.log(JSON.stringify({ unknown, staleBaseline, known: missing.length - unknown.length }));
} else {
  for (const m of unknown) console.log(`${m.file}:${m.line}  \`${m.token}\` — kodda yo'q`);
  for (const t of staleBaseline) console.log(`baseline: \`${t}\` endi topiladi — ro'yxatdan olib tashlang`);
  console.log(
    unknown.length || staleBaseline.length
      ? `QIZIL: ${unknown.length} ta yangi eskirgan havola, ${staleBaseline.length} ta ortiqcha baseline qatori`
      : `OK: ${docs.length} hujjat; ${missing.length} ta havola baseline'dagi ma'lum eski nomlar`,
  );
}
process.exit(unknown.length || staleBaseline.length ? 1 : 0);
