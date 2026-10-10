import { RewashPenaltyMode } from '../../entities/payroll-settings.entity';
import { roundMoney } from '../../common/utils/money.util';
import { isClientRewashReturn } from './rewash-penalty.rules';

/**
 * «Qayta yuvish» sahifasi (`/rewash`) — SOF yig'ish qoidalari.
 *
 * Manba — qaytarilgan ish yozuvlari (`status = returned`) va ularga
 * bog'langan hisob yozuvlari: qat'iy jarima (`penalty_adjustment_id`) va
 * qaytarilgan ish haqi (`pay_reversal_adjustment_id`). Raqamlar xodim
 * hisobidagi yozuvlarning O'ZIDAN olinadi — sahifa bilan hisob hech qachon
 * bir-biridan farq qilmasin. Bekor qilingan yozuv (`cancelled_at`) summaga
 * kirmaydi, lekin qaytarishning o'zi sanaladi va qatorda «bekor qilingan»
 * bo'lib turadi (izsiz yo'qolmasin).
 *
 * Oyna — KALENDAR OYI (hisobot). Limit esa oyga emas, ISHGA bog'liq —
 * xodimning oxirgi N ta ishi (`rewash-penalty.rules.ts`). Shuning uchun
 * «limit ichida edimi?» qaytish paytida muhrlangan raqamdan
 * (`windowOrdinal`) o'qiladi, «limit» ustuni esa oynaning HOZIRGI holati
 * (`windowUsed` — servis hisoblaydi).
 */

export interface RewashLogRow {
  logId: string;
  orderItemId: string;
  orderId: string;
  orderNumber: number | null;
  shortId: string | null;
  serviceName: string | null;
  /** Buyumning HOZIRGI holati — qayta yuvish bajarildimi. */
  itemStatus: string | null;
  workerId: string;
  workerName: string;
  workerRole: string;
  /** Ish yozuvining roli (washer / packager / on_site_washer). */
  role: string;
  returnedAt: Date;
  returnedByRole: string | null;
  returnedByName: string | null;
  reason: string | null;
  category: string | null;
  /** Bekor qilinmagan jarima summasi; yo'q bo'lsa 0. */
  penalty: number;
  /** Jarima yozilgan-u, keyin bekor qilingan. */
  penaltyCancelled: boolean;
  /** Bekor qilinmagan qaytarilgan ish haqi; yo'q bo'lsa 0. */
  payBack: number;
  /** Qaytish paytida limit oynasida nechanchi edi (muhrlangan); eski — null. */
  windowOrdinal?: number | null;
}

export interface RewashRule {
  /** Versiya kuchga kirgan payt (oy ichida bo'lsa — oy o'rtasida yoqilgan/o'chirilgan). */
  effectiveFrom?: Date;
  enabled: boolean;
  mode: RewashPenaltyMode;
  amount: number;
  freeQuota: number;
  /** Limit oynasi — xodimning oxirgi N ta ishi. */
  windowSize: number;
  internalWasherPercent: number;
  clientWasherPercent: number;
}

/**
 * Limit holati — xodimning oxirgi `window` ta ishida `used` ta qaytish,
 * `quota` tasi bepul. Faqat «Limit + jarima» rejimida.
 */
export type RewashLimit = {
  kind: 'window';
  quota: number;
  window: number;
  used: number;
  remaining: number;
};

/**
 * Nega shu xodimdan jarima yozildi yoki YOZILMADI — qatorda aytiladi.
 * Ilgari jarimasiz qatorda faqat «—» turardi va rahbar «limit ichidami,
 * ulushi yo'qmi, yo bekor qilinganmi?» deb taxmin qilardi.
 */
export type RewashChargeStatus =
  | 'charged'
  | 'free'
  | 'no_share'
  | 'cancelled'
  | 'off'
  | 'none';

export interface RewashCharge {
  workerId: string;
  name: string;
  role: string;
  penalty: number;
  payBack: number;
  status: RewashChargeStatus;
}

export interface RewashWorkerRow {
  workerId: string;
  name: string;
  role: string;
  returns: number;
  /** Shu oyda ishlagan gilamlari (sifat konteksti); ma'lumot yo'q — null. */
  handled: number | null;
  /** Qaytish ulushi, % (returns / handled). */
  rate: number | null;
  penalty: number;
  payBack: number;
  total: number;
  limit: RewashLimit | null;
}

export interface RewashEvent {
  orderItemId: string;
  orderId: string;
  orderNumber: number | null;
  shortId: string | null;
  serviceName: string | null;
  itemStatus: string | null;
  returnedAt: string;
  source: 'client' | 'shop';
  returnedByRole: string | null;
  returnedByName: string | null;
  reason: string | null;
  category: string | null;
  charges: RewashCharge[];
}

export interface RewashOverview {
  month: string;
  rule: RewashRule;
  totals: {
    returns: number;
    client: number;
    shop: number;
    /** Shu oyda ishlangan gilamlar (yuvish/qadoqlash). */
    handled: number;
    /** Qaytish ulushi, % — `handled` 0 bo'lsa null. */
    rate: number | null;
    penalty: number;
    payBack: number;
    total: number;
  };
  /** Sabablar — eng ko'pi tepada (kategoriya yo'q eski yozuv — `other`). */
  reasons: { category: string; count: number }[];
  workers: RewashWorkerRow[];
  events: RewashEvent[];
}

export interface RewashBuildOptions {
  /** Har qaytarish O'SHA paytdagi qoida bilan izohlanadi (versiyalar). */
  ruleAt?: (at: Date) => RewashRule & { versionId?: string | null };
  /**
   * Xodim oynasidagi HOZIRGI qaytishlar soni (oxirgi N ta ish ichida, qoida
   * kuchga kirgandan beri) — «limit» ustuni. Bo'lmasa limit 0 dan.
   */
  windowUsed?: Map<string, number>;
}

export interface RewashHandled {
  total: number;
  byWorker: Map<string, number>;
}

/** Bitta qaytarish = bitta buyum + bitta qaytarish payti (bir nechta ish yozuvi bo'lishi mumkin). */
const eventKey = (row: RewashLogRow) =>
  `${row.orderItemId}|${Math.floor(row.returnedAt.getTime() / 1000)}`;

const pct = (part: number, whole: number) =>
  whole > 0 ? Math.round((part / whole) * 1000) / 10 : null;

export function rewashLimitFor(rule: RewashRule, used: number): RewashLimit | null {
  if (rule.mode !== RewashPenaltyMode.FREE_QUOTA) return null;
  const quota = Math.max(0, Math.floor(rule.freeQuota || 0));
  return {
    kind: 'window',
    quota,
    window: Math.max(1, Math.floor(rule.windowSize || 0)),
    used,
    remaining: Math.max(0, quota - used),
  };
}

/**
 * Jarimasiz qatorning sababi. Yozuvning o'zidan (jarima bor/bekor) va
 * qoida tuzilishidan (ulush 0%, limit rejimi) chiqariladi — taxmin emas:
 * `none` qoladi, agar sabab aniqlanmasa (masalan jarima keyin yoqilgan).
 */
export function rewashChargeStatus(
  rule: RewashRule,
  input: {
    penalty: number;
    penaltyCancelled: boolean;
    role: string;
    source: 'client' | 'shop';
    /** Shu qaytarishda ikkinchi rol (yuvuvchi/qadoqlovchi) ham bormi. */
    otherRolePresent: boolean;
    /** Limit oynasida nechanchi qaytarish (1 dan; muhrlangan yoki eski sanoq). */
    ordinal: number;
  },
): RewashChargeStatus {
  if (input.penalty > 0) return 'charged';
  if (input.penaltyCancelled) return 'cancelled';
  if (!rule.enabled || rule.amount <= 0) return 'off';
  const washerPct =
    input.source === 'shop' ? rule.internalWasherPercent : rule.clientWasherPercent;
  if (input.otherRolePresent) {
    if (input.role === 'washer' && washerPct <= 0) return 'no_share';
    if (input.role === 'packager' && washerPct >= 100) return 'no_share';
  }
  // «Limit ichida» faqat haqiqatan limit ichida bo'lsa. Limitdan oshgan,
  // lekin jarimasi yo'q qaytarish (qoida keyin o'zgargan) — sababsiz
  // `none`: yolg'on izoh yozilmasin.
  const quota = Math.max(0, Math.floor(rule.freeQuota || 0));
  if (rule.mode === RewashPenaltyMode.FREE_QUOTA) {
    return input.ordinal <= quota ? 'free' : 'none';
  }
  return 'none';
}

export function buildRewashOverview(
  month: string,
  rule: RewashRule,
  rows: RewashLogRow[],
  handled: RewashHandled = { total: 0, byWorker: new Map() },
  options: RewashBuildOptions = {},
  eventLimit = 200,
): RewashOverview {
  const ruleAt = options.ruleAt ?? (() => rule);
  const groups = new Map<string, RewashLogRow[]>();
  for (const row of [...rows].sort((a, b) => a.returnedAt.getTime() - b.returnedAt.getTime())) {
    const key = eventKey(row);
    const list = groups.get(key);
    if (list) list.push(row);
    else groups.set(key, [row]);
  }

  const events: (RewashEvent & { at: number })[] = [];
  const workers = new Map<string, RewashWorkerRow & { keys: Set<string> }>();
  // ZAXIRA: muhrlanmagan (eski, oylik limit davridagi) qaytarishlar uchun
  // xronologik tartib raqami — qoida versiyasi ichida.
  const ordinals = new Map<string, number>();

  for (const [key, logs] of groups) {
    const first = logs[0]!;
    const eventRule = ruleAt(first.returnedAt);
    const versionKey = String(
      ('versionId' in eventRule ? eventRule.versionId : null) ??
        eventRule.effectiveFrom?.getTime() ??
        0,
    );
    const source = isClientRewashReturn(first.returnedByRole) ? 'client' : 'shop';
    const roles = new Set(logs.map((l) => l.role));
    const charges: RewashCharge[] = [];

    const ordinalOf = new Map<string, number>();
    for (const id of new Set(logs.map((l) => l.workerId))) {
      // Tartib raqami QOIDA versiyasi ichida: yangi qoida — yangi sanoq.
      const k = `${id}|${versionKey}`;
      const n = (ordinals.get(k) ?? 0) + 1;
      ordinals.set(k, n);
      // Muhrlangan raqam (qaytish paytidagi oyna) ustun — sanoq zaxira.
      const sealed = logs.find((l) => l.workerId === id && l.windowOrdinal != null);
      ordinalOf.set(id, sealed?.windowOrdinal ?? n);
    }

    for (const row of logs) {
      const otherRolePresent =
        (row.role === 'washer' && roles.has('packager')) ||
        (row.role === 'packager' && roles.has('washer'));
      const status = rewashChargeStatus(eventRule, {
        penalty: row.penalty,
        penaltyCancelled: row.penaltyCancelled,
        role: row.role,
        source,
        otherRolePresent,
        ordinal: ordinalOf.get(row.workerId) ?? 1,
      });
      // Bir buyumda bitta xodimning ikki yozuvi (ikki rol) — bitta qator.
      const charge = charges.find((c) => c.workerId === row.workerId);
      if (charge) {
        charge.penalty = roundMoney(charge.penalty + row.penalty);
        charge.payBack = roundMoney(charge.payBack + row.payBack);
        if (status === 'charged') charge.status = 'charged';
      } else {
        charges.push({
          workerId: row.workerId,
          name: row.workerName,
          role: row.role,
          penalty: roundMoney(row.penalty),
          payBack: roundMoney(row.payBack),
          status,
        });
      }

      let worker = workers.get(row.workerId);
      if (!worker) {
        const done = handled.byWorker.get(row.workerId) ?? null;
        worker = {
          workerId: row.workerId,
          name: row.workerName,
          role: row.workerRole,
          returns: 0,
          handled: done,
          rate: null,
          penalty: 0,
          payBack: 0,
          total: 0,
          limit: null,
          keys: new Set(),
        };
        workers.set(row.workerId, worker);
      }
      worker.keys.add(key);
      worker.penalty = roundMoney(worker.penalty + row.penalty);
      worker.payBack = roundMoney(worker.payBack + row.payBack);
    }

    events.push({
      orderItemId: first.orderItemId,
      orderId: first.orderId,
      orderNumber: first.orderNumber,
      shortId: first.shortId,
      serviceName: first.serviceName,
      itemStatus: first.itemStatus,
      returnedAt: first.returnedAt.toISOString(),
      source,
      returnedByRole: first.returnedByRole,
      returnedByName: first.returnedByName,
      reason: first.reason,
      category: first.category,
      charges,
      at: first.returnedAt.getTime(),
    });
  }

  const workerRows: RewashWorkerRow[] = [...workers.values()]
    .map(({ keys, ...w }) => ({
      ...w,
      returns: keys.size,
      // Ishlagani qaytganidan kam bo'lishi mumkin (o'tgan oy ishlagani shu
      // oy qaytgan) — ulush 100% dan oshib, yolg'on ko'rinmasin.
      rate: w.handled != null && w.handled >= keys.size ? pct(keys.size, w.handled) : null,
      total: roundMoney(w.penalty + w.payBack),
      limit: rewashLimitFor(rule, options.windowUsed?.get(w.workerId) ?? 0),
    }))
    .sort((a, b) => b.total - a.total || b.returns - a.returns || a.name.localeCompare(b.name));

  const eventRows = events.sort((a, b) => b.at - a.at);
  const client = eventRows.filter((e) => e.source === 'client').length;
  const reasonCount = new Map<string, number>();
  for (const e of eventRows) {
    const key = e.category || 'other';
    reasonCount.set(key, (reasonCount.get(key) ?? 0) + 1);
  }
  const reasons = [...reasonCount.entries()]
    .map(([category, count]) => ({ category, count }))
    .sort((a, b) => b.count - a.count || a.category.localeCompare(b.category));
  const penalty = roundMoney(workerRows.reduce((s, w) => s + w.penalty, 0));
  const payBack = roundMoney(workerRows.reduce((s, w) => s + w.payBack, 0));

  return {
    month,
    rule,
    totals: {
      returns: eventRows.length,
      client,
      shop: eventRows.length - client,
      handled: handled.total,
      rate: handled.total >= eventRows.length ? pct(eventRows.length, handled.total) : null,
      penalty,
      payBack,
      total: roundMoney(penalty + payBack),
    },
    reasons,
    workers: workerRows,
    events: eventRows.slice(0, eventLimit).map(({ at: _at, ...e }) => e),
  };
}
