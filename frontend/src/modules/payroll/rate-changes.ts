/**
 * ISH TARIFI o'zgarishi — «qachondan amal qiladi» va «nimadan nimaga».
 *
 * Ish tarifi (so'm/m², foiz) ish TUGAGAN paytda buyumga yoziladi. Ilgari
 * yangi qiymat saqlangan zahoti amal qilardi: kun o'rtasida o'zgarsa
 * ertalabki gilam eski, kechqurungisi yangi narxda hisoblanar, xodim esa
 * hech narsa bilmasdi. Endi rahbar qachondan amal qilishini tanlaydi,
 * tarifi o'zgargan xodim esa xabar oladi (backend `PayRateChangeService`).
 *
 * Fayl UI import qilmaydi: web ham, mobil ham shu mantiqdan o'qiydi,
 * matn uchun `t` va raqam formatlovchi tashqaridan beriladi.
 */

export type RateEffectiveMode = 'now' | 'tomorrow' | 'date';

export interface RateEffectiveState {
  mode: RateEffectiveMode;
  /** `YYYY-MM-DD` — `mode = 'date'` da. */
  date: string;
}

/** Odatiy tanlov — ERTADAN: bugungi kun ikki narxga bo'linmasin. */
export const DEFAULT_RATE_EFFECTIVE: RateEffectiveState = {
  mode: 'tomorrow',
  date: '',
};

/** Serverga yuboriladigan qiymat (`rateEffectiveFrom`). */
export function rateEffectiveValue(state: RateEffectiveState): string {
  if (state.mode === 'date' && state.date) return state.date;
  return state.mode === 'date' ? 'tomorrow' : state.mode;
}

export type WorkRateField =
  | 'model'
  | 'unit'
  | 'percent'
  | 'packPercent'
  | 'driverPickupPercent'
  | 'driverDeliveryPercent'
  | 'driverPickupFee'
  | 'driverDeliveryFee'
  | 'operatorCommissionPercent'
  | 'operatorPerOrder'
  | 'operatorMinOrderAmount';

/** Backend `WorkRateDiff` bilan bir xil shakl. */
export interface WorkRateDiff {
  key: string;
  field: WorkRateField;
  from: number | string | null;
  to: number | string | null;
  serviceId?: string;
  serviceName?: string;
  unitType?: string;
  side?: 'wash' | 'pack' | 'on_site';
}

export type RateChangeStatus = 'scheduled' | 'applied' | 'cancelled';
export type RateChangeSource = 'service_rates' | 'settings' | 'plan';

/** Rahbar ro'yxati (`GET /payroll/rate-changes`). */
export interface RateChangeRow {
  id: string;
  source: RateChangeSource;
  status: RateChangeStatus;
  workerId: string | null;
  workerName: string | null;
  effectiveAt: string;
  appliedAt: string | null;
  createdAt: string;
  createdByName: string | null;
  changes: WorkRateDiff[];
  affectedCount: number;
  /** Shaxsiy reja o'zgarishining o'zi (faqat `source = plan`). */
  patch?: Record<string, unknown> | null;
}

/** Xodimga tegishli o'zgarish — uning O'Z farqi bilan. */
export interface WorkerRateChangeRow {
  id: string;
  source: RateChangeSource;
  status: RateChangeStatus;
  effectiveAt: string;
  appliedAt: string | null;
  changes: WorkRateDiff[];
}

/** Saqlash javobidagi natija. */
export interface RateChangeOutcome {
  status: 'applied' | 'scheduled' | 'none';
  id: string | null;
  effectiveAt: string | null;
  affectedCount: number;
}

type TFn = (key: string, params?: Record<string, string | number>) => string;

const UNIT_KEY: Record<string, string> = {
  sq_meter: 'services.units.sqMeter',
  piece: 'services.units.piece',
  kg: 'services.units.kg',
};

const MONEY_FIELDS: WorkRateField[] = [
  'operatorPerOrder',
  'operatorMinOrderAmount',
  'driverPickupFee',
  'driverDeliveryFee',
];

/**
 * Bitta farqning matni: «Gilam yuvish (yuvish): 1 500 → 1 700 so'm/m²».
 * Backenddagi `rateDiffLabelUz` ning ko'zgusi — u Telegram uchun.
 */
export function describeRateDiff(
  diff: WorkRateDiff,
  t: TFn,
  fmt: (n: number) => string,
): string {
  const num = (v: unknown) => (typeof v === 'number' ? fmt(v) : '—');
  if (diff.field === 'model') {
    const model = (v: unknown) => t(`rateChange.model.${String(v)}`);
    if (diff.to === 'off') return t('rateChange.workOff');
    if (diff.from === 'off' || diff.from == null) {
      return diff.to == null ? t('rateChange.workOn') : t('rateChange.workOnModel', { model: model(diff.to) });
    }
    return t('rateChange.modelChanged', { from: model(diff.from), to: model(diff.to) });
  }
  if (diff.field === 'unit') {
    const unitKey = diff.unitType ? UNIT_KEY[diff.unitType] : undefined;
    const params = {
      service: diff.serviceName ?? '',
      side: diff.side ? t(`rateChange.side.${diff.side}`) : '',
      from: num(diff.from),
      to: num(diff.to),
      unit: unitKey ? t(unitKey) : '',
    };
    return t(unitKey ? 'rateChange.unitLine' : 'rateChange.unitLineNoUnit', params);
  }
  const label =
    diff.field === 'percent' && diff.side
      ? t(`rateChange.percentSide.${diff.side}`)
      : t(`rateChange.field.${diff.field}`);
  if (MONEY_FIELDS.includes(diff.field)) {
    return t('rateChange.moneyLine', { label, from: num(diff.from), to: num(diff.to) });
  }
  return t('rateChange.percentLine', { label, from: num(diff.from), to: num(diff.to) });
}

/**
 * Ekranda ko'rsatiladigan farqlar. Ish haqi O'CHIRILAYOTGAN bo'lsa
 * (`model → off`) har xizmat bo'yicha «2 500 → —» qatorlari o'sha bitta
 * «Ish bo'yicha haq hisoblanmaydi» qatorining takrori — ular tashlanadi.
 */
export function visibleRateDiffs(changes: WorkRateDiff[]): WorkRateDiff[] {
  const off = changes.some((d) => d.field === 'model' && d.to === 'off');
  if (!off) return changes;
  return changes.filter((d) => d.field === 'model' || d.to != null);
}

/**
 * Formadagi o'zgarish xodim puliga SALBIY ta'sir qiladimi — «Hozirdan»
 * yonida ogohlantirish uchun. Qaror SERVERDA (`isReductionDiff`); bu
 * yerdagisi faqat odamni oldindan ogohlantiradi.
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

/** Oddiy son maydoni pasaydimi (forma darajasida). */
export function isNumberReduced(from: unknown, to: unknown): boolean {
  return (Number(to) || 0) < (Number(from) || 0) - 0.0005;
}

/** Hali kuchga kirmagan eng yaqin o'zgarish (xodim kartasidagi banner). */
export function upcomingWorkerRateChange(
  rows: WorkerRateChangeRow[] | null | undefined,
): WorkerRateChangeRow | null {
  const pending = (rows ?? []).filter((r) => r.status === 'scheduled');
  if (!pending.length) return null;
  return [...pending].sort((a, b) => a.effectiveAt.localeCompare(b.effectiveAt))[0]!;
}

/**
 * Kuchga kirmagan BARCHA o'zgarishlar — eng yaqini birinchi. Bir nechta
 * sana bo'lishi odatiy: «ertadan korxona tarifi, 10-sanadan shaxsiy».
 * Faqat eng yaqinini ko'rsatish keyingisini yashirardi.
 */
export function upcomingWorkerRateChanges(
  rows: WorkerRateChangeRow[] | null | undefined,
): WorkerRateChangeRow[] {
  return (rows ?? [])
    .filter((r) => r.status === 'scheduled')
    .sort((a, b) => a.effectiveAt.localeCompare(b.effectiveAt));
}

/** Kuchga kirgan o'zgarishlar — yangisi tepada. */
export function appliedWorkerRateChanges(
  rows: WorkerRateChangeRow[] | null | undefined,
): WorkerRateChangeRow[] {
  return (rows ?? [])
    .filter((r) => r.status === 'applied')
    .sort((a, b) => b.effectiveAt.localeCompare(a.effectiveAt));
}

/** Saqlashdan keyingi xabar kaliti va parametrlari. */
export function rateChangeToast(
  outcome: RateChangeOutcome | null | undefined,
): { key: string; count: number; at: string | null } | null {
  if (!outcome || outcome.status === 'none') return null;
  return {
    key:
      outcome.status === 'scheduled'
        ? 'rateChange.toast.scheduled'
        : 'rateChange.toast.applied',
    count: outcome.affectedCount,
    at: outcome.effectiveAt,
  };
}

// ─── Xodim tarifi oynasi ───────────────────────────────────────────

/** Oynadagi ISH TARIFI maydonlari (asosiy maosh bunga kirmaydi). */
export interface PlanWorkRateFields {
  workRatesEnabled?: boolean;
  inheritRates?: boolean;
  serviceRateOverrides?: { serviceId: string; rate: number; side?: string }[];
  driverPickupPercent?: number;
  driverDeliveryPercent?: number;
  driverPickupFee?: number;
  driverDeliveryFee?: number;
  operatorCommissionPercent?: number;
  operatorPerOrder?: number;
  operatorMinOrderAmount?: number;
}

/** Ikki holatni solishtirish kaliti — faqat ish tarifi maydonlari. */
export function planWorkRateKey(p: PlanWorkRateFields): string {
  const overrides = [...(p.serviceRateOverrides ?? [])]
    .map((o) => `${o.serviceId}:${o.side ?? ''}:${Number(o.rate) || 0}`)
    .sort();
  return JSON.stringify([
    p.workRatesEnabled ?? null,
    p.inheritRates ?? null,
    overrides,
    Number(p.driverPickupPercent) || 0,
    Number(p.driverDeliveryPercent) || 0,
    Number(p.driverPickupFee) || 0,
    Number(p.driverDeliveryFee) || 0,
    Number(p.operatorCommissionPercent) || 0,
    Number(p.operatorPerOrder) || 0,
    Number(p.operatorMinOrderAmount) || 0,
  ]);
}

/**
 * Oynadagi o'zgarish pasaytirishmi (faqat ogohlantirish uchun — qaror
 * serverda). Tuzilma o'zgarishi (tarif manbai, ish haqini o'chirish)
 * ehtiyot bilan pasaytirish deb sanaladi.
 */
export function isPlanWorkRateReduced(
  before: PlanWorkRateFields,
  after: PlanWorkRateFields,
): boolean {
  if (before.workRatesEnabled !== false && after.workRatesEnabled === false) {
    return true;
  }
  if ((before.inheritRates ?? true) !== (after.inheritRates ?? true)) {
    return true;
  }
  const numbers = [
    'driverPickupPercent',
    'driverDeliveryPercent',
    'driverPickupFee',
    'driverDeliveryFee',
    'operatorCommissionPercent',
    'operatorPerOrder',
  ] as const;
  if (numbers.some((k) => isNumberReduced(before[k], after[k]))) return true;
  if (isNumberReduced(after.operatorMinOrderAmount, before.operatorMinOrderAmount)) {
    return true;
  }
  const prev = new Map(
    (before.serviceRateOverrides ?? []).map((o) => [`${o.serviceId}:${o.side ?? ''}`, o.rate]),
  );
  return (after.serviceRateOverrides ?? []).some((o) =>
    isNumberReduced(prev.get(`${o.serviceId}:${o.side ?? ''}`) ?? 0, o.rate),
  );
}

/** Farq QISMLARGA bo'lingan — ekranda eski qiymat chizilib, yangisi qalin. */
export interface RateDiffParts {
  label: string;
  /** Ikkinchi daraja — ish tomoni («yuvish»); ekranda «|» bilan ajratiladi. */
  sub?: string;
  /** `null` — faqat matn (masalan «Ish bo'yicha haq o'chirildi»). */
  from: string | null;
  to: string | null;
}

export function describeRateDiffParts(
  diff: WorkRateDiff,
  t: TFn,
  fmt: (n: number) => string,
): RateDiffParts {
  const num = (v: unknown) => (typeof v === 'number' ? fmt(v) : '—');
  if (diff.field === 'model') {
    return { label: describeRateDiff(diff, t, fmt), from: null, to: null };
  }
  if (diff.field === 'unit') {
    const unitKey = diff.unitType ? UNIT_KEY[diff.unitType] : undefined;
    const value = (v: unknown) =>
      unitKey
        ? t('rateChange.parts.perUnit', { value: num(v), unit: t(unitKey) })
        : t('rateChange.parts.money', { value: num(v) });
    return {
      label: diff.serviceName ?? '',
      ...(diff.side ? { sub: t(`rateChange.side.${diff.side}`) } : {}),
      from: value(diff.from),
      to: value(diff.to),
    };
  }
  const label =
    diff.field === 'percent' && diff.side
      ? t(`rateChange.percentSide.${diff.side}`)
      : t(`rateChange.field.${diff.field}`);
  const key = MONEY_FIELDS.includes(diff.field)
    ? 'rateChange.parts.money'
    : 'rateChange.parts.percent';
  return {
    label,
    from: t(key, { value: num(diff.from) }),
    to: t(key, { value: num(diff.to) }),
  };
}
