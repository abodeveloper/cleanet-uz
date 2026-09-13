/**
 * Sexdan berish duali — ikki tomon kutish vaqti.
 *
 * Bir tomon tasdiqlagach, ikkinchisi tasdiqlaguncha soat O'SHA
 * birinchi bosishdan yuradi. Ikkalasi ham o'z bosgan vaqtini ko'radi.
 */

export type DispatchWaitingOn = 'staff' | 'driver';

export type TranslateFn = (
  key: string,
  params?: Record<string, string>,
) => string;

export interface WorkshopDispatchWait {
  staffDone: boolean;
  driverDone: boolean;
  /** Sex tasdiqlaganidan beri (daqiqa). */
  staffMinutes: number | null;
  /** Haydovchi tasdiqlaganidan beri (daqiqa). */
  driverMinutes: number | null;
  /** Kimning tasdig'i hali yo'q. */
  waitingOn: DispatchWaitingOn | null;
  /** Kutish soati qachondan — birinchi tomon bosgan vaqt. */
  waitingSinceAt: string | null;
  waitingMinutes: number | null;
}

function minutesSince(at: string | null | undefined, nowMs: number): number | null {
  if (!at) return null;
  const ms = nowMs - new Date(at).getTime();
  if (!Number.isFinite(ms)) return null;
  return Math.max(0, Math.round(ms / 60_000));
}

export function resolveWorkshopDispatchWait(input: {
  staffAt?: string | null;
  driverAt?: string | null;
  nowMs?: number;
}): WorkshopDispatchWait {
  const nowMs = input.nowMs ?? Date.now();
  const staffDone = Boolean(input.staffAt);
  const driverDone = Boolean(input.driverAt);
  const staffMinutes = minutesSince(input.staffAt, nowMs);
  const driverMinutes = minutesSince(input.driverAt, nowMs);

  let waitingOn: DispatchWaitingOn | null = null;
  let waitingSinceAt: string | null = null;
  if (driverDone && !staffDone) {
    waitingOn = 'staff';
    waitingSinceAt = input.driverAt ?? null;
  } else if (staffDone && !driverDone) {
    waitingOn = 'driver';
    waitingSinceAt = input.staffAt ?? null;
  }

  return {
    staffDone,
    driverDone,
    staffMinutes,
    driverMinutes,
    waitingOn,
    waitingSinceAt,
    waitingMinutes: minutesSince(waitingSinceAt, nowMs),
  };
}

/** «Matn · 2 daqiqadan beri» — tugma/hint uchun. */
export function withElapsedDot(
  label: string,
  elapsedText: string | null | undefined,
): string {
  if (!elapsedText) return label;
  return `${label} · ${elapsedText}`;
}

function formatDurationMinutes(totalMins: number, t: TranslateFn): string {
  if (totalMins < 1) return t('followUps.timeUntil.underMinute');
  if (totalMins < 60) {
    return t('followUps.timeUntil.mins', { n: String(totalMins) });
  }
  const totalHours = Math.floor(totalMins / 60);
  const remMins = totalMins % 60;
  if (totalMins < 24 * 60) {
    return remMins > 0
      ? t('followUps.timeUntil.hoursMin', {
          h: String(totalHours),
          m: String(remMins),
        })
      : t('followUps.timeUntil.hours', { n: String(totalHours) });
  }
  const totalDays = Math.floor(totalMins / (24 * 60));
  const remHours = totalHours % 24;
  return remHours > 0
    ? t('followUps.timeUntil.daysHours', {
        d: String(totalDays),
        h: String(remHours),
      })
    : t('followUps.timeUntil.days', { n: String(totalDays) });
}

/** Tasdiqlagan tomon: «2 daqiqadan beri». */
export function formatDispatchDoneElapsed(
  minutes: number,
  t: TranslateFn,
): string {
  if (minutes < 1) return t('tasks.timing.elapsedJustNow');
  return t('tasks.timing.elapsed', {
    time: formatDurationMinutes(minutes, t),
  });
}

/** Kutayotgan tomon: «Kutyapti · 2 daqiqa». */
export function formatDispatchWaitingElapsed(
  minutes: number,
  t: TranslateFn,
): string {
  return t('tasks.dispatch.waitingElapsed', {
    time: formatDurationMinutes(minutes, t),
  });
}

/** Kutish tugmasi: «… kutilmoqda · 2 daqiqadan beri». */
export function formatDispatchAwaitingLabel(
  baseLabel: string,
  waitingSinceAt: string | null | undefined,
  t: TranslateFn,
  nowMs: number = Date.now(),
): string {
  const minutes = minutesSince(waitingSinceAt, nowMs);
  if (minutes == null) return baseLabel;
  return withElapsedDot(baseLabel, formatDispatchDoneElapsed(minutes, t));
}
