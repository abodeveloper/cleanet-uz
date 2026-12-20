import { api } from '@/api';
import { toNumberValue } from '@/lib/number-format';
import { isWorkshopLeg } from '../utils/service-addons';
import type {
  CreateServiceFormData,
  ServiceCategoryFormData,
  UpdateServiceFormData,
} from '../schemas/service.schema';
import type {
  CatalogService,
  Service,
  ServicePricesInput,
  ServiceTemplate,
  ServiceTranslations,
  TemplateServiceInput,
} from '../types/service.types';
import type { RateChangeOutcome } from '../../payroll/rate-changes';

/** Tahrir + xodim tarifi qachondan amal qilishi (`now` | `tomorrow` | sana). */
export type UpdateServiceInput = UpdateServiceFormData & {
  rateEffectiveFrom?: string;
};

/**
 * Joyida narxi faqat «ikkalasi» doirasida yuboriladi; bo'sh — `null`
 * (sex narxi bilan bir xil). Server ham shu qoidani tekshiradi.
 */
function onSitePricePayload(
  data: Pick<CreateServiceFormData, 'fulfillmentScope' | 'onSitePricePerUnit'>,
): number | null {
  if (data.fulfillmentScope !== 'both') return null;
  return toNumberValue(data.onSitePricePerUnit ?? '');
}

/**
 * Tezkor narxi faqat sexda bo'ladigan xizmatda yuboriladi (joyida yuvishda
 * standart/tezkor tur yo'q); bo'sh — `null` (standart narx bilan bir xil).
 * Maydoni yo'q eski forma (`undefined`) narxni o'chirmaydi.
 */
function expressPricePayload(
  data: Pick<CreateServiceFormData, 'fulfillmentScope' | 'expressPricePerUnit'>,
): number | null | undefined {
  if (data.fulfillmentScope === 'on_site') return null;
  if (data.expressPricePerUnit === undefined) return undefined;
  return toNumberValue(data.expressPricePerUnit);
}

function addonsPayload(addons: CreateServiceFormData['addons']) {
  return addons?.map((a) => ({
    id: a.id,
    name: a.name.trim(),
    price: a.always === 'yes' ? 0 : (toNumberValue(a.price) ?? 0),
    leg: a.leg,
    always: a.always === 'yes',
    ...(a.always === 'usual' && isWorkshopLeg(a.leg) ? { usual: true } : {}),
    ...(a.always !== 'yes' && a.per === 'piece' ? { per: 'piece' as const } : {}),
    pay: toNumberValue(a.pay ?? '') ?? 0,
  }));
}

/** Forma maydonlaridan buyum nomi va tarjimalar — maydoni yo'q eski forma tegmaydi. */
function itemFields(data: CreateServiceFormData) {
  const clean = (v: string | undefined) => (v === undefined ? undefined : v.trim() || null);
  const has = [data.nameRu, data.itemNameRu, data.sizeNameRu, data.typeNameRu, data.descriptionRu, data.nameEn, data.itemNameEn, data.sizeNameEn, data.typeNameEn, data.descriptionEn].some(
    (v) => v !== undefined,
  );
  const translations: ServiceTranslations | undefined = has
    ? {
        ru: { name: clean(data.nameRu), itemName: clean(data.itemNameRu), sizeName: clean(data.sizeNameRu), typeName: clean(data.typeNameRu), description: clean(data.descriptionRu) },
        en: { name: clean(data.nameEn), itemName: clean(data.itemNameEn), sizeName: clean(data.sizeNameEn), typeName: clean(data.typeNameEn), description: clean(data.descriptionEn) },
      }
    : undefined;
  return {
    itemName: clean(data.itemName),
    sizeName: clean(data.sizeName),
    typeName: clean(data.typeName),
    // Faqat joyidagi xizmatda server ham tozalaydi; maydonsiz eski forma tegmaydi.
    addons: addonsPayload(data.addons),
    itemKind: data.itemKind,
    ...(translations ? { translations } : {}),
  };
}

/** Soat + daqiqa → daqiqa; 0 yoki bo'sh — `null` (eslatma yo'q), maydon yo'q — tegilmaydi. */
function dryingMinutesPayload(data: ServiceCategoryFormData): number | null | undefined {
  if (data.dryHours === undefined && data.dryMinutes === undefined) return undefined;
  const h = Math.min(72, Math.max(0, Math.floor(Number(data.dryHours || 0))));
  const m = Math.min(59, Math.max(0, Math.floor(Number(data.dryMinutes || 0))));
  const total = Math.min(72 * 60, h * 60 + m);
  return total > 0 ? total : null;
}

export const servicesApi = {
  catalog: () => api.get<CatalogService[]>('/services/catalog').then((r) => r.data),

  updateCategory: (key: string, data: ServiceCategoryFormData) =>
    api
      .patch<{ key: string; updated: number }>('/services/category', {
        key,
        itemName: data.itemName.trim(),
        itemKind: data.itemKind,
        itemNameRu: data.itemNameRu?.trim() || null,
        itemNameEn: data.itemNameEn?.trim() || null,
        washLineId: data.washLineId === undefined ? undefined : data.washLineId || null,
        dryingMinutes: dryingMinutesPayload(data),
        addons: addonsPayload(data.addons),
      })
      .then((r) => r.data),

  updatePrices: (input: ServicePricesInput) =>
    api.put<{ archived: number; rateChange?: RateChangeOutcome | null }>('/services/category/prices', input).then((r) => r.data),

  templates: () => api.get<ServiceTemplate[]>('/services/templates').then((r) => r.data),

  createFromTemplates: (items: TemplateServiceInput[]) =>
    api.post<Service[]>('/services/from-templates', { items }).then((r) => r.data),

  getById: (id: string) =>
    api.get<Service>(`/services/${id}`).then((r) => r.data),

  create: (data: CreateServiceFormData) =>
    api
      .post<Service>('/services', {
        name: data.name,
        pricePerUnit: toNumberValue(data.pricePerUnit) ?? 0,
        onSitePricePerUnit: onSitePricePayload(data),
        expressPricePerUnit: expressPricePayload(data),
        unitType: data.unitType,
        fulfillmentScope: data.fulfillmentScope,
        washerRate: toNumberValue(data.washerRate ?? '') ?? 0,
        packagerRate: toNumberValue(data.packagerRate ?? '') ?? 0,
        onSiteWasherRate: toNumberValue(data.onSiteWasherRate ?? '') ?? 0,
        // Maydoni yo'q forma (eski ekran) tavsifni o'chirib yubormasin.
        description:
          data.description === undefined
            ? undefined
            : data.description.trim() || null,
        ...itemFields(data),
      })
      .then((r) => r.data),

  update: (id: string, data: UpdateServiceInput) =>
    api
      .patch<Service & { rateChange?: RateChangeOutcome | null }>(`/services/${id}`, {
        name: data.name,
        pricePerUnit: toNumberValue(data.pricePerUnit) ?? 0,
        onSitePricePerUnit: onSitePricePayload(data),
        expressPricePerUnit: expressPricePayload(data),
        unitType: data.unitType,
        fulfillmentScope: data.fulfillmentScope,
        washerRate: toNumberValue(data.washerRate ?? '') ?? 0,
        packagerRate: toNumberValue(data.packagerRate ?? '') ?? 0,
        onSiteWasherRate: toNumberValue(data.onSiteWasherRate ?? '') ?? 0,
        // Maydoni yo'q forma (eski ekran) tavsifni o'chirib yubormasin.
        description:
          data.description === undefined
            ? undefined
            : data.description.trim() || null,
        ...itemFields(data),
        isActive: data.isActive === 'true',
        // Xodim tarifi qachondan amal qiladi (`modules/payroll/rate-changes.ts`).
        ...(data.rateEffectiveFrom
          ? { rateEffectiveFrom: data.rateEffectiveFrom }
          : {}),
      })
      .then((r) => r.data),

  /** Faqat holati: narx va tarif yuborilmaydi — o'zgarmaydi, xodimga xabar ham bormaydi. */
  setActive: (id: string, isActive: boolean) =>
    api.patch<Service>(`/services/${id}`, { isActive }).then((r) => r.data),

  /** Buyurtmada ishlatilgan bo'lsa server arxivga o'tkazadi (`archived`). */
  remove: (id: string) =>
    api.delete<{ archived?: boolean }>(`/services/${id}`).then((r) => r.data),

  removeCategory: (key: string) =>
    api
      .delete<{ deleted: number; archived: number }>('/services/category', { params: { key } })
      .then((r) => r.data),

  archive: () => api.get<CatalogService[]>('/services/archive').then((r) => r.data),

  restore: (id: string) => api.post<Service>(`/services/${id}/restore`).then((r) => r.data),
};
