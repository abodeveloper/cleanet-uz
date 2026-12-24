import {
  ServiceFulfillmentScope,
  ServiceUnitType,
} from '../../../common/enums';
import { formatSom } from '../../../common/utils/money.util';
import { clean } from './assistant-own-format';

export type PriceRow = {
  name: string;
  categoryName: string;
  variantName: string | null;
  unitType: ServiceUnitType;
  pricePerUnit: string | number;
  onSitePricePerUnit: string | number | null;
  expressPricePerUnit: string | number | null;
  fulfillmentScope: ServiceFulfillmentScope;
  isActive: boolean;
  addons?: Array<{ name: string; price: number; always?: boolean }> | null;
};

const UNIT_UZ: Record<string, string> = {
  [ServiceUnitType.SQ_METER]: 'm²',
  [ServiceUnitType.PIECE]: 'dona',
  [ServiceUnitType.KG]: 'kg',
};

/**
 * Narxlar — buyum turi bo'yicha YIG'ILGAN, shuning uchun hammasi sig'adi.
 * Ilgari har xizmat alohida qator edi va birinchi 15 tasi berilardi: 42 ta
 * xizmatli korxonada «to'shak qancha turadi?» ga AI «yo'q» derdi, tezkor va
 * joyida narx umuman aytilmasdi (2026-12-25).
 */
export function priceListText(all: PriceRow[]): string {
  const rows = all.filter((s) => s.isActive);
  if (!rows.length) return 'Faol xizmat topilmadi.';
  const groups = new Map<string, PriceRow[]>();
  for (const s of rows) {
    const key = clean(s.categoryName, 30) || clean(s.name, 30);
    groups.set(key, [...(groups.get(key) ?? []), s]);
  }
  // Qaysi narx qachon amal qilishi — `catalogUnitPrice` bilan bir qoida.
  const price = (s: PriceRow) => {
    const base = formatSom(Number(s.pricePerUnit));
    const own =
      s.fulfillmentScope === ServiceFulfillmentScope.ON_SITE
        ? [`faqat joyida ${base}`]
        : [
            base,
            s.expressPricePerUnit != null
              ? `tezkor ${formatSom(Number(s.expressPricePerUnit))}`
              : '',
            s.fulfillmentScope === ServiceFulfillmentScope.BOTH
              ? s.onSitePricePerUnit != null
                ? `joyida ${formatSom(Number(s.onSitePricePerUnit))}`
                : 'joyida ham shu'
              : '',
          ].filter(Boolean);
    return `${s.variantName ? `${clean(s.variantName, 40)} — ` : ''}${own.join(', ')} / ${UNIT_UZ[s.unitType] ?? 'birlik'}`;
  };
  return [
    `Narxlar ro‘yxati (${rows.length} ta faol xizmat, bitta birlik uchun):`,
    ...[...groups].map(([name, list]) => {
      const addons = new Map(
        list
          .flatMap((s) => s.addons ?? [])
          .filter((a) => Number(a.price) > 0)
          .map((a) => [
            clean(a.name, 24),
            `${clean(a.name, 24)} ${formatSom(Number(a.price))}`,
          ]),
      );
      const onlyWorkshop = list.every(
        (s) => s.fulfillmentScope === ServiceFulfillmentScope.WORKSHOP,
      );
      return `- ${name}${onlyWorkshop ? ' (faqat tsexda, joyida yuvilmaydi)' : ''}: ${list.map(price).join('; ')}${addons.size ? `. Qo‘shimcha ish: ${[...addons.values()].join(', ')}` : ''}`;
    }),
    'Yakuniy summa o‘lchangandan keyin chiqadi. Tezkor narxi yozilmagan turda tezkor uchun ham oddiy narx.',
  ].join('\n');
}
