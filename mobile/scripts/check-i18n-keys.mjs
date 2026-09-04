/**
 * i18n guard (mobil) — koddagi har bir `t('...')` kaliti HAMMA tilda
 * borligini tekshiradi.
 *
 * Nega kerak: kalit topilmasa `useTranslation` xato bermaydi, kalitning
 * o'zini ekranga chiqaradi («orders.empty.title»). Ya'ni xato jim qoladi va
 * faqat foydalanuvchi ko'radi. Bu guard shuni build oldidan tutib qoladi.
 *
 * Tarjimalar web bilan ULASHILGAN (`frontend/src/i18n/locales`), shuning
 * uchun yetishmayotgan kalit o'sha yerga qo'shiladi — to'rtala tilga.
 */
import { readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const LOCALES_DIR = join(ROOT, '..', 'frontend', 'src', 'i18n', 'locales');
const LOCALES = ['uz-latn.ts', 'uz-cyrl.ts', 'ru.ts', 'en.ts'];
const SCAN_DIRS = [join(ROOT, 'app'), join(ROOT, 'src')];

/** Shablon bilan yasaladigan kalitlar — enum qiymatlari bo'yicha. */
const DYNAMIC_KEYS = [
  // `nav.ts` dagi TAB_LABEL_OVERRIDE — kalitlar xaritada, `t()` da emas.
  ...['dashboard', 'tasks', 'myWork', 'myCash', 'followUps'].map(
    (k) => `mobile.tabLabels.${k}`,
  ),
  ...[
    'order_created',
    'follow_up_scheduled',
    'declined',
    'follow_up_completed',
    'follow_up_cancelled',
    'follow_up_rescheduled',
    'follow_up_no_order',
    'follow_up_declined_after_call',
    'follow_up_unreachable',
    'quality_satisfied',
    'quality_neutral',
    'quality_complaint',
    'quality_unreachable',
  ].map((k) => `customers.calls.types.${k}`),
  ...['order', 'task', 'payment', 'warehouse', 'system'].map(
    (c) => `notifications.categories.${c}`,
  ),
  ...['asc', 'desc'].map((o) => `common.sort.${o}`),
  ...['create', 'update', 'delete'].map((a) => `auditHub.domain.action.${a}`),
  ...[
    'company',
    'subscription',
    'service',
    'payroll_settings',
    'compensation_plan',
    'customer',
    'user',
  ].map((e) => `auditHub.domain.entity.${e}`),
  ...['archive', 'restore', 'delete'].flatMap((a) => [
    `companies.confirm.${a}.title`,
    `companies.confirm.${a}.description`,
    `companies.confirm.${a}.confirm`,
  ]),
  ...['create', 'update', 'delete', 'approve', 'reject', 'refund'].map(
    (a) => `finance.audit.action.${a}`,
  ),
  ...['narx', 'sifat', 'premium'].map((s) => `customerSegment.${s}`),
  ...['instagram', 'telegram', 'referral', 'manual'].map(
    (s) => `customerSource.${s}`,
  ),
  ...[
    'no_admin',
    'purge_ready',
    'expired',
    'grace',
    'suspended',
    'expiring',
  ].map((r) => `dashboard.superAdmin.worklist.reasons.${r}`),
  ...[
    'water',
    'electricity',
    'gas',
    'rent',
    'salary',
    'chemicals',
    'fuel',
    'transport',
    'equipment',
    'tax',
    'food',
    'other',
  ].map((c) => `expenses.categories.${c}`),
  ...['pending', 'completed', 'failed', 'refunded'].map(
    (s) => `finance.income.status.${s}`,
  ),
  ...[
    'cash',
    'click',
    'terminal',
    'bank',
    'revenue',
    'operating_expense',
    'salary_expense',
    'employee_payable',
  ].map((a) => `finance.ledger.account.${a}`),
  ...['overdue', 'today', 'upcoming'].map((u) => `followUps.urgency.${u}`),
  ...['order', 'call_later', 'declined', 'unreachable'].map(
    (r) => `followUps.complete.results.${r}`,
  ),
  ...['satisfied', 'neutral', 'dissatisfied', 'unreachable'].map(
    (r) => `followUps.quality.feedback.results.${r}`,
  ),
  ...['all', 'satisfied', 'neutral', 'dissatisfied', 'unreachable'].map(
    (r) => `followUps.quality.history.filters.${r}`,
  ),
  ...['satisfaction', 'rated', 'complaints', 'unreachable'].map(
    (r) => `followUps.quality.history.stats.${r}`,
  ),
  ...['customer', 'result', 'order', 'fulfillmentMode', 'operator', 'completedAt', 'note'].map(
    (r) => `followUps.quality.history.table.${r}`,
  ),
  'followUps.tabs.qualityHistory',
  'followUps.quality.queueTab.description',
  ...['in_app', 'push', 'sms', 'telegram'].map(
    (c) => `notificationSettings.channels.${c}`,
  ),
  ...[
    'new_order',
    'pickup',
    'on_site',
    'intake',
    'wash_queue',
    'packaging',
    'order_ready',
    'delivery',
    'payments',
    'warehouse',
    'followup',
    'quality',
    'debt',
    'security',
    'subscription',
    'customer_pickup',
    'customer_onsite_visit',
    'customer_delivery',
    'customer_ready',
    'customer_debt',
  ].map((k) => `notificationSettings.topics.${k}`),
  ...[
    'accrual',
    'advance',
    'settlement',
    'reimbursement',
    'expense_due',
    'bonus',
    'penalty',
  ].flatMap((k) => [
    `payroll.accounts.${k}`,
    `payroll.accounts.kindHint.${k}`,
  ]),
  ...[
    'super_admin',
    'company_admin',
    'operator',
    'cashier',
    'driver',
    'on_site_washer',
    'washer',
    'packager',
  ].map((r) => `roles.${r}`),
  ...['pickup', 'delivery', 'operator'].map(
    (k) => `reports.workforce.src_${k}`,
  ),
  ...[
    'login_success',
    'login_failure',
    'password_change',
    'password_reset_request',
    'password_reset_success',
    'password_reset_failure',
    'user_created',
    'user_updated',
    'user_deleted',
  ].map((e) => `security.audit.event.${e}`),
  ...['intake_location', 'drying_location', 'packaging_rack', 'warehouse_location'].flatMap((f) => [
    `settings.company.fieldRules.fields.${f}.label`,
    `settings.company.fieldRules.fields.${f}.hint`,
  ]),
  ...[
    'subscriptionTrialDays',
    'subscriptionWarnDays',
    'subscriptionGraceDays',
    'autoArchiveDays',
    'purgeAfterDays',
    'platformAuditRetentionDays',
  ].flatMap((k) => [
    `settings.platform.rules.${k}.label`,
    `settings.platform.rules.${k}.hint`,
  ]),
  ...['step1', 'step2', 'step3', 'step4'].map(
    (s) => `settings.telephony.${s}`,
  ),
  ...['cash', 'card', 'bank_transfer', 'payme', 'click', 'other'].map(
    (m) => `subscription.methods.${m}`,
  ),
  ...['day', 'month'].map((u) => `subscription.renew.plus_${u}`),
  ...[
    'trial',
    'active',
    'expiring_soon',
    'grace',
    'expired',
    'suspended',
    'cancelled',
    'archived',
  ].map((s) => `subscription.states.${s}`),
  ...['storage', 'rewash', 'reschedule'].flatMap((d) => [
    `tasks.intake.disposition.${d}.label`,
    `tasks.intake.disposition.${d}.hint`,
  ]),
  ...['pickup', 'rework', 'not_accepted'].map(
    (r) => `tasks.intake.reason.${r}`,
  ),
  ...['pool', 'assigned', 'en_route', 'working', 'done'].map(
    (s) => `tasks.onSite.empty.${s}`,
  ),
  ...[
    'threshold',
    'uncollectible',
    'goodwill',
    'quality',
    'error',
    'other',
  ].map((w) => `waiver.types.${w}`),
  // `platformAudit.notes.*` — server yozadigan ichki kodlar; ro'yxati
  // backendda o'zgaradi, shuning uchun bu yerda sanab o'tilmaydi.
];

async function loadLocale(name) {
  let src = readFileSync(join(LOCALES_DIR, name), 'utf8');
  src = src.replace(/^import type[\s\S]*?;\n/m, '');
  src = src.replace(/^export const \w+(\s*:\s*[\w.]+)? = /m, 'export default ');
  src = src.replace(/^export type [\s\S]*$/m, '');
  const url =
    'data:text/javascript;base64,' + Buffer.from(src).toString('base64');
  return (await import(url)).default;
}

function collectFiles(dir, out = []) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) collectFiles(path, out);
    else if (/\.tsx?$/.test(entry.name)) out.push(path);
  }
  return out;
}

function hasKey(obj, key) {
  return (
    key
      .split('.')
      .reduce((acc, part) => (acc == null ? undefined : acc[part]), obj) !==
    undefined
  );
}

const used = new Set(DYNAMIC_KEYS);
for (const dir of SCAN_DIRS) {
  for (const file of collectFiles(dir)) {
    const src = readFileSync(file, 'utf8');
    for (const match of src.matchAll(/\bt\(\s*'([a-zA-Z0-9_.]+)'/g)) {
      used.add(match[1]);
    }
  }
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
    "\nKalitni `frontend/src/i18n/locales` dagi TO'RTALA faylga qo'shing — " +
      'tarjimalar web bilan ulashilgan.\n',
  );
  process.exit(1);
}

console.log(`✅ i18n (mobil): ${used.size} ta kalit ${LOCALES.length} tilda to'liq`);
