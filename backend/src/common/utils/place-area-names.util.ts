import type { EntityManager } from 'typeorm';
import { Company } from '../../entities/company.entity';
import {
  dryingAreasFor,
  placeAreaNames,
  type PlaceAreaNames,
} from '../settings/place-areas';
import type { FieldMode } from '../settings/field-rules';

type AreaItem = Parameters<typeof placeAreaNames>[1];

/**
 * Ro'yxat uchun: korxona BIR marta o'qiladi, so'ng har buyumga hudud nomlari.
 * Buyum joyini (`intakeLocation`, `dryingLocation`, `rackNumber`) ekranga
 * beradigan har javob shu nomlarni ham qo'shadi.
 */
export async function loadPlaceAreaNames(
  manager: EntityManager,
  companyId: string,
): Promise<(item: AreaItem) => PlaceAreaNames> {
  const company = await manager.findOne(Company, {
    where: { id: companyId },
    select: ['id', 'placeAreas'],
  });
  return (item) => placeAreaNames(company ?? {}, item);
}

export type PlaceAreaView = { id: string; name: string; mode: FieldMode };

/** Karta tanlagichi uchun: shu xizmat buyumi qaysi quritish joylariga qo'yiladi. */
export async function loadDryingAreas(
  manager: EntityManager,
  companyId: string,
): Promise<
  (service: {
    washLineId?: string | null;
    dryingMinutes?: number | null;
  }) => PlaceAreaView[]
> {
  const company = await manager.findOne(Company, {
    where: { id: companyId },
    select: ['id', 'fieldRules', 'dryingLocations', 'placeAreas', 'washLines'],
  });
  return (service) =>
    (
      dryingAreasFor(
        company ?? {},
        company?.washLines?.find((l) => l.id === service.washLineId) ?? null,
        (service.dryingMinutes ?? 0) > 0,
      ) ?? []
    )
      .filter((a) => a.mode !== 'off')
      .map(({ id, name, mode }) => ({ id, name, mode }));
}

/**
 * Xabar uchun quritish joyi: «Nozik quritish · C», umumiy joyda — faqat kod.
 * Ekranda nom alohida maydonda, xabarda esa tayyor matn (Telegram ham o'qiydi).
 * Alohida joyda turmagan buyum uchun korxona umuman o'qilmaydi.
 */
export async function dryingPlaceLabel(
  manager: () => EntityManager,
  companyId: string,
  item: { dryingAreaId?: string | null } | null | undefined,
  code: string | null | undefined,
): Promise<string | null> {
  if (!code) return null;
  if (!item?.dryingAreaId) return code;
  const { dryingAreaName } = (await loadPlaceAreaNames(manager(), companyId))(
    item,
  );
  return dryingAreaName ? `${dryingAreaName} · ${code}` : code;
}
