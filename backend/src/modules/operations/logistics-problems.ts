import { buildVisitFailedNotification } from '../notifications/visit-failed-notification';
import type { LogisticsChain } from '../notifications/notification-recipients.service';
import {
  buildDriverOwnNotification,
  buildDriverShortageNotification,
  buildIntakeOwnNotification,
  buildLogisticsAttentionNotification,
  buildReturnRequestNotification,
  driverShortageClaimKey,
  logisticsAttentionClaimKey,
  type Built,
} from './logistics-attention-notify';
import {
  escalationStages,
  type EscalationStage,
  type LogisticsParty,
  type LogisticsProblemKind,
} from './logistics-escalation';
import type { AttentionItem, DriverDemand } from './logistics-rules';

export interface FailedVisitRow {
  order: { id: string; orderNumber: number; customerName: string };
  reason: string;
  failedAt: string;
  driverName: string | null;
  note: string | null;
}

export interface ProblemBoard {
  attention: AttentionItem[];
  failedVisits?: FailedVisitRow[];
  demand?: DriverDemand;
}

/** Taxtadagi bitta muammo: kimga nima deb aytiladi. */
export interface Problem {
  kind: LogisticsProblemKind;
  key: string;
  /** Taxtadagi qator; haydovchi yetishmasligida yo'q. */
  source?: AttentionItem | FailedVisitRow;
  driverId?: string;
  /** Ofis va rahbar nusxasi. */
  office: Built;
  /** Birinchi javobgarning o'z nusxasi («siz» deb yozilgan). */
  own?: Built | null;
  /** Birinchi xabar hodisaning o'zida ketgan — shundan beri necha daqiqa. */
  toldMinutesAgo?: number;
  /** Uzilish shuncha daqiqa oldin boshlangan (`signal_lost`). */
  lastsMinutes?: number;
}

/**
 * Taxta → muammolar. Xabar yuboruvchi ham, taxtadagi «hozir kimda» ham SHU
 * ro'yxatdan: ikkita hisob bo'lsa, ekran «ofisda» deb turgan muammo aslida
 * rahbarga chiqib ketgan bo'lardi.
 */
export function problemsOf(board: ProblemBoard, now: Date): Problem[] {
  const minutesSince = (iso: string) =>
    (now.getTime() - new Date(iso).getTime()) / 60_000;
  const out: Problem[] = [];

  if (board.demand) {
    const key = driverShortageClaimKey(board.demand, now);
    const office = buildDriverShortageNotification(board.demand);
    if (key && office) out.push({ kind: 'driver_shortage', key, office });
  }

  for (const v of board.failedVisits ?? []) {
    out.push({
      kind: 'visit_failed',
      key: `logistics:visit_failed:${v.order.id}:${Math.floor(new Date(v.failedAt).getTime() / 60_000).toString(36)}`,
      source: v,
      office: buildVisitFailedNotification({
        orderId: v.order.id,
        orderNumber: v.order.orderNumber,
        customerName: v.order.customerName,
        driverName: v.driverName,
        reason: v.reason,
        note: v.note,
      }),
      toldMinutesAgo: minutesSince(v.failedAt),
    });
  }

  for (const item of board.attention) {
    if (item.kind === 'return_request') {
      const office = buildReturnRequestNotification(item);
      if (!office || !item.requestId) continue;
      out.push({
        kind: item.kind,
        key: `logistics:return_request:${item.requestId}`,
        source: item,
        office,
        toldMinutesAgo: item.minutes ?? 0,
      });
      continue;
    }
    const key = logisticsAttentionClaimKey(item, now);
    const office = buildLogisticsAttentionNotification(item);
    if (!key || !office) continue;
    out.push({
      kind: item.kind,
      key,
      source: item,
      driverId: item.driverId,
      office,
      own: buildDriverOwnNotification(item) ?? buildIntakeOwnNotification(item),
      ...(item.kind === 'signal_lost'
        ? { lastsMinutes: item.minutes ?? 0 }
        : {}),
    });
  }
  return out;
}

export interface TrackedProblem extends Problem {
  stages: EscalationStage[];
}

export function withStages(
  problems: Problem[],
  chain: LogisticsChain,
): TrackedProblem[] {
  return problems.map((p) => ({
    ...p,
    stages: escalationStages(p.kind, p.driverId, chain),
  }));
}

export function stageKeys(problems: TrackedProblem[]): string[] {
  return problems.flatMap((p) => p.stages.map((s) => `${p.key}:${s.party}`));
}

/** Har bosqichga necha daqiqa oldin aytilgani; `null` — hali aytilmagan. */
export function toldAges(
  p: TrackedProblem,
  ages: ReadonlyMap<string, number>,
): (number | null)[] {
  return p.stages.map(
    (s, i) =>
      ages.get(`${p.key}:${s.party}`) ??
      (i === 0 ? (p.toldMinutesAgo ?? null) : null),
  );
}

/**
 * Joy kun ichida uzilib-ulanadi, kaliti esa kunlik: avval aytilgani boshqa
 * uzilish bo'lsa, bu hali hech kim ulgurmagan yangi hodisa.
 */
export function toldAboutEarlierOne(p: Problem, age: number): boolean {
  return p.lastsMinutes != null && p.lastsMinutes < age;
}

export interface ProblemHolder {
  party: LogisticsParty;
  /** Aytilganiga necha daqiqa; `null` — xabar hali ketmagan (skan 5 daqiqada). */
  minutes: number | null;
  /** Shu bosqichda faqat qarayotgan odamning o'zi bor. */
  me: boolean;
  /**
   * Qarayotgan odamga AYTILGAN. Yuqoriga chiqqani ham ofisniki bo'lib qoladi:
   * operatorning ro'yxatidan tushib ketsa, u «hal bo'ldi» deb o'ylardi.
   */
  yours: boolean;
}

/** Muammo hozir kimda turibdi — oxirgi aytilgan bosqich. */
export function problemHolder(
  p: TrackedProblem,
  ages: ReadonlyMap<string, number>,
  viewerId: string,
): ProblemHolder | null {
  if (p.stages.length === 0) return null;
  const told = toldAges(p, ages);
  let last = -1;
  told.forEach((age, i) => {
    if (age != null && !toldAboutEarlierOne(p, age)) last = i;
  });
  const current = Math.max(last, 0);
  const stage = p.stages[current];
  return {
    party: stage.party,
    minutes: last < 0 ? null : Math.max(0, Math.round(told[last]!)),
    me: stage.recipients.length === 1 && stage.recipients[0] === viewerId,
    yours: p.stages
      .slice(0, current + 1)
      .some((x) => x.recipients.includes(viewerId)),
  };
}
