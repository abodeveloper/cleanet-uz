import type { LogisticsDriver, LogisticsReport } from './api/operations.api';

/**
 * Logistika taxtasining XULOSASI — avval so'z, raqamlar uning isboti.
 * Web va mobil bitta funksiyadan o'qiydi. Ilgari tepada sakkizta karta
 * turardi («eng band», «band / jami», «egasiz»…) va «hozir nima qilishim
 * kerak?» degan javobni operator o'zi hisoblab topardi.
 *
 * Har qator — tarjima kaliti + parametrlar; matn ekranda yig'iladi.
 */
export type LogisticsVerdictLine = {
  key: string;
  params?: Record<string, number>;
  tone?: 'bad' | 'warn';
};

export type LogisticsVerdict = {
  tone: 'ok' | 'warn' | 'bad' | 'muted';
  title: LogisticsVerdictLine;
  /** Sarlavha davomi («2 tasi yo'lda · 1 tasi bo'sh»), bo'sh bo'lishi mumkin. */
  titleParts: LogisticsVerdictLine[];
  lines: LogisticsVerdictLine[];
};

const K = 'operations.logistics.verdict';

/** Bugun ishda bo'lmagan haydovchining qo'lida qolgan buyurtmalar soni. */
export function heldByAbsent(drivers: LogisticsDriver[]): number {
  return drivers
    .filter((d) => d.presence !== 'working')
    .reduce((s, d) => s + d.totalActive, 0);
}

export function logisticsVerdict(report: LogisticsReport): LogisticsVerdict {
  const s = report.summary;
  const waiting = s.pickupPool + s.deliveryPool;
  const held = heldByAbsent(report.drivers);

  const lines: LogisticsVerdictLine[] = [];
  if (waiting === 0) {
    lines.push({ key: `${K}.noWaiting` });
  } else {
    lines.push({
      key: `${K}.waiting`,
      params: { count: waiting },
    });
    if (s.overdueWaiting > 0) {
      lines.push({
        key: `${K}.waitingOverdue`,
        params: { count: s.overdueWaiting },
        tone: 'bad',
      });
    }
  }
  if (held > 0) {
    lines.push({ key: `${K}.heldByAbsent`, params: { count: held }, tone: 'warn' });
  }

  const tone: LogisticsVerdict['tone'] =
    s.overdueWaiting > 0
      ? 'bad'
      : waiting > 0 || held > 0 || s.overdue > 0
        ? 'warn'
        : 'ok';

  if (s.driversTotal === 0) {
    return { tone: 'muted', title: { key: `${K}.noDrivers` }, titleParts: [], lines };
  }
  if (s.driversWorking === 0) {
    return {
      tone: waiting > 0 ? 'warn' : 'muted',
      title: { key: `${K}.noneWorking` },
      titleParts: [],
      lines,
    };
  }

  const titleParts: LogisticsVerdictLine[] = [];
  if (s.driversOnRoad > 0) {
    titleParts.push({ key: `${K}.onRoad`, params: { count: s.driversOnRoad } });
  }
  if (s.driversIdle > 0) {
    titleParts.push({ key: `${K}.idle`, params: { count: s.driversIdle } });
  }
  return {
    tone,
    title: { key: `${K}.working`, params: { count: s.driversWorking } },
    titleParts,
    lines,
  };
}

/**
 * Haydovchi nega «ishda» / «ishda emas» deb sanalgani — kartadagi kichik
 * qator. Vaqt (`time`) ekranda formatlanadi.
 */
export function driverPresenceLabel(d: LogisticsDriver): {
  key: string;
  time: string | null;
} {
  const P = 'operations.logistics.presenceSource';
  if (d.presence === 'left') return { key: `${P}.left`, time: d.checkedOutAt };
  if (d.presence === 'off') return { key: `${P}.off`, time: null };
  switch (d.presenceSource) {
    case 'attendance':
      return { key: `${P}.attendance`, time: d.checkedInAt };
    case 'vehicle':
      return { key: `${P}.vehicle`, time: null };
    case 'activity':
      return { key: `${P}.activity`, time: null };
    default:
      return { key: `${P}.orders`, time: null };
  }
}
