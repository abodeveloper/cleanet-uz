import { ADDON_LEGS } from '../utils/service-addons';
import { z } from 'zod';
import { isNonNegativeNumber, isPositiveNumber } from '@/lib/number-format';
import { requiredString } from '@/schemas/common';

/** Rasm turlari — serverdagi `SERVICE_ITEM_KINDS` bilan bir (guard: `template-kinds.spec.ts`). */
export const ITEM_KIND_OPTIONS = [
  'carpet',
  'quilt',
  'curtain',
  'sofa',
  'pillow',
  'blanket',
  'mattress',
  'car_seat',
  'toy',
  'other',
] as const;

/** Ishchi tarifi — bo'sh qoldirilsa umumiy tarif ishlaydi. */
const workerRate = z
  .string()
  .optional()
  .refine((v) => !v || isNonNegativeNumber(v), {
    message: "Tarif manfiy bo'lishi mumkin emas",
  });

const serviceFields = {
  /** Hisobotdagi nomi; bo'sh — server kategoriya va turidan tuzadi. */
  name: z.string().max(255).optional(),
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
  /** Turi («Qalin») — bir buyumning turlari mijozga bitta kartada. */
  typeName: z.string().max(60, '60 belgidan oshmasin').optional(),
  /** O'lchami («2 kishilik»); to'liq nomni server tuzadi. */
  sizeName: z.string().max(60, '60 belgidan oshmasin').optional(),
  /** Qo'shimcha xizmatlar («Solib berish») — faqat sexda. */
  addons: z
    .array(
      z
        .object({
          id: z.string().optional(),
          name: requiredString('Nomini kiriting').max(60, '60 belgidan oshmasin'),
          price: z.string(),
          leg: z.enum(ADDON_LEGS),
          always: z.enum(['yes', 'usual', 'no']),
          /** Narx nimaga: xizmat birligiga yoki buyumning donasiga. */
          per: z.enum(['unit', 'piece']),
          pay: workerRate,
        })
        .superRefine((a, ctx) => {
          // Doim qilinadigan ishning alohida narxi yo'q — maydon ham ko'rinmaydi.
          if (a.always === 'yes' || (a.price && isNonNegativeNumber(a.price))) return;
          ctx.addIssue({ code: 'custom', path: ['price'], message: 'Narxini kiriting' });
        }),
    )
    .optional(),
  /** Buyum turi — Kabinetdagi rasm. */
  itemKind: z.enum(ITEM_KIND_OPTIONS).optional(),
  /** Boshqa tillardagi matn; bo'sh — o'zbekchasi (kirill o'zi o'giriladi). */
  nameRu: z.string().max(255).optional(),
  itemNameRu: z.string().max(60).optional(),
  sizeNameRu: z.string().max(60).optional(),
  typeNameRu: z.string().max(60).optional(),
  descriptionRu: z.string().max(500).optional(),
  nameEn: z.string().max(255).optional(),
  itemNameEn: z.string().max(60).optional(),
  sizeNameEn: z.string().max(60).optional(),
  typeNameEn: z.string().max(60).optional(),
  descriptionEn: z.string().max(500).optional(),
  /** Mijozga tavsif — bot AI shundan aytadi; bo'sh — tavsif yo'q. */
  description: z
    .string()
    .max(500, "Tavsif 500 belgidan oshmasin")
    .optional(),
};

export const createServiceSchema = z.object(serviceFields);

/** Kategoriyaning umumiy qismi — hamma turiga birdan. */
export const serviceCategorySchema = z.object({
  itemName: requiredString('Kategoriya nomini kiriting').max(60, '60 belgidan oshmasin'),
  itemKind: serviceFields.itemKind,
  itemNameRu: serviceFields.itemNameRu,
  itemNameEn: serviceFields.itemNameEn,
  addons: serviceFields.addons,
  /** Bo'sh — bo'limsiz; maydon yo'q — tegilmaydi. */
  washLineId: z.string().optional(),
  /** Odatda qancha vaqtda quriydi — soat va daqiqa; ikkalasi bo'sh — eslatma yo'q. */
  dryHours: z.string().regex(/^\d{0,2}$/, 'Soat — 0–72').optional(),
  dryMinutes: z.string().regex(/^\d{0,2}$/, 'Daqiqa — 0–59').optional(),
});
export type ServiceCategoryFormData = z.infer<typeof serviceCategorySchema>;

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

