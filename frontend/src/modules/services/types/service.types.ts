import type { ServiceAddon } from '../utils/service-addons';

export interface Service {
  id: string;
  name: string;
  pricePerUnit: string;
  /**
   * Joyida yuvish narxi — faqat «ikkalasi» doirasida. `null` = sex narxi
   * bilan bir xil. Tanlov: `catalogUnitPrice`.
   */
  onSitePricePerUnit: string | null;
  /**
   * Tezkor yuvish narxi — faqat sexda. `null` = standart narx bilan bir xil.
   * Eski serverda yo'q. Tanlov: `catalogUnitPrice`.
   */
  expressPricePerUnit?: string | null;
  unitType: 'sq_meter' | 'piece' | 'kg';
  /** Sex / joyida / ikkalasi. */
  fulfillmentScope: 'workshop' | 'on_site' | 'both';
  /** Yuvuvchiga shu xizmat uchun haq. '0' — umumiy tarif ishlatiladi. */
  washerRate: string;
  /** Qadoqlovchiga shu xizmat uchun haq. '0' — umumiy tarif ishlatiladi. */
  packagerRate: string;
  /** Joyida yuvuvchiga haq. '0' — washerRate fallback. */
  onSiteWasherRate: string;
  isActive: boolean;
  /** Mijozga tavsif (bot AI shundan aytadi). */
  description: string | null;
  /** BUYUM nomi («Gilam»). Eski serverda yo'q. */
  itemName?: string | null;
  /** Buyumning turi («2 kishilik»). Eski serverda yo'q. */
  variantName?: string | null;
  /** Qo'shimcha xizmatlar. Eski serverda yo'q. */
  addons?: ServiceAddon[];
  itemKind?: string | null;
  /** Yuvish bo'limi; `null` — bo'limsiz. */
  washLineId?: string | null;
  translations?: ServiceTranslations;
  createdAt: string;
  updatedAt: string;
}

/** `GET /services/catalog` — kategoriya maydonlari bilan. */
export interface CatalogService extends Service {
  groupKey: string;
  categoryName: string;
  categoryKind: string;
  /** Hisobotdagi nomini tizim tuzgan — kategoriya va turiga ergashadi. */
  autoNamed: boolean;
  /** Arxivga o'tgan vaqti (`GET /services/archive`). Ro'yxatdagida `null`. */
  archivedAt?: string | null;
}

export type ServiceTranslation = {
  name?: string | null;
  itemName?: string | null;
  variantName?: string | null;
  description?: string | null;
};
export type ServiceTranslations = { ru?: ServiceTranslation; en?: ServiceTranslation };

/** Tayyor xizmat shabloni (`GET /services/templates`). Narx yo'q — korxonaniki. */
export interface ServiceTemplate {
  key: string;
  /** Qaysi tayyor kategoriyadan. */
  category: string;
  variantName: string | null;
  name: string;
  itemName: string;
  itemKind: string;
  unitType: 'sq_meter' | 'piece' | 'kg';
  scope: 'workshop' | 'on_site' | 'both';
  description: string;
  translations: ServiceTranslations;
}

export interface TemplateServiceInput {
  key: string;
  /** Rahbar o'zgartirgan yoki qo'shgan turi; `null` — turi yo'q. */
  variantName: string | null;
  scope: 'workshop' | 'on_site' | 'both';
  pricePerUnit: number;
  onSitePricePerUnit?: number | null;
  washerRate?: number;
  packagerRate?: number;
  onSiteWasherRate?: number;
}
