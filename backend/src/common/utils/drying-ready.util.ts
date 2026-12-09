/**
 * Buyum qachon quriydi. Yuvish yakunida `dryReadyAt` muzlatiladi (bo'lim
 * quritish vaqti, bo'lmasa korxonaniki) — keyin sozlama o'zgarsa ham allaqachon
 * quriyotgan buyumning vaqti siljimaydi. Eski yozuvda u bo'sh: korxona
 * `drying_hours` bilan hisoblanadi. `null` — quritish kutilmaydi.
 */
export function dryReadyAtOf(
  item: { washedAt?: Date | null; dryReadyAt?: Date | null },
  companyHours: number,
): Date | null {
  if (!item.washedAt) return null;
  if (item.dryReadyAt) {
    return item.dryReadyAt.getTime() > item.washedAt.getTime()
      ? item.dryReadyAt
      : null;
  }
  return companyHours > 0
    ? new Date(item.washedAt.getTime() + companyHours * 3_600_000)
    : null;
}

/** SQL ifodasi (QueryBuilder, `item` taxallusi) — navbat filtri bilan bir xil qoida. */
export const DRY_READY_SQL =
  "(CASE WHEN item.dryReadyAt IS NOT NULL THEN item.dryReadyAt ELSE item.washedAt + (:dryingHours * INTERVAL '1 hour') END)";
