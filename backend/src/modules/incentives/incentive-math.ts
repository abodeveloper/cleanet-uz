/**
 * RAG'BAT hisobining sof qoidalari — baza yo'q, faqat sonlar.
 *
 * Kunlik jamoa qoidasi (1-bosqich):
 * 1. Jamoa jami = o'sha kuni tugagan BIRINCHI yuvishlar (m², ulush bilan).
 * 2. Shaxsiy minimum — QAT'IY m² (default 30), hamma pog'onaga BITTA.
 * 3. Minimumdan o'tgan xodim jamoa yetgan eng yuqori pog'ona narxini
 *    oladi — o'z m² i uchun. O'tmagani oddiy tarifda qoladi; ishlamagan
 *    xodim natijaga umuman kirmaydi.
 *
 * Nega o'rtachaning foizi EMAS (ilgari shunday edi): pul har kimning
 * O'Z m² iga yoziladi, ya'ni kam ishlagan baribir kam oladi — foiz
 * «adolat» bermasdi. U esa kun davomida siljir, yuvayotganlar soniga
 * bog'liq bo'lar (menejer 2 m² yuvsa ham hammaning minimumi pasayardi)
 * va xodimga ertalab maqsadini ayta olmasdi. Qat'iy raqamni yoddan
 * aytish mumkin: «30 m² yuvsangiz — rag'batga kirasiz». 0 = yuvgan
 * har kim oladi.
 */

export interface IncentiveTier {
  threshold: number;
  reward: number;
}

/** Tozalangan pog'onalar: musbat, chegarasi noyob, o'sish tartibida. */
export function normalizeTiers(tiers: IncentiveTier[]): IncentiveTier[] {
  const byThreshold = new Map<number, number>();
  for (const t of tiers ?? []) {
    const threshold = round2(Number(t.threshold));
    const reward = round2(Number(t.reward));
    if (!(threshold > 0) || !(reward > 0)) continue;
    byThreshold.set(threshold, reward);
  }
  return [...byThreshold.entries()]
    .map(([threshold, reward]) => ({ threshold, reward }))
    .sort((a, b) => a.threshold - b.threshold);
}

/**
 * Yuqoriroq pog'ona KAMROQ bermasin. «Eng yuqori yetilgan pog'ona» qoidasida
 * 200 m² → 50 000, 300 m² → 30 000 degani 300 qilgan xodim 200 qilgandan kam
 * oladi degani — ko'proq ishlash jazolanardi. Buzilgan birinchi pog'ona
 * indeksi (tartiblangan ro'yxatda) yoki `null`.
 */
export function tierOrderIssue(tiers: IncentiveTier[]): number | null {
  const list = normalizeTiers(tiers);
  for (let i = 1; i < list.length; i++) {
    if (list[i]!.reward <= list[i - 1]!.reward) return i;
  }
  return null;
}

/** Eng yuqori yetilgan pog'ona; `null` — chegaraga yetilmagan. */
export function reachedTier(
  total: number,
  tiers: IncentiveTier[],
): IncentiveTier | null {
  let hit: IncentiveTier | null = null;
  for (const t of normalizeTiers(tiers)) {
    if (total + 1e-9 >= t.threshold) hit = t;
  }
  return hit;
}

/** Keyingi (hali yetilmagan) pog'ona. */
export function nextTier(
  total: number,
  tiers: IncentiveTier[],
): IncentiveTier | null {
  return normalizeTiers(tiers).find((t) => total + 1e-9 < t.threshold) ?? null;
}

/**
 * Pog'onalar pulga qanday aylanadi — qoida SOZLAMASI (versiyada):
 *
 * | Usul | 400 → +200, 600 → +400; jamoa 500 m² |
 * |---|---|
 * | `flat` — butun kun bitta narxda (DEFAULT) | 500 × 200 = 100 000 |
 * | `bracket` — pog'ona-pog'ona | 0–400 × 200 + 400–500 × 400 = 120 000 |
 * | `excess` — faqat rejadan oshgan qismi | 400–500 × 200 = 20 000 |
 *
 * `flat` default, chunki uni xodim yoddan hisoblaydi («400 ga yetsak —
 * har m² +200»); qolgan ikkalasida narx yaxlit bo'lmaydi va kun davomida
 * o'zgaradi. `bracket` da k-pog'onaning narxi O'SHA pog'onagacha bo'lgan
 * oraliqqa, oxirgisi undan yuqoriga ham. Birinchi chegaraga yetilmasa
 * hech bir usulda pul yo'q.
 *
 * Xodim narxi — pul ÷ jami m² (O'Z pog'onasigacha kesilgan pog'onalar
 * bilan): `flat` da bu aynan pog'ona narxi.
 */
export type RewardMode = 'bracket' | 'flat' | 'excess';

export const REWARD_MODES: RewardMode[] = ['bracket', 'flat', 'excess'];

export function isRewardMode(v: unknown): v is RewardMode {
  return REWARD_MODES.includes(v as RewardMode);
}

/** Jamoaning kunlik rag'bat puli (so'm). */
export function teamPool(
  total: number,
  tiers: IncentiveTier[],
  mode: RewardMode,
): number {
  const list = normalizeTiers(tiers);
  if (!list.length || total + 1e-9 < list[0].threshold) return 0;
  if (mode === 'flat') {
    return total * (reachedTier(total, list)?.reward ?? 0);
  }
  let pool = 0;
  for (let i = 0; i < list.length; i += 1) {
    const last = i === list.length - 1;
    const [from, to, rate] =
      mode === 'bracket'
        ? [
            i === 0 ? 0 : list[i - 1].threshold,
            last ? Infinity : list[i].threshold,
            list[i].reward,
          ]
        : [
            list[i].threshold,
            last ? Infinity : list[i + 1].threshold,
            list[i].reward,
          ];
    const band = Math.max(0, Math.min(total, to) - from);
    pool += band * rate;
  }
  return pool;
}

/** O'rtacha narx — jamoa puli ÷ jami m² (2 xonagacha). */
export function effectiveRate(
  total: number,
  tiers: IncentiveTier[],
  mode: RewardMode,
): number {
  if (!(total > 0)) return 0;
  return round2(teamPool(total, tiers, mode) / total);
}

export interface Contribution {
  workerId: string;
  /** O'sha kungi birinchi yuvishlar m² i (ulush bilan). */
  measure: number;
  /** Rag'bat oladigan roldami (jami va o'rtachaga baribir kiradi). */
  eligible: boolean;
}

export interface TeamDayAward {
  workerId: string;
  measure: number;
  qualified: boolean;
  /** Xodim yetgan eng yuqori pog'ona (`null` — hech biriga). */
  tier: IncentiveTier | null;
  rate: number;
  amount: number;
}

/** Pog'ona zinasi: chegara, uning minimumi va narxi. */
export interface TierStep extends IncentiveTier {
  minimum: number;
  /** Jamoa yetgan bo'lsa — hozirgi hajmda, bo'lmasa — chegarada narx. */
  rate: number;
  reached: boolean;
}

export interface TeamDayResult {
  teamTotal: number;
  contributors: number;
  average: number;
  /** Shaxsiy minimum (m²) — rag'batga kirish sharti. */
  minimum: number;
  /** Jamoa yetgan eng yuqori pog'ona. */
  tier: IncentiveTier | null;
  /** Eng yuqori yetilgan pog'ona narxi (so'm/m²) — `flat` da pog'ona narxi. */
  rate: number;
  /** Xodimlarga yozilgan jami (so'm). */
  pool: number;
  steps: TierStep[];
  awards: TeamDayAward[];
}

/**
 * Pog'onalar zinasi: har pog'ona narxi va jamoa yetganmi. Minimum hamma
 * pog'onada BIR XIL (qat'iy m²) — maydon ekranning «Sizga kerak» qatori
 * uchun qoladi.
 */
export function tierSteps(
  total: number,
  tiers: IncentiveTier[],
  minMeasure: number,
  mode: RewardMode,
): TierStep[] {
  const list = normalizeTiers(tiers);
  const minimum = clampMeasure(minMeasure);
  return list.map((t, i) => {
    const reached = total + 1e-9 >= t.threshold;
    return {
      ...t,
      minimum,
      rate: stepRate(reached ? total : t.threshold, list, i, mode),
      reached,
    };
  });
}

/**
 * `k`-pog'onada to'xtagan xodimning narxi: hajm KEYINGI pog'ona
 * chegarasida «to'xtatiladi» — undan yuqorisiga hissasi yetmagan.
 * `flat` da bu shunchaki pog'ona narxi; `bracket`/`excess` da chegaragacha
 * bo'lgan oraliqlar o'z narxida qoladi (400–600 oralig'i `bracket` da
 * 2-pog'ona narxida — usulning o'zi shunday).
 */
function stepRate(
  total: number,
  list: IncentiveTier[],
  k: number,
  mode: RewardMode,
): number {
  if (mode === 'flat') return list[k].reward;
  const cap = list[k + 1]?.threshold;
  return effectiveRate(cap != null ? Math.min(total, cap) : total, list, mode);
}

/** Xodim yetgan eng yuqori pog'ona (jamoa ham yetgan bo'lishi shart). */
export function workerStep(
  measure: number,
  steps: TierStep[],
): TierStep | null {
  let hit: TierStep | null = null;
  for (const s of steps) {
    if (s.reached && measure > 0 && measure + 1e-9 >= s.minimum) hit = s;
  }
  return hit;
}

export function evaluateTeamDay(input: {
  contributions: Contribution[];
  tiers: IncentiveTier[];
  minMeasure: number;
  rewardMode: RewardMode;
}): TeamDayResult {
  const rows = input.contributions.filter((c) => c.measure > 0);
  const teamTotal = round2(rows.reduce((s, c) => s + c.measure, 0));
  const contributors = rows.length;
  const average = contributors ? round2(teamTotal / contributors) : 0;
  const steps = tierSteps(
    teamTotal,
    input.tiers,
    input.minMeasure,
    input.rewardMode,
  );
  const tier = reachedTier(teamTotal, input.tiers);
  const top = [...steps].reverse().find((s) => s.reached) ?? null;
  const awards = rows
    .filter((c) => c.eligible)
    .map((c) => {
      const measure = round2(c.measure);
      const step = workerStep(measure, steps);
      const rate = step ? step.rate : 0;
      return {
        workerId: c.workerId,
        measure,
        qualified: !!step,
        tier: step ? { threshold: step.threshold, reward: step.reward } : null,
        rate,
        amount: Math.round(measure * rate),
      };
    });
  return {
    teamTotal,
    contributors,
    average,
    minimum: clampMeasure(input.minMeasure),
    tier,
    rate: top ? top.rate : 0,
    pool: awards.reduce((s, a) => s + a.amount, 0),
    steps,
    awards,
  };
}

// ─── Umumiy baholash: jamoa/shaxsiy × birlik/qat'iy summa ──────────

export type IncentiveScopeKind = 'team' | 'individual';
export type IncentiveRewardKindKind = 'per_unit' | 'fixed';

/**
 * Bitta davr natijasi — qoidaning to'rt turi uchun BITTA kirish nuqtasi:
 *
 * | | birlik uchun (+X/birlik) | qat'iy summa |
 * |---|---|---|
 * | **jamoa** | jamoa pog'onasi narxi × O'Z hajmi (minimumdan o'tganlarga) | pog'ona summasi jamoaga, minimumdan o'tganlar o'rtasida HISSASIGA qarab |
 * | **shaxsiy** | O'Z hajmi pog'onalar bo'yicha (usul — flat/bracket/excess) | O'Z hajmi yetgan ENG YUQORI pog'ona summasi |
 *
 * Qat'iy summada pog'onalar QO'SHILMAYDI — faqat eng yuqorisi (Uber
 * Quest): 400 → 50 000, 600 → 120 000 bo'lsa 650 da 120 000, 170 000 emas.
 * Shaxsiy qoidada minimum yo'q — pog'ona chegarasining o'zi maqsad.
 */
export function evaluateIncentive(input: {
  scope: IncentiveScopeKind;
  rewardKind: IncentiveRewardKindKind;
  contributions: Contribution[];
  tiers: IncentiveTier[];
  minMeasure: number;
  rewardMode: RewardMode;
}): TeamDayResult {
  if (input.scope === 'team' && input.rewardKind === 'per_unit') {
    return evaluateTeamDay(input);
  }
  const rows = input.contributions.filter((c) => c.measure > 0);
  const teamTotal = round2(rows.reduce((s, c) => s + c.measure, 0));
  const contributors = rows.length;
  const average = contributors ? round2(teamTotal / contributors) : 0;
  const list = normalizeTiers(input.tiers);

  if (input.scope === 'team') {
    // Jamoa + qat'iy summa: yetilgan eng yuqori pog'ona summasi — pul,
    // minimumdan o'tganlar o'rtasida hajmiga qarab bo'linadi.
    const minimum = clampMeasure(input.minMeasure);
    const tier = reachedTier(teamTotal, list);
    const eligible = rows.filter((c) => c.eligible);
    const qualifiedRows = eligible.filter(
      (c) => tier && c.measure + 1e-9 >= minimum,
    );
    const qualifiedTotal = qualifiedRows.reduce((s, c) => s + c.measure, 0);
    const pot = tier ? tier.reward : 0;
    const shares = splitWhole(
      pot,
      qualifiedRows.map((c) => c.measure),
    );
    const awards = eligible.map((c) => {
      const measure = round2(c.measure);
      const at = qualifiedRows.indexOf(c);
      const qualified = at >= 0;
      const amount = qualified && qualifiedTotal > 0 ? shares[at] : 0;
      return {
        workerId: c.workerId,
        measure,
        qualified,
        tier: qualified ? tier : null,
        rate: measure > 0 ? round2(amount / measure) : 0,
        amount,
      };
    });
    return {
      teamTotal,
      contributors,
      average,
      minimum,
      tier,
      rate: 0,
      pool: awards.reduce((s, a) => s + a.amount, 0),
      steps: list.map((t) => ({
        ...t,
        minimum,
        rate: t.reward,
        reached: teamTotal + 1e-9 >= t.threshold,
      })),
      awards,
    };
  }

  // Shaxsiy maqsad: har xodim O'Z hajmi bilan.
  const awards = rows
    .filter((c) => c.eligible)
    .map((c) => {
      const measure = round2(c.measure);
      const tier = reachedTier(measure, list);
      const amount = !tier
        ? 0
        : input.rewardKind === 'fixed'
          ? Math.round(tier.reward)
          : Math.round(teamPool(measure, list, input.rewardMode));
      return {
        workerId: c.workerId,
        measure,
        qualified: !!tier,
        tier,
        rate: measure > 0 ? round2(amount / measure) : 0,
        amount,
      };
    });
  return {
    teamTotal,
    contributors,
    average,
    minimum: 0,
    tier: null,
    rate: 0,
    pool: awards.reduce((s, a) => s + a.amount, 0),
    steps: list.map((t) => ({ ...t, minimum: 0, rate: t.reward, reached: false })),
    awards,
  };
}

// ─── Davr ────────────────────────────────────────────────────────

export type IncentivePeriodKind = 'day' | 'week' | 'month';

const keyToDate = (key: string) => {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
};
const dateToKey = (d: Date) => d.toISOString().slice(0, 10);

/** `YYYY-MM-DD` + n kun. */
export function shiftDayKey(key: string, days: number): string {
  const d = keyToDate(key);
  d.setUTCDate(d.getUTCDate() + days);
  return dateToKey(d);
}

/**
 * Kun tushgan davr: kun — o'zi; hafta — DUSHANBA–YAKSHANBA (Yandex Eda
 * maqsadlari kabi, xodim yoddan biladi); oy — kalendar oyi.
 */
export function incentivePeriodRange(
  dayKey: string,
  period: IncentivePeriodKind,
): { from: string; to: string } {
  if (period === 'day') return { from: dayKey, to: dayKey };
  const d = keyToDate(dayKey);
  if (period === 'week') {
    const iso = (d.getUTCDay() + 6) % 7; // dushanba = 0
    const from = shiftDayKey(dayKey, -iso);
    return { from, to: shiftDayKey(from, 6) };
  }
  const from = `${dayKey.slice(0, 8)}01`;
  const next = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1));
  return { from, to: shiftDayKey(dateToKey(next), -1) };
}

/** Davrdan keyingi davrning boshi. */
export function nextPeriodStart(from: string, period: IncentivePeriodKind): string {
  return shiftDayKey(incentivePeriodRange(from, period).to, 1);
}

/**
 * Qoida (yoki uning yangi sharti) qaysi kundan boshlanadi — davr BIR BUTUN:
 * haftalik qoida dushanbadan, oylik — 1-sanadan. Tanlangan kun davr boshi
 * bo'lmasa, KEYINGI davr boshiga suriladi: aks holda xodimlar shartni
 * bilmagan kunlar ham hisobga kirardi.
 */
export function snapPeriodStart(dayKey: string, period: IncentivePeriodKind): string {
  const { from } = incentivePeriodRange(dayKey, period);
  return from === dayKey ? dayKey : nextPeriodStart(from, period);
}

/**
 * Arxivlangan qoida qaysi kungacha ISHLAYDI — davr bo'linmaydi (Stripe
 * `cancel_at_period_end` modeli): kunlik — arxivlangan kunning o'zi,
 * haftalik/oylik — o'sha davr oxiri. Ilgari davr arxiv kunida kesilar va
 * yarim oy to'liq oylik reja bilan solishtirilardi — xodim yarim oylik
 * ishi uchun hech narsa olmasdi.
 */
export function archiveEndDay(archiveDay: string, period: IncentivePeriodKind): string {
  return incentivePeriodRange(archiveDay, period).to;
}

/** Minimum m²: manfiy emas, 2 xonagacha; noto'g'ri qiymat — 0. */
export function clampMeasure(value: number | string): number {
  const n = round2(Number(value));
  return Number.isFinite(n) && n > 0 ? Math.min(n, 10000) : 0;
}

// ─── Versiyalar ──────────────────────────────────────────────────

export interface VersionLike {
  id: string;
  effectiveFrom: string;
  active: boolean;
  tiers: IncentiveTier[];
  minMeasure: number | string;
  rewardMode?: RewardMode;
  cancelledAt?: Date | string | null;
  createdAt?: Date | string;
}

const dayOf = (v: { effectiveFrom: string }) =>
  String(v.effectiveFrom).slice(0, 10);
const stamp = (v: { createdAt?: Date | string }) =>
  v.createdAt ? new Date(v.createdAt).getTime() : 0;

/** O'sha kuni amaldagi versiya (bekor qilinganlarsiz). */
export function versionForDay<T extends VersionLike>(
  versions: T[],
  dayKey: string,
): T | null {
  let hit: T | null = null;
  for (const v of versions) {
    if (v.cancelledAt) continue;
    const from = dayOf(v);
    if (from > dayKey) continue;
    if (
      !hit ||
      from > dayOf(hit) ||
      (from === dayOf(hit) && stamp(v) > stamp(hit))
    ) {
      hit = v;
    }
  }
  return hit;
}

/**
 * Yangi versiya xodimga SALBIY ta'sir qiladimi — «bugundan» faqat
 * pasaytirish bo'lmasa. Ehtiyot bilan: pog'ona olib tashlansa, chegara
 * oshsa, qo'shimcha kamaysa, minimum m² i oshsa yoki to'xtatilsa.
 */
export function isVersionReduction(
  prev: Pick<
    VersionLike,
    'active' | 'tiers' | 'minMeasure' | 'rewardMode'
  > | null,
  next: Pick<VersionLike, 'active' | 'tiers' | 'minMeasure' | 'rewardMode'>,
): boolean {
  if (!prev || !prev.active) return false;
  if (!next.active) return true;
  // Hisoblash usuli almashsa kimdir kamroq olishi mumkin — ehtiyot bilan.
  if ((prev.rewardMode ?? 'flat') !== (next.rewardMode ?? 'flat')) {
    return true;
  }
  if (clampMeasure(next.minMeasure) > clampMeasure(prev.minMeasure)) {
    return true;
  }
  const a = normalizeTiers(prev.tiers);
  const b = normalizeTiers(next.tiers);
  // Har eski pog'ona hajmida yangi qoida kamida shuncha berishi kerak.
  return a.some((t) => {
    const now = reachedTier(t.threshold, b);
    return !now || now.reward + 1e-9 < t.reward;
  });
}

/**
 * Butun so'mni hajmga qarab bo'lish — yig'indi AYNAN `pot` ga teng. Har ulush
 * alohida yaxlitlansa 100 000 dan 100 001 yoki 99 999 chiqardi; ortgan so'mlar
 * eng katta qoldiqli ulushlarga bittadan beriladi.
 */
export function splitWhole(pot: number, weights: number[]): number[] {
  const whole = Math.round(pot);
  const total = weights.reduce((s, w) => s + w, 0);
  if (!(total > 0) || whole <= 0) return weights.map(() => 0);
  const exact = weights.map((w) => (whole * w) / total);
  const out = exact.map((x) => Math.floor(x + 1e-9));
  let left = whole - out.reduce((s, x) => s + x, 0);
  const order = exact
    .map((x, i) => ({ i, rest: x - out[i] }))
    .sort((a, b) => b.rest - a.rest || a.i - b.i);
  for (const { i } of order) {
    if (left <= 0) break;
    out[i] += 1;
    left -= 1;
  }
  return out;
}

export function round2(n: number): number {
  return Math.round((Number(n) || 0) * 100) / 100;
}
