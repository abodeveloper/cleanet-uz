/** Daqiqalarni UI matniga (i18n kalitlari bilan). */
export function formatDurationMinutes(
  totalMins: number,
  t: (key: string, params?: Record<string, string>) => string,
): string {
  // 0 daqiqa — «Hozir» emas: bu countdown matni. Davomiylik uchun «1 daqiqadan kam».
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

/** «{{time}}dan beri» qiymati — 1 daqiqadan kam bo‘lsa to‘liq jumla ( «…kamdan beri» emas). */
export function formatElapsedSince(
  totalMins: number,
  t: (key: string, params?: Record<string, string>) => string,
): string {
  if (totalMins < 1) {
    return t('tasks.timing.elapsedJustNow');
  }
  return t('tasks.timing.elapsed', {
    time: formatDurationMinutes(totalMins, t),
  });
}

function durationBetween(
  start?: string | null,
  end?: string | null,
): number | null {
  if (!start || !end) return null;
  const a = new Date(start).getTime();
  const b = new Date(end).getTime();
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.round((b - a) / 60_000));
}

function firstDuration(
  end: string | null | undefined,
  ...starts: Array<string | null | undefined>
): number | null {
  if (!end) return null;
  for (const start of starts) {
    const d = durationBetween(start, end);
    if (d != null) return d;
  }
  return null;
}

export type StageDurationKind = 'pickup' | 'delivery' | 'wash' | 'pack' | 'queue';

export function resolveDriverCompletedMinutes(
  task: {
    completedDurationMinutes?: number | null;
    pickedUpAt?: string | null;
    deliveredAt?: string | null;
    createdAt?: string | null;
    pickupScheduledAt?: string | null;
    deliveryScheduledAt?: string | null;
    stageStartedAt?: string | null;
  },
  phase: 'pickup' | 'delivery',
): number | null {
  if (task.completedDurationMinutes != null) {
    return task.completedDurationMinutes;
  }
  if (phase === 'pickup') {
    return firstDuration(
      task.pickedUpAt,
      task.stageStartedAt,
      task.pickupScheduledAt,
      task.createdAt,
    );
  }
  return firstDuration(
    task.deliveredAt,
    task.stageStartedAt,
    task.deliveryScheduledAt,
    task.createdAt,
  );
}

export function resolveItemProcessMinutes(item: {
  processDurationMinutes?: number | null;
  processDurationKind?: StageDurationKind | null;
  washingStartedAt?: string | null;
  washedAt?: string | null;
  packagingStartedAt?: string | null;
  packagedAt?: string | null;
  queuedAt?: string | null;
  itemStatus?: string;
}): { minutes: number | null; kind: StageDurationKind | null } {
  // Server allaqachon hisoblagan bo'lsa — kind ni e'tiborsiz qoldirmang
  // (aks holda navbat kutishi «Yuvish» deb chiqardi).
  if (
    item.processDurationMinutes != null &&
    (item.processDurationKind === 'wash' ||
      item.processDurationKind === 'pack' ||
      item.processDurationKind === 'queue')
  ) {
    return {
      minutes: item.processDurationMinutes,
      kind: item.processDurationKind,
    };
  }

  // Hali yuvish/qadoqlash boshlanmagan — faqat navbat kutishini ko'rsatamiz.
  if (
    item.itemStatus === 'queued' ||
    item.itemStatus === 'pending_intake'
  ) {
    if (item.queuedAt) {
      const queue = durationBetween(item.queuedAt, new Date().toISOString());
      if (queue != null) return { minutes: queue, kind: 'queue' };
    }
    return { minutes: null, kind: null };
  }

  if (item.processDurationMinutes != null) {
    const kind: StageDurationKind =
      item.packagedAt ||
      item.itemStatus === 'packaged' ||
      item.itemStatus === 'completed'
        ? 'pack'
        : 'wash';
    return { minutes: item.processDurationMinutes, kind };
  }

  const pack =
    durationBetween(item.packagingStartedAt, item.packagedAt) ??
    (item.packagedAt ? durationBetween(item.washedAt, item.packagedAt) : null);
  if (pack != null) return { minutes: pack, kind: 'pack' };

  const wash =
    durationBetween(item.washingStartedAt, item.washedAt) ??
    durationBetween(item.queuedAt, item.washedAt);
  if (wash != null) return { minutes: wash, kind: 'wash' };

  if (item.itemStatus === 'washing' && item.washingStartedAt) {
    const active = durationBetween(
      item.washingStartedAt,
      new Date().toISOString(),
    );
    if (active != null) return { minutes: active, kind: 'wash' };
  }

  return { minutes: null, kind: null };
}
