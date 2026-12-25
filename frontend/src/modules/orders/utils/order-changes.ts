import { formatDurationMinutes } from '../../../lib/stage-duration';
import { formatMoney } from '@/lib/utils';

type TranslateFn = (
  key: string,
  params?: Record<string, string | number>,
) => string;

export type ChangeLine = { field: string; label: string; from: string; to: string };

/** Pul sifatida ko'rsatiladigan maydonlar. */
const MONEY_FIELDS = new Set([
  'totalAmount',
  'unitPrice',
  'discountValue',
  'paidAmount',
]);

/** Sana/vaqt sifatida ko'rsatiladigan maydonlar. */
const DATE_FIELDS = new Set([
  'pickupScheduledAt',
  'onSiteScheduledAt',
  'deliveryScheduledAt',
  'expectedRetrievalAt',
  // Va'da muddati ham sana — aks holda tarixda xom ISO satri chiqadi
  // («— → 2026-09-09T13:00:00.000Z»).
  'promisedAt',
  'dryReadyAt',
]);

/** Qiymati kod bo'lgan (tarjima qilinadigan) maydonlar. */
const CODE_FIELDS: Record<string, string> = {
  orderType: 'orderType',
  // Eski yozuvlar — 2026-yilgacha tur va shoshilinch bitta maydonda edi.
  priority: 'orderPriorityLegacy',
  discountType: 'orderDetail.discountType',
  pickupMode: 'orderDetail.logisticsMode',
  deliveryMode: 'orderDetail.logisticsMode',
};

function translateCode(t: TranslateFn, prefix: string, code: string): string {
  const key = `${prefix}.${code}`;
  const label = t(key);
  return label === key ? code : label;
}

/**
 * Bitta qiymatni o'qiladigan matnga aylantiradi.
 * `formatDateTime` tashqaridan beriladi — sana formati foydalanuvchi
 * sozlamasiga bog'liq va bu util i18n hookiga kira olmaydi.
 */
function formatValue(
  field: string,
  value: unknown,
  t: TranslateFn,
  formatDateTime: (iso: string) => string,
): string {
  if (value == null || value === '') return '—';
  const raw = String(value);

  if (MONEY_FIELDS.has(field)) return formatMoney(raw);
  if (DATE_FIELDS.has(field)) {
    const parsed = new Date(raw);
    return Number.isNaN(parsed.getTime()) ? raw : formatDateTime(raw);
  }
  if (field === 'dryingMinutes') return formatDurationMinutes(Number(raw), t);
  if (CODE_FIELDS[field]) return translateCode(t, CODE_FIELDS[field], raw);
  // Avtomatik qo'shilganlar belgi bilan keladi (`gift`, `bonus:bot`,
  // `referral:reward`) — kod (BAHOR20) esa o'zicha qoladi. «:» i18next'da
  // nomlar fazosi ajratgichi, shuning uchun kalitda «_».
  if (field === 'promoCode') {
    return raw
      .split(', ')
      .map((token) =>
        /^[a-z]+(:[a-z]+)?$/.test(token)
          ? translateCode(t, 'orderDetail.promoTokens', token.replace(':', '_'))
          : token,
      )
      .join(', ');
  }
  if (typeof value === 'boolean') {
    return value ? t('common.yes') : t('common.no');
  }
  return raw;
}

/**
 * Jurnaldagi `metadata.changes` ni ko'rsatiladigan qatorlarga aylantiradi.
 *
 * Shakl backend bilan bitta: `{ maydon: { from, to } }`
 * (`common/utils/field-diff.util.ts`). Turg'un shakl bo'lgani uchun bitta
 * renderer barcha «yangilash» hodisalariga yetadi.
 */
export function buildChangeLines(
  metadata: Record<string, unknown> | null | undefined,
  t: TranslateFn,
  formatDateTime: (iso: string) => string,
): ChangeLine[] {
  const rejected = rejectedPromoLines(metadata, t);
  const changes = metadata?.changes;
  if (!changes || typeof changes !== 'object') return rejected;

  const lines = Object.entries(changes as Record<string, unknown>)
    .filter(
      (entry): entry is [string, { from: unknown; to: unknown }] =>
        Boolean(entry[1]) &&
        typeof entry[1] === 'object' &&
        'from' in (entry[1] as object) &&
        'to' in (entry[1] as object),
    )
    .map(([field, change]) => {
      const labelKey = `orderDetail.changeFields.${field}`;
      const label = t(labelKey);
      return {
        field,
        label: label === labelKey ? field : label,
        from: formatValue(field, change.from, t, formatDateTime),
        to: formatValue(field, change.to, t, formatDateTime),
      };
    });
  return [...lines, ...rejected];
}

/**
 * Mijoz so'rovda yozgan kod buyurtma ochilganda o'tmadi — sababi bilan.
 * Ilgari faqat bazada qolar, mijoz chegirma kutib yurganini hech kim bilmasdi.
 */
function rejectedPromoLines(
  metadata: Record<string, unknown> | null | undefined,
  t: TranslateFn,
): ChangeLine[] {
  const list = metadata?.promoRejected;
  if (!Array.isArray(list)) return [];
  return (list as { code?: string; reason?: string }[])
    .filter((x) => x?.code && x.reason)
    .map((x) => ({
      field: 'promoRejected',
      label: t('orderDetail.changeFields.promoRejected'),
      from: x.code!,
      to: t(`promotions.rejection.${x.reason}`),
    }));
}
