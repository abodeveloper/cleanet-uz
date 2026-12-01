import { z } from 'zod';
import { isNonNegativeNumber, isPositiveNumber } from '@/lib/number-format';
import { requiredString } from '@/schemas/common';

/** Ishchi tarifi — bo'sh qoldirilsa umumiy tarif ishlaydi. */
const workerRate = z
  .string()
  .optional()
  .refine((v) => !v || isNonNegativeNumber(v), {
    message: "Tarif manfiy bo'lishi mumkin emas",
  });

const serviceFields = {
  name: requiredString('Xizmat nomi kiritilishi shart'),
  pricePerUnit: z
    .string()
    .min(1, 'Narx kiritilishi shart')
    .refine(isPositiveNumber, {
      message: "Narx musbat son bo'lishi kerak",
    }),
  /** Joyida narxi — faqat «ikkalasi» doirasida; bo'sh = sex narxi. */
  onSitePricePerUnit: z
    .string()
    .optional()
    .refine((v) => !v || isNonNegativeNumber(v), {
      message: "Narx manfiy bo'lishi mumkin emas",
    }),
  /** Tezkor narxi — faqat sexda (doira «joyida» emas); bo'sh = standart narx. */
  expressPricePerUnit: z
    .string()
    .optional()
    .refine((v) => !v || isNonNegativeNumber(v), {
      message: "Narx manfiy bo'lishi mumkin emas",
    }),
  unitType: z.enum(['sq_meter', 'piece', 'kg']),
  fulfillmentScope: z.enum(['workshop', 'on_site', 'both']),
  washerRate: workerRate,
  packagerRate: workerRate,
  onSiteWasherRate: workerRate,
  /** BUYUM nomi («Gilam») — mijoz ko'radi; bo'sh — xizmat nomidan taxmin. */
  itemName: z.string().max(60, '60 belgidan oshmasin').optional(),
  /** Buyum turi — Kabinetdagi rasm. */
  itemKind: z.enum(['carpet', 'quilt', 'curtain', 'sofa', 'other']).optional(),
  /** Boshqa tillardagi matn; bo'sh — o'zbekchasi (kirill o'zi o'giriladi). */
  nameRu: z.string().max(255).optional(),
  itemNameRu: z.string().max(60).optional(),
  descriptionRu: z.string().max(500).optional(),
  nameEn: z.string().max(255).optional(),
  itemNameEn: z.string().max(60).optional(),
  descriptionEn: z.string().max(500).optional(),
  /** Mijozga tavsif — bot AI shundan aytadi; bo'sh — tavsif yo'q. */
  description: z
    .string()
    .max(500, "Tavsif 500 belgidan oshmasin")
    .optional(),
};

export const createServiceSchema = z.object(serviceFields);

export const updateServiceSchema = z.object({
  ...serviceFields,
  isActive: z.enum(['true', 'false']),
});

export type CreateServiceFormData = z.infer<typeof createServiceSchema>;
export type UpdateServiceFormData = z.infer<typeof updateServiceSchema>;

export const UNIT_TYPE_OPTIONS = [
  { value: 'sq_meter', label: 'm²' },
  { value: 'piece', label: 'dona' },
  { value: 'kg', label: 'kg' },
] as const;

export const FULFILLMENT_SCOPE_OPTIONS = [
  { value: 'both', labelKey: 'servicesPage.scopes.both' },
  { value: 'workshop', labelKey: 'servicesPage.scopes.workshop' },
  { value: 'on_site', labelKey: 'servicesPage.scopes.on_site' },
] as const;

export const ITEM_KIND_OPTIONS = ['carpet', 'quilt', 'curtain', 'sofa', 'other'] as const;
