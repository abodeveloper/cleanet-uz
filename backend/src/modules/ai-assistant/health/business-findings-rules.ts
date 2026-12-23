import {
  SEVERITY_ORDER,
  type HealthArea,
  type HealthFinding,
  type HealthSeverity,
} from './business-health-rules';

/**
 * Topilmaning HAYOT SIKLI — sof qoida (SQL yo'q).
 *
 * `business_health` har safar «hozir nima yomon» ni qaytaradi, lekin
 * «bu qachondan beri bor?», «rahbar ko'rdimi?», «hal bo'ldimi?» degan
 * savolga javob bermasdi — ertalabki xabar har kuni bir xil ro'yxatni
 * takrorlardi. Endi har tekshiruv (`checkId`) bo'yicha korxonada BITTA
 * ochiq topilma: har tahlilda yangilanadi, yo'qolsa yopiladi.
 *
 * Yiqilgan tekshiruv topilmani YOPMAYDI: so'rov xatosi «muammo hal
 * bo'ldi» degani emas.
 */
export type OpenFinding = {
  id: string;
  checkId: string;
  area: HealthArea;
  severity: HealthSeverity;
  acknowledged: boolean;
};

export type FindingsDiff = {
  /** Yangi paydo bo'lgan muammolar. */
  opened: HealthFinding[];
  /** Davom etayotganlar; `escalated` — darajasi oshdi (ko'rilgani bekor). */
  continued: Array<{ id: string; finding: HealthFinding; escalated: boolean }>;
  /** Endi topilmayotganlar — hal bo'ldi. */
  resolved: string[];
};

export function diffFindings(
  open: OpenFinding[],
  current: HealthFinding[],
  failedChecks: string[],
  /** Shu tahlil qamragan sohalar — boshqasiga tegilmaydi (menejerda pul yo'q). */
  checkedAreas: HealthArea[],
): FindingsDiff {
  const byCheck = new Map(open.map((o) => [o.checkId, o]));
  const currentIds = new Set(current.map((f) => f.id));
  const failed = new Set(failedChecks);
  const checked = new Set(checkedAreas);

  const opened: HealthFinding[] = [];
  const continued: FindingsDiff['continued'] = [];
  for (const finding of current) {
    const prev = byCheck.get(finding.id);
    if (!prev) {
      opened.push(finding);
      continue;
    }
    continued.push({
      id: prev.id,
      finding,
      escalated:
        SEVERITY_ORDER[finding.severity] < SEVERITY_ORDER[prev.severity],
    });
  }

  const resolved = open
    .filter(
      (o) =>
        checked.has(o.area) &&
        !failed.has(o.checkId) &&
        !currentIds.has(o.checkId),
    )
    .map((o) => o.id);

  return { opened, continued, resolved };
}

/**
 * Ertalabki xabarga nima kiradi: ish talab qiladigan (`info` emas) va
 * rahbar hali «Ko'rdim» demagan. Ko'rilgan muammo har kuni qaytsa xabar
 * shovqinga aylanardi; darajasi oshsa belgi yechiladi va u qaytadi.
 */
export function needsAttention(
  finding: HealthFinding,
  acknowledged: boolean,
): boolean {
  return finding.severity !== 'info' && !acknowledged;
}

/** Hozir kimdir kutayotgan ishlar: xodim maoshini, mijoz buyurtmasini. */
const WAITING_FIRST = [
  'payroll_overdue',
  'overdue_open',
  'ready_idle',
  'customer_queues',
  'missed_callbacks',
  'stuck_stage',
  'cash_shortage',
  'staff_cash',
  'debt',
];
const waitingRank = (checkId: string) => {
  const i = WAITING_FIRST.indexOf(checkId);
  return i < 0 ? WAITING_FIRST.length : i;
};

/**
 * Ochiq muammolar tartibi: jiddiyligi, keyin qachondan beri borligi. Bitta
 * tahlilda topilganlarning vaqti AYNAN bir xil — u holda baza tasodifiy tartib
 * berardi va «Birinchi navbatda»gi uchta ish har ochilishda almashardi
 * (2026-12-23). Shuning uchun oxirgi mezon ham qat'iy.
 */
export function compareOpenFindings(
  a: { severity: HealthSeverity; firstSeenAt: string; checkId: string },
  b: { severity: HealthSeverity; firstSeenAt: string; checkId: string },
): number {
  return (
    SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity] ||
    a.firstSeenAt.localeCompare(b.firstSeenAt) ||
    waitingRank(a.checkId) - waitingRank(b.checkId) ||
    a.checkId.localeCompare(b.checkId)
  );
}
