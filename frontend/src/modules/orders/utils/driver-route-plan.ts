/**
 * Haydovchi reysining TAXMINI — har manzil yonida «~19:35 · 4,2 km» va
 * kelishilgan oraliqqa ulgurish holati, ro'yxat tepasida reys xulosasi.
 * Hisob serverda (`OrderStopRouteService.estimate` — «Optimal tartib» bilan
 * bir xil `simulateRoute`), bu yerda faqat matn. Web va mobil ulashadi —
 * UI import qilinmaydi.
 */
import { joinLabels } from '@/modules/text/join-text';
import { formatRemaining } from '@/modules/notifications/lib/notification-format';
import type { DriverTask } from '../types/order.types';
import { businessClock, describeTimeWindow, orderTimeWindow } from './time-window';

export type RouteStopState = 'ok' | 'tight' | 'late';

export interface RouteStopEstimate {
  orderId: string;
  etaAt: string | null;
  km: number | null;
  approx: boolean;
  state: RouteStopState | null;
  lateMinutes: number | null;
  /** Mijoz tomonida qo'shiladi — birinchi manzil km'i qayerdan (sex/joy). */
  from?: RouteEstimate['from'];
}

export interface RouteEstimate {
  /** Hisob qayerdan boshlandi: mashina, telefon yoki sex. */
  /** `active` — hozir borayotgan mijozdan (u tugagach). */
  from: 'vehicle' | 'phone' | 'workshop' | 'active' | null;
  stops: RouteStopEstimate[];
  summary: {
    count: number;
    totalKm: number;
    /** Har manzilda turish (daqiqa). */
    stopMinutes: number;
    /** Korxonaning oxirgi 30 kundagi tashriflaridan (aks holda taxminiy 10). */
    stopMinutesFromData: boolean;
    /** «Bugungi reys» — har turning o'z turishi. */
    stopMinutesByLeg?: { pickup: number; delivery: number };
    finishAt: string | null;
    lateCount: number;
    approx: boolean;
    /** Shu tartib ↔ «Optimal tartib» tavsiyasi (`null` — solishtirib bo'lmaydi). */
    recommended?: {
      better: boolean;
      kmSaved: number;
      minutesSaved: number;
      lateFewer: number;
      /** Kelishilgan vaqtdan jami kechikish qancha kamayadi (daqiqa). */
      lateMinutesSaved?: number;
    } | null;
    /** «Bugungi reys»: boshqa reys tartibi kechikishni kamaytiradi. */
    betterMode?: {
      mode: 'delivery_first' | 'mixed' | 'pickup_first';
      lateFewer: number;
      lateMinutesSaved: number;
    } | null;
    /** Korxonaning ish vaqti tugagan (taxmin baribir hozirdan). */
    afterHours?: boolean;
    /** Hozir borayotgan mijoz — reys u tugagach boshlanadi (`null` daqiqa — nuqtasi yo'q). */
    activeStop?: { orderNumber: number; leg: 'pickup' | 'delivery'; minutes: number | null } | null;
    /** Safar holati: `plan` — hali boshlanmagan (`driver-trip.ts`). */
    mode?: 'plan' | 'live' | 'paused' | 'returning';
    /** Ochiq to'xtash — vaqtlar qolgan daqiqaga surilgan. */
    pause?: { reason: string; minutesLeft: number } | null;
    /** «Sexga qaytyapman» — sexga yetib borish. */
    workshopEta?: string | null;
    /** Oxirgi mijozdan keyin sexga qaytish. */
    returnAt?: string | null;
  };
}

type T = (key: string, params?: Record<string, string | number>) => string;

/** «4,2 km» — vergul bilan, butun bo'lsa kasrsiz. */
export function kmText(km: number): string {
  const r = Math.round(km * 10) / 10;
  return `${String(r).replace('.', ',')} km`;
}

/**
 * Bitta manzil qatori: «~19:35 yetib borasiz · sexdan 12,6 km» /
 * «· oldingi mijozdan 3,8 km». Km nimadan o'lchangani SO'Z bilan — yolg'iz
 * «12,6 km» noaniq edi. Yo'l xizmati javob bermasa (to'g'ri chiziq) — «≈».
 */
export function routeStopLine(
  t: T,
  e: RouteStopEstimate | undefined,
  ctx: { first: boolean; from: RouteEstimate['from'] } = { first: false, from: null },
): string | null {
  const eta = routeStopEta(t, e);
  if (!eta) return null;
  return [eta, routeStopKm(t, e, ctx)].filter(Boolean).join(', ');
}

/** «~19:35 yetib borasiz» — ixcham kartada kelishilgan vaqt ostida. */
export function routeStopEta(t: T, e: RouteStopEstimate | undefined): string | null {
  return e?.etaAt ? t('tasks.driver.routeEta', { time: businessClock(new Date(e.etaAt)) }) : null;
}

/** «oldingi mijozdan 4,2 km» / «sexdan 11,6 km» — manzil ostida (yo'l haqida). */
export function routeStopKm(
  t: T,
  e: RouteStopEstimate | undefined,
  ctx: { first: boolean; from: RouteEstimate['from'] } = { first: false, from: null },
): string | null {
  if (!e?.etaAt || e.km == null) return null;
  const km = `${e.approx ? '≈' : ''}${kmText(e.km)}`;
  return ctx.first && ctx.from
    ? t(`tasks.driver.routeKmFrom.${ctx.from}`, { km })
    : t('tasks.driver.routeKmFrom.prev', { km });
}

/** Ulgurish yorlig'i: «Ulguradi» / «Vaqt qisqa» / «1 soat 15 daqiqa kech». */
export function routeStateLabel(
  t: T,
  e: RouteStopEstimate | undefined,
  duration: (minutes: number) => string,
): string | null {
  if (!e?.state) return null;
  if (e.state === 'late') {
    return t('tasks.driver.routeState.late', { duration: duration(e.lateMinutes ?? 0) });
  }
  return t(`tasks.driver.routeState.${e.state}`);
}

/**
 * Reys sarlavhasi — haydovchi savoliga oddiy gap bilan: «Bugungi reys: 7 ta
 * mijoz» / «Hammasini taxminan 00:37 da tugatasiz · jami ≈57 km yo'l».
 * «7 manzil · 57 km · oxirgisiga ~00:37» qisqartmasi tushunarsiz edi.
 */
export function routeHeadline(
  t: T,
  count: number,
  plan: RouteEstimate | undefined,
): { title: string; finish: string | null } {
  const mode = plan?.summary.mode;
  // Safar holati sarlavhada: hali boshlanmagan — REJA; sexga qaytayotgan —
  // qolganlari KEYINGI safar (foydalanuvchi bilan kelishilgan).
  const title = t(
    mode === 'plan'
      ? 'tasks.driver.routeTitlePlan'
      : mode === 'returning'
        ? 'tasks.driver.routeTitleNext'
        : 'tasks.driver.routeTitle',
    { count },
  );
  if (!plan) return { title, finish: null };
  const clock = (iso: string) => businessClock(new Date(iso));
  const parts: string[] = [];
  if (mode === 'returning' && plan.summary.workshopEta) {
    parts.push(t('tasks.driver.routeWorkshopEta', { time: clock(plan.summary.workshopEta) }));
  }
  if (plan.summary.finishAt) {
    parts.push(
      t(mode === 'plan' ? 'tasks.driver.routeFinishPlan' : 'tasks.driver.routeFinish', {
        time: clock(plan.summary.finishAt),
      }),
    );
  }
  if (plan.summary.returnAt) {
    parts.push(t('tasks.driver.routeReturnAt', { time: clock(plan.summary.returnAt) }));
  }
  if (plan.summary.totalKm > 0) {
    parts.push(
      t('tasks.driver.routeTotalKm', {
        km: `${plan.summary.approx ? '≈' : ''}${kmText(plan.summary.totalKm)}`,
      }),
    );
  }
  return { title, finish: parts.length ? joinLabels(parts) : null };
}

/**
 * Hisob QOIDALARI — har biri alohida gap: qayerdan boshlandi, har mijozda
 * qancha turiladi, tartibni kim qo'ygan. Ilgari bitta qatorga tiqilgan
 * «Sexdan hisoblandi · har manzilda ~10 daqiqa · km — oldingi manzildan»
 * edi va tushunarsiz deb rad etilgan.
 */
export type RouteFact = {
  kind: 'from' | 'stop' | 'order' | 'afterHours' | 'plan' | 'pause' | 'mode';
  text: string;
  /** Navbat qatori: `best` — eng qulay, `worse` — tavsiya yaxshiroq. */
  tone?: 'best' | 'worse';
  /** `mode` qatori — qaysi tartibga o'tish taklif qilinadi. */
  mode?: 'delivery_first' | 'mixed' | 'pickup_first';
};

export function routeFacts(
  t: T,
  plan: RouteEstimate | undefined,
  order: 'custom' | 'default',
): RouteFact[] {
  const facts: RouteFact[] = [];
  // Safar holati birinchi: haydovchi vaqtlar nega shunday ekanini ko'rsin.
  if (plan?.summary.pause) {
    facts.push({
      kind: 'pause',
      text: t('tasks.driver.routePauseFact', {
        reason: t(`tasks.driver.trip.reason.${plan.summary.pause.reason}`),
        time: formatRemaining(Math.max(1, plan.summary.pause.minutesLeft), t),
      }),
    });
  }
  const active = plan?.summary.activeStop;
  if (plan?.summary.mode === 'returning') {
    // Ataylab sexdan — «joyingiz noma'lum» emas.
    facts.push({ kind: 'from', text: t('tasks.driver.routeFromFact.afterReturn') });
  } else if (active && active.minutes != null) {
    // Reys hozirgi mijozdan KEYIN boshlanadi — haydovchi buni ko'rsin,
    // aks holda vaqtlar nega «kechroq» ekani tushunarsiz bo'lardi.
    facts.push({
      kind: 'from',
      text: t('tasks.driver.routeFromFact.active', {
        number: active.orderNumber,
        time: formatRemaining(Math.max(1, active.minutes), t),
      }),
    });
  } else if (active) {
    facts.push({
      kind: 'from',
      text: t('tasks.driver.routeFromFact.activeNoPin', { number: active.orderNumber }),
    });
  } else if (plan?.from) {
    facts.push({ kind: 'from', text: t(`tasks.driver.routeFromFact.${plan.from}`) });
  }
  const byLeg = plan?.summary.stopMinutesByLeg;
  if (byLeg && byLeg.pickup !== byLeg.delivery) {
    // «Bugungi reys»: turlar har xil turadi — ikkalasi aytiladi.
    facts.push({
      kind: 'stop',
      text: t('tasks.driver.routeStopFactByLeg', {
        delivery: byLeg.delivery,
        pickup: byLeg.pickup,
      }),
    });
  } else if (plan) {
    facts.push({
      kind: 'stop',
      text: t(
        plan.summary.stopMinutesFromData
          ? 'tasks.driver.routeStopFactData'
          : 'tasks.driver.routeStopFact',
        { min: plan.summary.stopMinutes },
      ),
    });
  }
  facts.push(routeOrderFact(t, plan, order));
  // Tanlangan reys tartibi kechikishni yashirmasin: boshqasi kamroq
  // kechiktirsa — aytiladi va o'tish taklif qilinadi (`betterMode`).
  const better = plan?.summary.betterMode;
  if (better) {
    facts.push({
      kind: 'mode',
      tone: 'worse',
      mode: better.mode,
      text: t(
        better.lateFewer > 0 ? 'tasks.driver.routeBetterModeFewer' : 'tasks.driver.routeBetterModeLess',
        {
          mode: t(`tasks.driver.routeMode.${better.mode}`),
          count: better.lateFewer,
          time: formatRemaining(Math.max(1, better.lateMinutesSaved), t),
        },
      ),
    });
  }
  // Kechqurun «~01:11 yetib borasiz» haqiqat bo'lsa ham, haydovchi bugun
  // boshqa bormaydi — ulgurmaganlar ertaga reys boshida kechikkan bo'lib turadi.
  if (plan?.summary.afterHours) {
    facts.push({ kind: 'afterHours', text: t('tasks.driver.routeAfterHours') });
  }
  return facts;
}

type RouteRecommendation = NonNullable<RouteEstimate['summary']['recommended']>;

/**
 * Tavsiya nima yutadi — so'z bilan, muhimi birinchi: kechikish, km, vaqt.
 * `min` — shundan kichik farq aytilmaydi (navbat qatorida arzimas farq
 * shovqin; natijada esa har qanday haqiqiy farq aytiladi).
 */
function routeGainParts(
  t: T,
  rec: RouteRecommendation,
  min: { km: number; minutes: number },
): string[] {
  const parts: string[] = [];
  if (rec.lateFewer > 0) {
    parts.push(t('tasks.driver.routeGainLate', { count: rec.lateFewer }));
  } else if ((rec.lateMinutesSaved ?? 0) >= Math.max(1, min.minutes)) {
    parts.push(
      t('tasks.driver.routeGainLateTime', {
        time: formatRemaining(rec.lateMinutesSaved ?? 0, t),
      }),
    );
  }
  if (rec.kmSaved >= min.km) {
    parts.push(t('tasks.driver.routeGainKm', { km: kmText(rec.kmSaved) }));
  }
  if (rec.minutesSaved >= Math.max(1, min.minutes)) {
    parts.push(t('tasks.driver.routeGainTime', { time: formatRemaining(rec.minutesSaved, t) }));
  }
  return parts;
}

/**
 * Navbat qatori — haydovchi tizim tavsiyasidan foydalanyaptimi: «Kartadagi
 * 1, 2, 3 … navbati — eng qulay tartib» yoki «… eng qulayi emas: tavsiya
 * bilan 14,8 km qisqa, 35 daqiqa erta tugatasiz». Ilgari qo'lda surilgan
 * tartib hech qayerda aytilmasdi va haydovchi tavsiyadan chetga chiqqanini
 * bilmasdi. Solishtirib bo'lmasa (nuqtali manzil < 2) — faqat navbat.
 */
export function routeOrderFact(
  t: T,
  plan: RouteEstimate | undefined,
  order: 'custom' | 'default',
): RouteFact {
  const rec = plan?.summary.recommended;
  if (rec && !rec.better) {
    return { kind: 'order', tone: 'best', text: t('tasks.driver.routeOrderBest') };
  }
  if (rec?.better) {
    return {
      kind: 'order',
      tone: 'worse',
      text: t('tasks.driver.routeOrderWorse', {
        gain: routeGainParts(t, rec, { km: 2, minutes: 10 }).join(', '),
      }),
    };
  }
  return {
    kind: 'order',
    text: t(order === 'custom' ? 'tasks.driver.routeOrderCustom' : 'tasks.driver.routeOrderDefault'),
  };
}

/** «Tartib va vaqt qanday hisoblanadi?» — sarlavha va izoh juftliklari. */
export function routeHowItems(
  t: T,
  stopMinutes: number,
  /**
   * «Bugungi reys» — ikkala tur bitta ro'yxatda: tartib tanlovi, navbatdan
   * chetlab o'tish va har turning o'z turishi ham tushuntiriladi; sudrash
   * yo'q (faqat «Reysda yuqoriga / pastga»).
   */
  mixed?: { byLeg?: { pickup: number; delivery: number } },
): { title: string; text: string }[] {
  const item = (title: string, text: string, params?: Record<string, string | number>) => ({
    title: t(`tasks.driver.${title}`),
    text: t(`tasks.driver.${text}`, params ?? { min: stopMinutes }),
  });
  if (!mixed) {
    return [1, 2, 3, 4, 5].map((i) => item(`routeHowT${i}`, `routeHowD${i}`));
  }
  const byLeg = mixed.byLeg ?? { pickup: stopMinutes, delivery: stopMinutes };
  return [
    item('routeHowT1', 'routeHowD1'),
    item('routeHowT2', 'routeHowD2Mixed', byLeg),
    item('routeHowT3', 'routeHowD3'),
    item('routeHowT6', 'routeHowD6'),
    item('routeHowT4', 'routeHowD4'),
    item('routeHowT7', 'routeHowD7'),
    item('routeHowT5', 'routeHowD5Mixed'),
  ];
}

/**
 * Navbat qanday: reys raqami bor yoki odatiy (shoshilinch → tezkor → eng
 * yaqin muddat). Raqamni KIM qo'ygani aytilmaydi: haydovchi sudragan,
 * «Optimal tartib» yoki sexdan berilganda tizimning o'zi oxiriga qo'ygan
 * bo'lishi mumkin — «o'zingiz belgilagansiz» yetkazishda yolg'on chiqardi
 * va haydovchi uni tushunmagan. Matn faqat «kartadagi navbat bilan
 * hisoblandi» deydi.
 */
export function routeOrderSource(
  tasks: { pickupStopRank?: number | null; deliveryStopRank?: number | null }[],
  phase: 'pickup' | 'delivery',
): 'custom' | 'default' {
  return tasks.some((x) =>
    (phase === 'pickup' ? x.pickupStopRank : x.deliveryStopRank) != null,
  )
    ? 'custom'
    : 'default';
}

/** Taxmin AYNAN shu tartib uchunmi (yangisi hali kelmagan bo'lishi mumkin). */
export function planMatchesOrder(
  plan: RouteEstimate | undefined,
  orderIds: string[],
): boolean {
  return !!plan && plan.stops.map((s) => s.orderId).join(',') === orderIds.join(',');
}

/**
 * «Optimal tartib» natijasi — sarlavha va navbat qatori tilida, faqat
 * yutilgani: «0,5 km kam yurasiz, kechikish 55 daqiqa kamayadi».
 *
 * Manba — bosishdan OLDINGI taxmindagi `recommended`: joriy va tavsiya
 * tartibi serverda BIR paytda hisoblangan. Ikki taxminni (oldin ↔ keyin)
 * solishtirish yolg'on edi: oldingisi ekranda 2 daqiqagacha eski turadi va
 * o'tgan vaqt «9 daqiqa kech tugatasiz» bo'lib chiqardi (bir paytda
 * hisoblanganda optimal 2 daqiqa ERTA tugagan). «Oxirgisiga: 01:07 →
 * 01:07» shakli ham tushunarsiz deb rad etilgan.
 */
export function routeOptimizeResult(t: T, before: RouteEstimate['summary']): string {
  const rec = before.recommended;
  const parts = rec ? routeGainParts(t, rec, { km: 0.1, minutes: 1 }) : [];
  return parts.length ? parts.join(', ') : t('tasks.driver.routeOptimizedSame');
}

/** Kelishilgan vaqtga ulgurmaydigan manzil — bitta qator. */
export interface RouteLateItem {
  id: string;
  number: number;
  customer: string | null;
  phone: string | null;
  /** «Kelishilgan: Bugun, 16:07» */
  agreed: string;
  /** «Yetib borasiz: Bugun 22:59» */
  eta: string;
  /** «6 soat 52 daqiqa kech» */
  lateBy: string | null;
  /** Yangi vaqt yozish uchun. */
  phase: 'pickup' | 'delivery';
}

/**
 * «Ulgurmaysiz» ro'yxati — har buyurtma ALOHIDA qator: kim, ikki vaqt
 * yonma-yon va qanchaga kech (web va mobil). Ilgari bitta gap edi
 * («#199: kelishilgan …, taxminan … yetib borasiz») — bir nechta bo'lsa
 * o'qib bo'lmasdi, «qo'ng'iroq qiling» deb esa telefon berilmasdi.
 */
export function routeLateItems(
  t: T,
  tasks: DriverTask[],
  plan: RouteEstimate | undefined,
  /** «Bugungi reys» da har manzil o'z turida — funksiya beriladi. */
  phase: 'pickup' | 'delivery' | ((task: DriverTask) => 'pickup' | 'delivery'),
  formatEta: (iso: string) => string,
): RouteLateItem[] {
  const phaseOf = (task: DriverTask) => (typeof phase === 'function' ? phase(task) : phase);
  const byId = new Map(plan?.stops.map((e) => [e.orderId, e]));
  return tasks.flatMap((task) => {
    const est = byId.get(task.id);
    if (est?.state !== 'late') return [];
    const phase = phaseOf(task);
    return [
      {
        id: task.id,
        number: task.orderNumber,
        customer: task.customer?.fullName ?? null,
        phone: task.customer?.phoneNumber ?? null,
        phase,
        agreed: t('tasks.driver.routeLateAgreed', {
          time: describeTimeWindow(t, orderTimeWindow(task, phase)) ?? '—',
        }),
        eta: t('tasks.driver.routeLateEta', { time: est.etaAt ? formatEta(est.etaAt) : '—' }),
        lateBy:
          est.lateMinutes != null && est.lateMinutes > 0
            ? t('tasks.driver.routeLateBy', { time: formatRemaining(est.lateMinutes, t) })
            : null,
      },
    ];
  });
}

