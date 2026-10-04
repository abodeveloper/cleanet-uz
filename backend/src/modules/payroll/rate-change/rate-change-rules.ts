import { businessDateKey } from '../../../common/utils/business-time.util';
import { businessDayEdge } from '../../../common/utils/date-range.util';
import type { LaborSide } from '../../../common/settings/role-pay';

/**
 * ISH TARIFI o'zgarishining qoidalari — sof funksiyalar (baza yo'q).
 *
 * Ish tarifi (so'm/m², foiz) ish TUGAGAN paytda buyumga yoziladi
 * (`order_item_work_logs.unit_rate`). Ilgari yangi qiymat saqlangan
 * zahoti amal qilardi va buni hech kim ko'rmasdi: kun o'rtasida
 * o'zgartirilsa ertalabki gilam 1500 dan, kechqurungisi 1700 dan
 * hisoblanardi, xodimga esa xabar bormasdi. Endi rahbar QACHONDAN
 * amal qilishini tanlaydi va tarifi o'zgargan xodim xabar oladi.
 */

/** Mijoz yuboradigan qiymat: `now` | `tomorrow` | `YYYY-MM-DD`. */
export type RateEffectiveInput = string | null | undefined;

/** DTO tekshiruvi — boshqa shakl so'rovni 400 bilan qaytaradi. */
export const RATE_EFFECTIVE_PATTERN = /^(now|tomorrow|\d{4}-\d{2}-\d{2})$/;

export const RATE_EFFECTIVE_NOW = 'now';
export const RATE_EFFECTIVE_TOMORROW = 'tomorrow';

export interface ResolvedRateEffective {
  /** Tarif shu lahzadan amal qiladi. */
  at: Date;
  /** Darhol qo'llanadi (rejalashtirilmaydi). */
  immediate: boolean;
}

/**
 * Qachondan amal qilishini lahzaga aylantiradi.
 *
 * - Berilmasa — **ertadan**. Odatiy tanlov ataylab shu: kun o'rtasida
 *   o'zgargan tarif bitta kunni ikki narxga bo'lardi, xodim esa bugun
 *   eski narxni bilib ishga kelgan.
 * - Sana — o'sha biznes kunining 00:00 (Toshkent). Bugun yoki o'tgan
 *   kun rad etiladi: orqaga sanalash yo'q (ish allaqachon yozilgan,
 *   pul berilgan bo'lishi mumkin) — farq mukofot bilan beriladi.
 */
export function resolveRateEffective(
  input: RateEffectiveInput,
  now: Date = new Date(),
): ResolvedRateEffective | { error: string } {
  const value = (input ?? RATE_EFFECTIVE_TOMORROW).trim();
  if (value === RATE_EFFECTIVE_NOW) return { at: now, immediate: true };

  const todayKey = businessDateKey(now);
  const dayKey =
    value === RATE_EFFECTIVE_TOMORROW ? addDayKey(todayKey, 1) : value;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dayKey)) {
    return { error: "Amal qilish sanasi noto'g'ri" };
  }
  if (dayKey <= todayKey) {
    return {
      error:
        "Tarif o'tgan kundan amal qila olmaydi. Bugundan kerak bo'lsa «Hozirdan» ni tanlang; o'tgan kunlar uchun farqni mukofot bilan bering",
    };
  }
  const at = businessDayEdge(dayKey, 'start');
  if (!at) return { error: "Amal qilish sanasi noto'g'ri" };
  return { at, immediate: false };
}

export function addDayKey(key: string, days: number): string {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + days)).toISOString().slice(0, 10);
}

// ─── Xodimning amaldagi ish tariflari ──────────────────────────────

/**
 * Xodim uchun hisoblanadigan tarif maydonlari.
 * `model` — `off` bo'lsa ish bo'yicha haq umuman yo'q.
 */
export type WorkRateField =
  | 'model'
  | 'unit'
  /** ESKI — «narx ulushi» olib tashlanishidan oldingi tarix yozuvlari. */
  | 'percent'
  | 'packPercent'
  | 'driverPickupPercent'
  | 'driverDeliveryPercent'
  | 'driverPickupFee'
  | 'driverDeliveryFee'
  | 'operatorCommissionPercent'
  | 'operatorPerOrder'
  | 'operatorMinOrderAmount';

/** `percent` — faqat ESKI tarix yozuvlarida (yangi qiymat bo'lmaydi). */
export type WorkRateModel = 'per_unit' | 'percent' | 'off';

/** Bitta tarif qiymati — xodim nuqtai nazaridan (qaysi manbadan bo'lsa ham). */
export interface WorkRateEntry {
  /** Solishtirish kaliti: `unit:<serviceId>:<side>`, `percent` … */
  key: string;
  field: WorkRateField;
  value: number | WorkRateModel;
  serviceId?: string;
  serviceName?: string;
  /** `m2` | `piece` | `kg` — xizmat birligi (xom kod). */
  unitType?: string;
  side?: LaborSide;
}

/** Xodim ko'radigan o'zgarish: NIMA, NIMADAN NIMAGA. */
export interface WorkRateDiff {
  key: string;
  field: WorkRateField;
  from: number | WorkRateModel | null;
  to: number | WorkRateModel | null;
  serviceId?: string;
  serviceName?: string;
  unitType?: string;
  side?: LaborSide;
}

/** Ikki holat orasidagi farq. Hisoblash usuli birinchi, keyin tariflar. */
export function diffWorkRates(
  before: WorkRateEntry[],
  after: WorkRateEntry[],
): WorkRateDiff[] {
  const prev = new Map(before.map((e) => [e.key, e]));
  const next = new Map(after.map((e) => [e.key, e]));
  const keys = [...new Set([...prev.keys(), ...next.keys()])];
  const out: WorkRateDiff[] = [];
  for (const key of keys) {
    const a = prev.get(key);
    const b = next.get(key);
    const from = a?.value ?? null;
    const to = b?.value ?? null;
    if (sameValue(from, to)) continue;
    // Yangi qo'shilgan/olib tashlangan qatorning nol qiymati — o'zgarish
    // emas (xizmat ro'yxatiga kirdi, lekin tarifi baribir 0).
    if ((from == null && to === 0) || (to == null && from === 0)) continue;
    const ref = b ?? a!;
    out.push({
      key,
      field: ref.field,
      from,
      to,
      ...(ref.serviceId ? { serviceId: ref.serviceId } : {}),
      ...(ref.serviceName ? { serviceName: ref.serviceName } : {}),
      ...(ref.unitType ? { unitType: ref.unitType } : {}),
      ...(ref.side ? { side: ref.side } : {}),
    });
  }
  return out.sort((x, y) => fieldOrder(x.field) - fieldOrder(y.field));
}

function sameValue(
  a: number | WorkRateModel | null,
  b: number | WorkRateModel | null,
): boolean {
  if (typeof a === 'number' && typeof b === 'number') {
    return Math.abs(a - b) < 0.005;
  }
  return a === b;
}

const FIELD_ORDER: WorkRateField[] = [
  'model',
  'unit',
  'percent',
  'packPercent',
  'driverPickupPercent',
  'driverDeliveryPercent',
  'driverPickupFee',
  'driverDeliveryFee',
  'operatorCommissionPercent',
  'operatorPerOrder',
  'operatorMinOrderAmount',
];

function fieldOrder(field: WorkRateField): number {
  const i = FIELD_ORDER.indexOf(field);
  return i < 0 ? FIELD_ORDER.length : i;
}

/**
 * O'zgarish xodimning puliga SALBIY ta'sir qiladimi.
 *
 * - tarif/foiz kamaydi;
 * - ish bo'yicha haq o'chirildi (`off`);
 * - Operatorning MINIMAL buyurtma summasi OSHSA ham salbiy: undan kichik
 *   buyurtmada haq 0 bo'ladi.
 */
export function isReductionDiff(diff: WorkRateDiff): boolean {
  if (diff.field === 'model') {
    return diff.to === 'off' || (diff.from !== 'off' && diff.from != null);
  }
  const from = typeof diff.from === 'number' ? diff.from : 0;
  const to = typeof diff.to === 'number' ? diff.to : 0;
  if (diff.field === 'operatorMinOrderAmount') return to > from;
  return to < from;
}

export function hasReduction(diffs: WorkRateDiff[]): boolean {
  return diffs.some(isReductionDiff);
}

// ─── Qaysi maydon «ish tarifi» ─────────────────────────────────────

/**
 * Korxona sozlamasidagi ISH TARIFI maydonlari — shular «qachondan» ga
 * bo'ysunadi. Qolgani (to'lov jadvali, qayta yuvish jarimasi) darhol:
 * ular ish haqi tarifi emas.
 */
export const SETTINGS_RATE_FIELDS = [
  'driverPickupPercent',
  'driverDeliveryPercent',
  'driverPickupFee',
  'driverDeliveryFee',
  'operatorCommissionPercent',
  'operatorPerOrder',
  'operatorMinOrderAmount',
] as const;

/**
 * Xodim rejasidagi ISH TARIFI maydonlari. Asosiy maosh (oylik/kunlik)
 * bunga KIRMAYDI — uning o'z tarixi va o'z sanasi bor
 * (`compensation_base_rates`, `baseEffectiveFrom`).
 */
export const PLAN_RATE_FIELDS = [
  'inheritRates',
  'workRatesEnabled',
  'driverPickupPercent',
  'driverDeliveryPercent',
  'driverPickupFee',
  'driverDeliveryFee',
  'operatorCommissionPercent',
  'operatorPerOrder',
  'operatorMinOrderAmount',
  'serviceRateOverrides',
] as const;

export const SERVICE_RATE_FIELDS = [
  'washerRate',
  'packagerRate',
  'onSiteWasherRate',
] as const;

/** DTO'ni ikkiga bo'ladi: tarif maydonlari va qolgani. */
export function splitFields<T extends object>(
  dto: T,
  rateFields: readonly string[],
): { rate: Partial<T>; rest: Partial<T> } {
  const rate: Record<string, unknown> = {};
  const rest: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(dto)) {
    if (v === undefined) continue;
    if (rateFields.includes(k)) rate[k] = v;
    else rest[k] = v;
  }
  return { rate: rate as Partial<T>, rest: rest as Partial<T> };
}
