import type {
  IncentiveProgress,
  IncentiveRewardMode,
  IncentiveRule,
  IncentiveStep,
  IncentiveTier,
  IncentiveVersion,
} from './types';

/**
 * Rag'bat ekranlarining sof mantiqi — UI import qilmaydi (web va mobil
 * ulashadi).
 */

const round2 = (n: number) => Math.round(n * 100) / 100;

/**
 * Pog'onaga qarab o'lchanadigan hajm: jamoa rejasida — jamoa jami,
 * shaxsiy maqsadda — xodimning O'Z natijasi.
 */
export function measuredOf(p: IncentiveProgress): number {
  return p.scope === 'individual' ? p.self : p.teamTotal;
}

/** Progress chizig'i: joriy hajm keyingi (yoki oxirgi) pog'onaga nisbatan. */
export function progressRatio(p: IncentiveProgress): number {
  const target = p.next?.threshold ?? p.reached?.threshold ?? 0;
  if (!(target > 0)) return 0;
  return Math.max(0, Math.min(1, measuredOf(p) / target));
}

/**
 * Chiziq ICHIDAGI pog'ona belgilari — shkala keyingi pog'ona bo'lgani uchun
 * undan pastdagi (odatda yetilgan) chegaralar chiziqda nuqta bo'lib turadi:
 * 450 / 600 da «400» belgisi ko'rinmasa, birinchi reja bajarilgani faqat
 * rangdan bilinardi.
 */
export function progressMarkers(
  p: IncentiveProgress,
): { threshold: number; position: number; hit: boolean }[] {
  const target = p.next?.threshold ?? p.reached?.threshold ?? 0;
  if (!(target > 0)) return [];
  return p.tiers
    .filter((t) => t.threshold > 0 && t.threshold < target)
    .map((t) => ({
      threshold: t.threshold,
      position: t.threshold / target,
      hit: measuredOf(p) + 1e-9 >= t.threshold,
    }));
}

/**
 * Xodimning o'z holati: BIRINCHI pog'ona minimumiga yetdimi va yana
 * qancha kerak (rag'batga kirish sharti).
 */
export function selfStatus(p: IncentiveProgress): {
  meets: boolean;
  missing: number;
} {
  const min = p.steps[0]?.minimum ?? p.minimum;
  const missing = Math.max(0, round2(min - p.self));
  return { meets: p.self > 0 && missing <= 0, missing };
}

/** Xodim yetgan eng yuqori pog'ona: jamoa yetgan VA o'zi minimumiga yetgan. */
export function selfStep(p: IncentiveProgress): IncentiveStep | null {
  let hit: IncentiveStep | null = null;
  for (const st of p.steps) {
    if (st.reached && p.self > 0 && p.self + 1e-9 >= st.minimum) hit = st;
  }
  return hit;
}

export type LadderState = 'earned' | 'selfShort' | 'teamShort';

/**
 * Pog'ona zinasi xodim nazarida: har pog'ona uchun «olasiz» / «sizga yana
 * N m²» / «jamoaga yana N m²». 70 m² yuvgan xodim 600 ga yetgan kunda
 * ham 400 narxini oladi — buni kartada ko'rishi kerak.
 */
export function selfLadder(p: IncentiveProgress): {
  step: IncentiveStep;
  state: LadderState;
  selfMissing: number;
  teamMissing: number;
  amount: number;
}[] {
  const mine = selfStep(p);
  return p.steps.map((step) => {
    const selfMissing = Math.max(0, round2(step.minimum - p.self));
    const teamMissing = Math.max(0, round2(step.threshold - p.teamTotal));
    const state: LadderState = !step.reached
      ? 'teamShort'
      : mine && step.threshold <= mine.threshold
        ? 'earned'
        : 'selfShort';
    return {
      step,
      state,
      selfMissing,
      teamMissing,
      amount: Math.round(p.self * step.rate),
    };
  });
}

export type IncentiveRuleState = 'active' | 'paused' | 'ending' | 'archived' | 'notStarted';

/**
 * `ending` — arxivlangan, lekin joriy DAVRI hali tugamagan: qoida
 * `archiveEndsOn` gacha odatdagidek ishlaydi va to'lanadi (davr
 * bo'linmaydi), shu vaqtgacha arxivlashni bekor qilish mumkin.
 */
export function ruleState(
  rule: IncentiveRule,
  today: string = localDayKey(new Date()),
): IncentiveRuleState {
  if (rule.archivedAt) {
    return rule.archiveEndsOn && rule.archiveEndsOn >= today ? 'ending' : 'archived';
  }
  if (!rule.current) return 'notStarted';
  return rule.current.active ? 'active' : 'paused';
}

/** Kartada ko'rsatiladigan shartlar: joriy yoki (boshlanmagan bo'lsa) birinchi. */
export function displayVersion(rule: IncentiveRule): IncentiveVersion | null {
  return rule.current ?? rule.upcoming[0] ?? null;
}

/** Kelgusi versiya nima qiladi — to'xtatadi, yoqadi yoki shartni o'zgartiradi. */
export function upcomingKind(
  prev: IncentiveVersion | null,
  next: IncentiveVersion,
): 'paused' | 'resumed' | 'changed' {
  if (prev && prev.active && !next.active) return 'paused';
  if (prev && !prev.active && next.active) return 'resumed';
  return 'changed';
}


/**
 * Xodimning o'z PULI — «men qancha olaman?». Kartada hajmning o'zi
 * yetmaydi: motivatsiya aynan shu raqamda.
 *
 * - `now` — xodim yetgan pog'ona bo'yicha bugun qancha;
 * - `goal` — keyingi maqsad: hali olinmagan birinchi pog'ona;
 * - `belowMinimum` — jamoa rejaga yetgan-u, xodim birinchi minimumga emas.
 * Hammasi TAXMIN: hajm va xodimlar soni kun davomida o'zgaradi.
 */
export function selfOutlook(p: IncentiveProgress): {
  now: { amount: number; rate: number; threshold: number } | null;
  goal: { amount: number; rate: number; threshold: number } | null;
  belowMinimum: boolean;
} {
  const mine = selfStep(p);
  const goal = p.steps.find((st) => st.threshold > (mine?.threshold ?? 0));
  return {
    now: mine
      ? { amount: Math.round(p.self * mine.rate), rate: mine.rate, threshold: mine.threshold }
      : null,
    goal: goal
      ? { amount: Math.round(p.self * goal.rate), rate: goal.rate, threshold: goal.threshold }
      : null,
    belowMinimum: !!p.reached && !mine,
  };
}

/**
 * Jamoaning kunlik puli — backend `teamPool` ko'zgusi (forma misoli va
 * kartadagi tushuntirish uchun; haqiqiy hisob serverda).
 */
export function teamPool(
  total: number,
  tiers: IncentiveTier[],
  mode: IncentiveRewardMode,
): number {
  const list = [...tiers]
    .filter((t) => t.threshold > 0 && t.reward > 0)
    .sort((a, b) => a.threshold - b.threshold);
  if (!list.length || total + 1e-9 < list[0]!.threshold) return 0;
  if (mode === 'flat') {
    const hit = [...list].reverse().find((t) => total + 1e-9 >= t.threshold);
    return total * (hit?.reward ?? 0);
  }
  let pool = 0;
  list.forEach((tier, i) => {
    const last = i === list.length - 1;
    const from =
      mode === 'bracket' ? (i === 0 ? 0 : list[i - 1]!.threshold) : tier.threshold;
    const to =
      mode === 'bracket'
        ? last
          ? Infinity
          : tier.threshold
        : last
          ? Infinity
          : list[i + 1]!.threshold;
    pool += Math.max(0, Math.min(total, to) - from) * tier.reward;
  });
  return pool;
}

/** Misol hajmi: birinchi chegaradan keyingi oraliqning o'rtasi (yoki +100). */
export function exampleTotal(tiers: IncentiveTier[]): number {
  const list = [...tiers].sort((a, b) => a.threshold - b.threshold);
  if (!list.length) return 0;
  const second = list[1];
  return second
    ? Math.round((list[0]!.threshold + second.threshold) / 2)
    : list[0]!.threshold + 100;
}

function localDayKey(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

/**
 * Kamaytirishni «Bugundan» qilish mumkinmi — server qoidasining ko'zgusi
 * (`incentives.service` → `correction`): bugundan amal qiladigan versiya
 * BUGUN yozilgan bo'lsa, bu xatoni tuzatish. Aks holda tanlagichda
 * «Bugundan» o'chiq turadi — ilgari u ochiq edi va server rad etardi.
 */
export function canCorrectToday(
  rule: Pick<IncentiveRule, 'current'> | null | undefined,
  now: Date = new Date(),
): boolean {
  const v = rule?.current;
  if (!v) return false;
  const today = localDayKey(now);
  return (
    String(v.effectiveFrom).slice(0, 10) === today &&
    localDayKey(new Date(v.createdAt)) === today
  );
}

/**
 * Qoidaning «o'rni» — backend `incentiveSlotKey` ko'zgusi. Bir o'rinda
 * bitta faol qoida: formada band o'rin oldindan ko'rsatiladi.
 */
export function incentiveSlotKey(rule: {
  metric: string;
  scope: string;
  period: string;
}): string {
  return `${rule.metric}:${rule.scope}:${rule.period}`;
}

/** O'lchovning birligi (backend katalogi bilan bir xil). */
export function unitOfMetric(metric: string): 'sqm' | 'orders' {
  return metric === 'driver_orders' ? 'orders' : 'sqm';
}

const keyDate = (key: string) => {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(Date.UTC(y!, m! - 1, d!));
};
const shift = (key: string, days: number) => {
  const d = keyDate(key);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};

/** Kun tushgan davr — backend `incentivePeriodRange` ko'zgusi. */
export function incentivePeriodRange(
  dayKey: string,
  period: 'day' | 'week' | 'month',
): { from: string; to: string } {
  if (period === 'day') return { from: dayKey, to: dayKey };
  const d = keyDate(dayKey);
  if (period === 'week') {
    const from = shift(dayKey, -((d.getUTCDay() + 6) % 7));
    return { from, to: shift(from, 6) };
  }
  const next = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1));
  return { from: `${dayKey.slice(0, 8)}01`, to: shift(next.toISOString().slice(0, 10), -1) };
}

/**
 * Qoida qaysi kundan boshlanadi — davr bir butun (backend
 * `snapPeriodStart`): haftalik — dushanbadan, oylik — 1-sanadan.
 */
export function snapPeriodStart(dayKey: string, period: 'day' | 'week' | 'month'): string {
  const { from, to } = incentivePeriodRange(dayKey, period);
  return from === dayKey ? dayKey : shift(to, 1);
}

/** «Rag'batlar» sahifasining bo'limlari — to'xtatilgani ham «Faol» da. */
export type IncentiveRuleSection = 'active' | 'notStarted' | 'archived';
export const INCENTIVE_RULE_SECTIONS: readonly IncentiveRuleSection[] = [
  'active',
  'notStarted',
  'archived',
];

export function ruleSection(rule: IncentiveRule): IncentiveRuleSection {
  const state = ruleState(rule);
  if (state === 'archived') return 'archived';
  if (state === 'notStarted') return 'notStarted';
  return 'active';
}

/**
 * Joriy davr shu holatda yopilsa xodimlarga yoziladigan JAMI — ro'yxat
 * qatoridagi «≈ +X so'm». Jamoada — jamoa puli, shaxsiy maqsadda —
 * xodimlar taxminlari yig'indisi (faqat rag'bat oladigan rollar).
 */
export function periodEstimate(p: IncentiveProgress): number {
  if (p.scope !== 'individual') return p.pool;
  return (p.workers ?? []).reduce((sum, w) => sum + (w.eligible ? w.estimate : 0), 0);
}

/** Shaxsiy maqsad: nechta xodim yetdi / nechtasi ishladi. */
export function goalReachedCount(p: IncentiveProgress): { reached: number; count: number } {
  const workers = (p.workers ?? []).filter((w) => w.eligible);
  return { reached: workers.filter((w) => w.meets).length, count: workers.length };
}

/**
 * Yuqoriroq pog'ona KAMROQ bermasin — backend `tierOrderIssue` ko'zgusi
 * (server ham rad etadi). Tartiblangan ro'yxatda buzilgan birinchi
 * pog'ona indeksi yoki `null`.
 */
export function tierOrderIssue(tiers: IncentiveTier[]): number | null {
  const list = [...tiers]
    .filter((t) => t.threshold > 0 && t.reward > 0)
    .sort((a, b) => a.threshold - b.threshold);
  for (let i = 1; i < list.length; i++) {
    if (list[i]!.reward <= list[i - 1]!.reward) return i;
  }
  return null;
}

/**
 * Haftalik/oylik qoida uchun tanlanadigan boshlanish kunlari — davr
 * BO'LINMAYDI, o'zgarish faqat davr boshidan (backend `snapPeriodStart`
 * sanani keyingi davr boshiga suradi). `current` — bugun davr boshi
 * bo'lsa (dushanba / 1-sana) bugun, aks holda `null`; `upcoming` —
 * keyingi `count` ta davr boshi.
 */
export function periodStartOptions(
  period: 'week' | 'month',
  today: string,
  count = 4,
): { current: string | null; upcoming: string[] } {
  const current = snapPeriodStart(today, period) === today ? today : null;
  const upcoming: string[] = [];
  let cursor = snapPeriodStart(shift(today, 1), period);
  while (upcoming.length < count) {
    upcoming.push(cursor);
    cursor = snapPeriodStart(shift(cursor, 1), period);
  }
  return { current, upcoming };
}

/**
 * Mukofot turi nomi — KIMNIKI bilan birga. Jamoa rejasidagi qat'iy summa
 * bitta UMUMIY pul va u minimumdan o'tganlar o'rtasida hissasiga qarab
 * bo'linadi; «Qat'iy summa · jamoaga +500 000» deb yozilganda odam «har
 * biriga 500 000 mi yoki bo'linadimi?» deb so'ragan.
 */
export function rewardKindKey(scope: string, rewardKind: string): string {
  return `incentives.rewardKindBy.${scope === 'individual' ? 'individual' : 'team'}.${rewardKind}`;
}

/** Pog'ona belgisi: «400 m² → +200 so'm/m²», «40 m² → +20 000», «800 m² → umumiy 500 000». */
export function tierLabelKey(scope: string | undefined, rewardKind: string | undefined): string {
  if (rewardKind !== 'fixed') return 'incentives.summary.tier';
  return scope === 'team' ? 'incentives.summary.tierPool' : 'incentives.summary.tierFixed';
}

/** Pog'ona zinasining bir qatori. */
export interface TierLadderRow extends IncentiveTier {
  /** O'lchangan hajm shu chegaraga yetganmi. */
  reached: boolean;
  /** Oldingi pog'ona chegarasi (birinchisida 0) — yo'lak bo'lagining boshi. */
  from: number;
}

/** Pog'onalar zinasi — chegara bo'yicha o'sib boradi. `measured < 0` — hech biri yetilmagan. */
export function tierLadder(tiers: IncentiveTier[], measured = -1): TierLadderRow[] {
  const list = tiers
    .filter((tier) => tier.threshold > 0)
    .sort((a, b) => a.threshold - b.threshold);
  return list.map((tier, i) => ({
    ...tier,
    reached: measured >= 0 && measured + 1e-9 >= tier.threshold,
    from: i > 0 ? list[i - 1]!.threshold : 0,
  }));
}

/**
 * Davr natijasi hisoblanadigan kun — davr oxirining ERTASI (backend
 * scheduler tugagan davrni ertasi 00:05 da hisoblaydi va pulni davrning
 * oxirgi kuniga yozadi).
 */
export function incentiveSettleDay(periodTo: string): string {
  return shift(periodTo, 1);
}

/**
 * Tor yo'lak uchun qisqa summa: 1 000 000 → «1» + `million`, 150 000 →
 * «150» + `thousand`. Beshta pog'onada telefonda har bo'lakka ~60 px
 * qoladi va «1 000 000 so'm» sinib uch qatorga tushardi.
 */
export function compactAmount(n: number): { value: string; unit: 'million' | 'thousand' | null } {
  const trim = (x: number) => String(Math.round(x * 10) / 10).replace('.', ',');
  if (n >= 1_000_000) return { value: trim(n / 1_000_000), unit: 'million' };
  if (n >= 10_000) return { value: trim(n / 1000), unit: 'thousand' };
  return { value: String(n), unit: null };
}

/**
 * Jamoa «har birlik uchun» rejasida keyingi pog'onada xodimga ≈ qancha
 * tushadi: o'z hajmi × keyingi narx (usul — `flat`). Xodim «kamida»
 * shartiga yetmagan yoki hali ishlamagan bo'lsa `null` — u yerda boshqa
 * gap aytiladi.
 */
export function nextTierSelfAmount(p: IncentiveProgress): number | null {
  if (p.scope === 'individual' || p.rewardKind === 'fixed' || !p.next) return null;
  if (!(p.self > 0) || p.self + 1e-9 < p.minMeasure) return null;
  return Math.round(p.self * p.next.reward);
}

/**
 * Davr NOMI — ikki sana emas: hafta «21–27 sentabr 2026» (oy/yil
 * chegarasida «31 avgust – 6 sentabr 2026»), oy «Sentabr 2026». Kun uchun
 * chaqiruvchi o'z sanasini beradi. Web va mobil bir xil yozsin — oy nomi
 * platformaning `formatMonth` idan keladi.
 */
export function incentivePeriodLabel(
  start: string,
  period: 'week' | 'month',
  formatMonth: (year: number, monthIndex: number) => string,
  withYear = true,
): string {
  const y = (k: string) => Number(k.slice(0, 4));
  const mi = (k: string) => Number(k.slice(5, 7)) - 1;
  if (period === 'month') return formatMonth(y(start), mi(start));
  const end = incentivePeriodRange(start, 'week').to;
  const month = (k: string) => formatMonth(y(k), mi(k)).split(' ')[0]!.toLocaleLowerCase();
  const d = (k: string) => Number(k.slice(8, 10));
  const year = (k: string) => (withYear ? ` ${y(k)}` : '');
  if (mi(start) === mi(end)) return `${d(start)}–${d(end)} ${month(end)}${year(end)}`;
  if (y(start) === y(end)) return `${d(start)} ${month(start)} – ${d(end)} ${month(end)}${year(end)}`;
  return `${d(start)} ${month(start)}${year(start)} – ${d(end)} ${month(end)}${year(end)}`;
}

/**
 * Eng yaqin maqsadning ixcham xulosasi — bosh sahifadagi «Bugun» kartasi va
 * ish navbatidagi lenta BIR XIL o'qisin (web va mobil). Jamoa rejasida
 * jamoa hajmi, shaxsiy rejada o'zi; keyingi pog'ona yo'q — `next = null`
 * (eng yuqorisi bajarildi).
 */
export function goalSummary(p: IncentiveProgress): {
  team: boolean;
  done: number;
  next: number | null;
  left: number;
  /** 0..1 — keyingi pog'onagacha. */
  ratio: number;
} {
  const team = p.scope !== 'individual';
  const done = team ? p.teamTotal : p.self;
  const next = p.next ? p.next.threshold : null;
  return {
    team,
    done,
    next,
    left: next != null ? Math.max(0, next - done) : 0,
    ratio: next ? Math.min(1, done / next) : 1,
  };
}
