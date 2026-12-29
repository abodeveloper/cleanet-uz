import type { LogisticsChain } from '../notifications/notification-recipients.service';
import type { AttentionKind } from './logistics-rules';

/**
 * Muammo AVVAL JAVOBGARGA, hal bo'lmasa yuqoriga (egasi, 2026-12-27).
 *
 * Haydovchi yoki tsex → 15 daqiqa → operator va menejer → 30 daqiqa → rahbar.
 * Ilgari har muammo darhol hammaga borardi va hech kim o'ziniki deb bilmasdi.
 * Hal bo'lgan muammo taxtadan tushadi, shuning uchun yuqoriga chiqmaydi —
 * alohida «yopildi» belgisi kerak emas.
 */
export const OFFICE_AFTER_MINUTES = 15;
export const OWNER_AFTER_MINUTES = 30;

/**
 * Yuqoriga chiqarish faqat shu oraliqda (Toshkent). Kechasi hech kim hal
 * qilmaydi: tunda chiqqani ertalab birinchi skanda ketadi. Birinchi xabar
 * (javobgarga) bunga bo'ysunmaydi — kechki buyurtma kechasi ham ish.
 */
const ESCALATE_FROM_MINUTE = 7 * 60;
const ESCALATE_TO_MINUTE = 22 * 60;

export type LogisticsParty = 'driver' | 'workshop' | 'office' | 'owner';

export type LogisticsProblemKind =
  AttentionKind | 'visit_failed' | 'driver_shortage';

/** Muammoni birinchi bo'lib kim hal qiladi. */
export const RESPONSIBLE_PARTY: Record<LogisticsProblemKind, LogisticsParty> = {
  // Yo'lda qolgan haydovchi o'zi hal qila olmaydi — kutmasdan ofisga.
  vehicle_broken: 'office',
  // Gilamni olishi kerak bo'lgan hamkasbi.
  vehicle_rescue: 'driver',
  // Xavfsizlik: ofis bosqichi yo'q, darrov mashina uchun javobgarga.
  vehicle_unsafe: 'owner',
  driver_overdue: 'driver',
  stuck_en_route: 'driver',
  stuck_in_van: 'driver',
  pause_overrun: 'driver',
  // Qabul qilish — tsexning ishi, haydovchi topshirib bo'lgan.
  stuck_handover: 'workshop',
  unassigned_overdue: 'office',
  absent_holds: 'office',
  // Joy mashina trackeridan ham keladi — haydovchi uni tuzata olmaydi.
  signal_lost: 'office',
  missing_coords: 'office',
  return_request: 'office',
  pickup_imbalance: 'office',
  visit_failed: 'office',
  driver_shortage: 'office',
};

/** Rahbargacha chiqmaydi: nuqtani baribir haydovchi eshik oldida qo'yadi. */
const STAYS_IN_OFFICE: ReadonlySet<LogisticsProblemKind> = new Set([
  'missing_coords',
]);

export interface EscalationStage {
  party: LogisticsParty;
  recipients: string[];
  /** Oldingi bosqichdan keyin necha daqiqa kutiladi (birinchisida 0). */
  after: number;
}

/**
 * Bosqichlar — faqat HALI AYTILMAGAN odamlar bilan. Operatorsiz korxonada
 * rahbar «ofis» o'rnida turadi va bosqich qisqaradi: haydovchi → 15 daqiqa →
 * rahbar. Odam soni emas, kim borligi hal qiladi.
 */
export function escalationStages(
  kind: LogisticsProblemKind,
  driverId: string | null | undefined,
  chain: LogisticsChain,
): EscalationStage[] {
  const first = RESPONSIBLE_PARTY[kind];
  if (first === 'owner') {
    return chain.vehicles.length > 0
      ? [{ party: 'owner', recipients: chain.vehicles, after: 0 }]
      : [];
  }
  const parties: [LogisticsParty, string[], number][] = [
    ...(first === 'driver' && driverId
      ? [['driver', [driverId], 0] as [LogisticsParty, string[], number]]
      : []),
    ...(first === 'workshop'
      ? [['workshop', chain.workshop, 0] as [LogisticsParty, string[], number]]
      : []),
    ['office', chain.office, OFFICE_AFTER_MINUTES],
    ...(STAYS_IN_OFFICE.has(kind)
      ? []
      : [
          ['owner', chain.owner, OWNER_AFTER_MINUTES] as [
            LogisticsParty,
            string[],
            number,
          ],
        ]),
  ];
  const told = new Set<string>();
  const stages: EscalationStage[] = [];
  for (const [party, people, after] of parties) {
    const recipients = [...new Set(people)].filter((id) => !told.has(id));
    if (recipients.length === 0) continue;
    recipients.forEach((id) => told.add(id));
    stages.push({ party, recipients, after: stages.length === 0 ? 0 : after });
  }
  return stages;
}

/**
 * Hozir qaysi bosqich navbatda. `ages` — bosqich xabari necha daqiqa oldin
 * ketgani (`null` — ketmagan). Bir skanda bitta bosqich: ertalab tundagi
 * muammo ofis va rahbarga bir vaqtda yog'ilmasin.
 */
export function dueStage(
  stages: EscalationStage[],
  ages: (number | null)[],
  now: Date,
): number | null {
  let last = -1;
  ages.forEach((age, i) => {
    if (age != null) last = i;
  });
  if (last < 0) return stages.length > 0 ? 0 : null;
  const next = stages[last + 1];
  if (!next || ages[last]! < next.after || !isEscalationHour(now)) return null;
  return last + 1;
}

export function isEscalationHour(now: Date): boolean {
  const t = new Date(now.getTime() + 5 * 3600_000);
  const minute = t.getUTCHours() * 60 + t.getUTCMinutes();
  return minute >= ESCALATE_FROM_MINUTE && minute < ESCALATE_TO_MINUTE;
}
