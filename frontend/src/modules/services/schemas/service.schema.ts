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
  /** Turi («2 kishilik») — bir buyumning turlari mijozga bitta kartada. */
  variantName: z.string().max(60, '60 belgidan oshmasin').optional(),
  /** Qo'shimcha xizmatlar («Solib berish») — faqat sexda. */
  addons: z
    .array(
      z.object({
        id: z.string().optional(),
        name: requiredString('Nomini kiriting').max(60, '60 belgidan oshmasin'),
        price: z
          .string()
          .min(1, 'Narxini kiriting')
          .refine(isNonNegativeNumber, { message: "Narx manfiy bo'lishi mumkin emas" }),
        leg: z.enum(['pickup', 'delivery']),
      }),
    )
    .optional(),
  /** Buyum turi — Kabinetdagi rasm. */
  itemKind: z.enum(['carpet', 'quilt', 'curtain', 'sofa', 'other']).optional(),
  /** Boshqa tillardagi matn; bo'sh — o'zbekchasi (kirill o'zi o'giriladi). */
  nameRu: z.string().max(255).optional(),
  itemNameRu: z.string().max(60).optional(),
  variantNameRu: z.string().max(60).optional(),
  descriptionRu: z.string().max(500).optional(),
  nameEn: z.string().max(255).optional(),
  itemNameEn: z.string().max(60).optional(),
  variantNameEn: z.string().max(60).optional(),
  descriptionEn: z.string().max(500).optional(),
  /** Mijozga tavsif — bot AI shundan aytadi; bo'sh — tavsif yo'q. */
  description: z
    .string()
    .max(500, "Tavsif 500 belgidan oshmasin")
    .optional(),
};

/** Turlar buyum nomi bo'yicha yig'iladi — nomsiz tur alohida kartada qolardi. */
const variantNeedsItem = {
  check: (v: { itemName?: string; variantName?: string }) => !v.variantName?.trim() || !!v.itemName?.trim(),
  error: { message: 'Turi kiritilsa, buyum nomi ham kerak', path: ['itemName'] },
};

export const createServiceSchema = z
  .object(serviceFields)
  .refine(variantNeedsItem.check, variantNeedsItem.error);

export const updateServiceSchema = z
  .object({
    ...serviceFields,
    isActive: z.enum(['true', 'false']),
  })
  .refine(variantNeedsItem.check, variantNeedsItem.error);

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
