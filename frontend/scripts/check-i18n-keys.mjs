/**
 * i18n guard — kod ishlatayotgan har bir `t('...')` kaliti HAMMA tilda borligini
 * tekshiradi.
 *
 * Nega kerak: kalit topilmasa `useTranslation` xatoga tushmaydi, kalitning
 * o'zini ekranga chiqaradi ("subscription.detail.noExpiry"). Ya'ni xato jim
 * qoladi va faqat foydalanuvchi ko'radi. Bu guard shuni build'da tutib qoladi.
 *
 * Dinamik (shablonli) kalitlar — `t(`a.b.${x}`)` — statik tahlil bilan
 * topilmaydi, shuning uchun ular DYNAMIC_KEYS da qo'lda sanab o'tiladi.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const SRC = join(dirname(fileURLToPath(import.meta.url)), '..', 'src');
const LOCALES = ['uz-latn.ts', 'uz-cyrl.ts', 'ru.ts', 'en.ts'];

/** Shablon bilan yasaladigan kalitlar — enum qiymatlari bo'yicha. */
const DYNAMIC_KEYS = [
  ...['new', 'ai', 'ready', 'working', 'later', 'closed'].flatMap((s) => [
    `orderRequests.pipeline.${s}`,
    `orderRequests.stageHint.${s}`,
    `orderRequests.stageEmpty.${s}`,
  ]),
  ...['hot', 'warm', 'cold'].map((x) => `orderRequests.temperature.${x}`),
  ...['operator', 'failed', 'limit'].map((r) => `orderRequests.instagram.handoff.${r}`),
  ...['limit', 'rejected', 'failed', 'skipped'].map(
    (r) => `orderRequests.instagram.aiIssue.${r}`,
  ),
  ...['trial', 'active', 'expiring_soon', 'grace', 'expired', 'suspended', 'cancelled', 'archived']
    .map((s) => `subscription.states.${s}`),
  ...['cash', 'card', 'bank_transfer', 'payme', 'click', 'other']
    .map((s) => `subscription.methods.${s}`),
  ...['day', 'month'].map((u) => `subscription.renew.plus_${u}`),
  ...['suspend', 'resume', 'unlimited', 'limited'].flatMap((a) => [
    `subscription.confirm.${a}.title`,
    `subscription.confirm.${a}.description`,
    `subscription.confirm.${a}.confirm`,
  ]),
  'subscription.confirm.limited.descriptionWithDate',
  ...['archive', 'restore', 'delete'].flatMap((a) => [
    `companies.confirm.${a}.title`,
    `companies.confirm.${a}.description`,
    `companies.confirm.${a}.confirm`,
  ]),
  'settings.company.timingRules.range',
  ...['workshop', 'reminders', 'priority'].map(
    (g) => `settings.company.timingRules.groups.${g}`,
  ),
  ...[
    'drying_hours',
    'reminder_first_minutes',
    'reminder_last_minutes',
    'day_reminder_hour',
    'storage_notice_days',
    'debt_notice_days',
    'quality_call_hour',
    'express_wait_minutes',
    'express_stage_minutes',
    'urgent_wait_minutes',
    'urgent_stage_minutes',
  ].flatMap((c) => [
    `settings.company.timingRules.fields.${c}.label`,
    `settings.company.timingRules.fields.${c}.hint`,
    `settings.company.timingRules.fields.${c}.unit`,
  ]),
  ...['intake_location', 'drying_location', 'packaging_rack', 'warehouse_location'].map(
    (c) => `orderDetail.physicalLocationLabels.${c}`,
  ),
  ...[
    'subscriptionTrialDays',
    'subscriptionWarnDays',
    'subscriptionGraceDays',
    'autoArchiveDays',
    'purgeAfterDays',
  ].flatMap((k) => [
    `settings.platform.rules.${k}.label`,
    `settings.platform.rules.${k}.hint`,
  ]),
  // Gemini ovoz tavsiflari — `t(desc)` dinamik (VOICE_DESC xaritasi).
  ...['Kore', 'Puck', 'Zephyr', 'Charon', 'Leda', 'Sulafat'].map(
    (v) => `assistant.voice.desc${v}`,
  ),
];

async function loadLocale(name) {
  let src = readFileSync(join(SRC, 'i18n', 'locales', name), 'utf8');
  src = src.replace(/^import type[\s\S]*?;\n/m, '');
  src = src.replace(/^export const \w+(\s*:\s*[\w.]+)? = /m, 'export default ');
  src = src.replace(/^export type [\s\S]*$/m, '');
  const url = 'data:text/javascript;base64,' + Buffer.from(src).toString('base64');
  return (await import(url)).default;
}

function collectFiles(dir, out = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) collectFiles(path, out);
    else if (/\.tsx?$/.test(entry.name) && !path.includes(join('i18n', 'locales'))) out.push(path);
  }
  return out;
}

function hasKey(obj, key) {
  return key.split('.').reduce((acc, part) => (acc == null ? undefined : acc[part]), obj) !== undefined;
}

const used = new Set(DYNAMIC_KEYS);
for (const file of collectFiles(SRC)) {
  const src = readFileSync(file, 'utf8');
  for (const match of src.matchAll(/\bt\(\s*['"]([a-zA-Z0-9_.]+)['"]/g)) used.add(match[1]);
}

let failed = false;
for (const name of LOCALES) {
  const locale = await loadLocale(name);
  const missing = [...used].filter((key) => !hasKey(locale, key)).sort();
  if (missing.length) {
    failed = true;
    console.error(`\n❌ ${name} — ${missing.length} ta kalit yetishmayapti:`);
    missing.forEach((key) => console.error(`   ${key}`));
  }
}

if (failed) {
  console.error(
    '\nKalitni tegishli blok ichiga qo\'shing. Diqqat: bir xil nomli bloklar ' +
      "(masalan `filters`, `actions`, `detail`) bir necha bo'limda uchraydi — " +
      "kalitni to'g'ri bo'limga qo'yganingizni tekshiring.\n",
  );
  process.exit(1);
}

console.log(`✅ i18n: ${used.size} ta kalit ${LOCALES.length} tilda to'liq`);
