#!/usr/bin/env node
/**
 * AI yordamchi EVAL — real savollar to'plamida model to'g'ri tool'ni
 * chaqiryaptimi (`ai-eval-questions.json`). Har savol HAQIQIY model
 * chaqiruvi: pul va kvota sarflaydi, shuning uchun `npm test` ga kirmaydi.
 *
 *   node scripts/ai-eval.mjs                       # lokal, seed rahbar
 *   node scripts/ai-eval.mjs --only kassa          # savolda «kassa» borlari
 *   node scripts/ai-eval.mjs --delay 20            # savollar orasida 20 s (bepul kvota RPM)
 *   node scripts/ai-eval.mjs --url https://api.… --phone +998… --password …
 *
 * Natija: har savol uchun ✓/✗, chaqirilgan tool'lar, vaqt; oxirida foiz.
 * Har o'zgarishdan keyin (prompt, tool tavsifi, model) ishga tushiring va
 * foizni oldingisi bilan solishtiring.
 */
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const arg = (name, def) => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : def;
};
const URL_BASE = arg('url', 'http://localhost:3000');
const PHONE = arg('phone', '+998901234567');
const PASSWORD = arg('password', 'admin123');
const ONLY = arg('only', '')?.toLowerCase();
const DELAY_MS = Number(arg('delay', '0')) * 1000;

const { cases } = JSON.parse(
  readFileSync(join(here, 'ai-eval-questions.json'), 'utf8'),
);

async function login() {
  const res = await fetch(`${URL_BASE}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ phone: PHONE, password: PASSWORD, faceCapable: true }),
  });
  const body = await res.json();
  if (!body.accessToken) {
    throw new Error(`Kirib bo'lmadi: ${JSON.stringify(body).slice(0, 200)}`);
  }
  return body.accessToken;
}

/** Oqimni oxirigacha o'qiydi: bosqichlar va yakuniy natija yoki xato. */
async function ask(token, message) {
  const res = await fetch(`${URL_BASE}/ai/assistant/ask/stream`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ message, locale: 'uz-latn' }),
  });
  if (!res.ok) return { error: `HTTP ${res.status}` };
  const text = await res.text();
  let result = null;
  let error = null;
  for (const block of text.split('\n\n')) {
    const line = block.split('\n').find((l) => l.startsWith('data:'));
    if (!line) continue;
    const ev = JSON.parse(line.slice(5));
    if (ev.type === 'result') result = ev.data;
    if (ev.type === 'error') error = [ev.message].flat().join(', ');
  }
  return result ? { result } : { error: error ?? 'natija kelmadi' };
}

function judge(c, tools) {
  if (c.noTools) return tools.length === 0;
  if (c.allTools) return c.allTools.every((t) => tools.includes(t));
  if (c.anyTools) return c.anyTools.some((t) => tools.includes(t));
  return true;
}

const token = await login();
const picked = cases.filter((c) => !ONLY || c.q.toLowerCase().includes(ONLY));
let passed = 0;
let failed = 0;
let errors = 0;
for (const [i, c] of picked.entries()) {
  if (i > 0 && DELAY_MS) await new Promise((r) => setTimeout(r, DELAY_MS));
  const started = Date.now();
  const { result, error } = await ask(token, c.q);
  const secs = ((Date.now() - started) / 1000).toFixed(1);
  if (error) {
    errors += 1;
    console.log(`⚠ ${c.q}\n    xato: ${error.slice(0, 160)}`);
    continue;
  }
  const tools = result.dataTools ?? [];
  const ok = judge(c, tools);
  if (ok) passed += 1;
  else failed += 1;
  const want = c.noTools
    ? 'tool yo‘q'
    : (c.allTools ?? c.anyTools ?? []).join(c.allTools ? ' + ' : ' | ');
  console.log(
    `${ok ? '✓' : '✗'} ${c.q}  (${secs} s${result.cached ? ', kesh' : ''})\n    chaqirildi: ${tools.join(', ') || '—'}${ok ? '' : `\n    kutilgan:   ${want}`}`,
  );
}
const judged = passed + failed;
console.log(
  `\nNatija: ${passed}/${judged} to‘g‘ri (${judged ? Math.round((passed / judged) * 100) : 0}%)` +
    (errors ? `, ${errors} ta xato (kvota/kalit — hisobga olinmadi)` : ''),
);
process.exit(failed > 0 ? 1 : 0);
