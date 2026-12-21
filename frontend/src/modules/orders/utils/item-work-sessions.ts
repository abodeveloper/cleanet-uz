import type { ItemWorkLogEntry } from '../types/order.types';

export type WorkSessionWorker = {
  workerName: string;
  avatarUrl?: string | null;
  share: string;
};

export type ItemWorkSession = {
  key: string;
  role: 'washer' | 'packager';
  status: 'counted' | 'returned';
  completedAt: string | null;
  returnedAt: string | null;
  returnedByName: string | null;
  returnedByRole: string | null;
  rewashReason: string | null;
  rewashCategory: string | null;
  rewashExtraCategories: string[];
  workers: WorkSessionWorker[];
};

/** completedAt ni daqiqaga yaxlitlash — birga yakunlaganlar bir seans. */
function minuteBucket(iso: string | null): string {
  if (!iso) return 'none';
  const ms = new Date(iso).getTime();
  if (!Number.isFinite(ms)) return iso;
  return String(Math.floor(ms / 60_000));
}

/**
 * Ish jurnalini seanslarga: bir xil rol + holat + yakun daqiqasi = bitta jamoa
 * (ikki yuvuvchi alohida qator emas).
 */
export function groupItemWorkSessions(
  logs: ItemWorkLogEntry[],
): ItemWorkSession[] {
  const map = new Map<string, ItemWorkSession>();

  for (const row of logs) {
    const key = [
      row.role,
      row.status,
      minuteBucket(row.completedAt),
      row.returnedAt ?? '',
      row.rewashCategory ?? '',
    ].join('|');

    const existing = map.get(key);
    if (existing) {
      existing.workers.push({
        workerName: row.workerName,
        avatarUrl: row.avatarUrl,
        share: row.share,
      });
      continue;
    }
    map.set(key, {
      key,
      role: row.role,
      status: row.status,
      completedAt: row.completedAt,
      returnedAt: row.returnedAt,
      returnedByName: row.returnedByName,
      returnedByRole: row.returnedByRole,
      rewashReason: row.rewashReason,
      rewashCategory: row.rewashCategory,
      rewashExtraCategories: row.rewashExtraCategories ?? [],
      workers: [{ workerName: row.workerName, avatarUrl: row.avatarUrl, share: row.share }],
    });
  }

  const sessions = [...map.values()];
  sessions.sort((a, b) => {
    const ta = new Date(a.completedAt ?? 0).getTime();
    const tb = new Date(b.completedAt ?? 0).getTime();
    return tb - ta;
  });

  for (const s of sessions) {
    s.workers.sort((a, b) => Number(b.share) - Number(a.share));
  }

  return sessions;
}

/** Ulush (0–1 yoki foiz) → ko‘rsatish matni. */
export function formatWorkShare(share: string): string | null {
  const n = Number(share);
  if (!Number.isFinite(n) || n <= 0) return null;
  const pct = n <= 1 ? Math.round(n * 100) : Math.round(n);
  if (pct <= 0 || pct >= 100) return null;
  return `${pct}%`;
}
