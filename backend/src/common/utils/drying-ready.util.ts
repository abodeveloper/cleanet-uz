import type { ServiceItemKind } from '../settings/service-catalog';

/**
 * Sex xizmatida quritish vaqti bo'sh qolmasin (egasi, 2026-12-17).
 * Bir xil 4 soat — rad: gilam va matras farq qiladi (egasi, 2026-12-17).
 * Bo‘sh qoldirish — egasi aniq o‘chirganda (`NULL`); 0 ham «kutilmaydi».
 */
export const DEFAULT_SERVICE_DRYING_MINUTES = 4 * 60;

/** Buyum turi bo‘yicha odatdagi quritish (daqiqa). Kategoriya oynasida o‘zgartiriladi. */
export const DEFAULT_DRYING_MINUTES_BY_KIND: Record<ServiceItemKind, number> = {
  carpet: 4 * 60,
  curtain: 3 * 60,
  pillow: 3 * 60,
  blanket: 5 * 60,
  quilt: 6 * 60,
  mattress: 8 * 60,
  car_seat: 4 * 60,
  toy: 2 * 60,
  sofa: 4 * 60,
  other: 4 * 60,
};

export function defaultDryingMinutesFor(
  kind: ServiceItemKind | string | null | undefined,
): number {
  if (kind && kind in DEFAULT_DRYING_MINUTES_BY_KIND) {
    return DEFAULT_DRYING_MINUTES_BY_KIND[kind as ServiceItemKind];
  }
  return DEFAULT_SERVICE_DRYING_MINUTES;
}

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

/**
 * Yuvilgan buyum hozir quriyaptimi. Vaqti bor bo'lsa — o'sha vaqtgacha: keyin
 * buyum navbatga O'ZI o'tadi (egasi, 2026-12-20; ilgari joyi yozilgan buyum
 * kimdir olguncha «Qurimoqda» da qolib ketardi). Vaqti yo'q, lekin joyga
 * qo'yilgan — qachon qurishi noma'lum, odam olguncha quriyapti.
 */
export function isDryingNow(
  item: {
    washedAt?: Date | null;
    dryReadyAt?: Date | null;
    dryingLocation?: string | null;
  },
  now: number = Date.now(),
): boolean {
  const ready = dryReadyAtOf(item, 0);
  return ready ? ready.getTime() > now : Boolean(item.dryingLocation?.trim());
}

/**
 * `isDryingNow` ning so'rovdagi juftligi (`item` taxallusi). `findWorkQueue`
 * murakkab ifodada TypeORM camelCase ni yozmaydi — snake_case.
 */
export const DRYING_NOW_SQL = `(CASE
  WHEN item.dry_ready_at > item.washed_at THEN item.dry_ready_at > now()
  ELSE COALESCE(TRIM(item.drying_location), '') <> ''
END)`;
