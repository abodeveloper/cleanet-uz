import type { EntityManager } from 'typeorm';
import { Company } from '../../entities/company.entity';
import { placeAreaNames, type PlaceAreaNames } from '../settings/place-areas';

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
