import type { ServiceCategoryFormData } from '../schemas/service.schema';
import type { ServiceCategory } from './service-categories';

/** Daqiqa → forma maydonlari (soat, daqiqa); `null` — ikkalasi bo'sh. */
export function dryParts(total: number | null | undefined): { dryHours: string; dryMinutes: string } {
  if (!total) return { dryHours: '', dryMinutes: '' };
  return { dryHours: String(Math.floor(total / 60)), dryMinutes: total % 60 ? String(total % 60) : '' };
}

/** Kategoriya oynasi va «Yo'l» oynasi bitta formadan: saqlash so'rovi ham bitta. */
export function categoryFormValues(category: ServiceCategory): ServiceCategoryFormData {
  const first = category.types[0];
  return {
    itemName: category.name,
    itemKind: category.kind as ServiceCategoryFormData['itemKind'],
    itemNameRu: first.translations?.ru?.itemName ?? '',
    itemNameEn: first.translations?.en?.itemName ?? '',
    addons: category.addons.map((a) => ({
      id: a.id,
      name: a.name,
      leg: a.leg,
      price: String(a.price),
      always: a.always ? 'yes' : a.usual ? 'usual' : 'no',
      per: a.per ?? 'unit',
      pay: a.pay ? String(a.pay) : '',
    })),
    washLineId: category.types.find((s) => s.washLineId)?.washLineId ?? '',
    ...dryParts(category.types.find((s) => s.dryingMinutes)?.dryingMinutes),
  };
}
