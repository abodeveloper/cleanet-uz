import { z } from 'zod';
import { passwordSchema, phoneSchema, requiredString } from '@/schemas/common';

export const subscriptionStatusSchema = z.enum([
  'trial',
  'active',
  'suspended',
  'cancelled',
]);

export type SubscriptionStatus = z.infer<typeof subscriptionStatusSchema>;

export const createCompanySchema = z.object({
  name: requiredString('Korxona nomi kiritilishi shart'),
  phone: z
    .string()
    .refine((val) => !val || phoneSchema.safeParse(val).success, {
      message: "Telefon +998XXXXXXXXX formatida bo'lishi kerak",
    }),
  // Sinov muddati kun bilan — «14 kun» hammaga to'g'ri kelmaydi.
  trialDays: z.string(),
  // Demo korxona keyin ma'lumotlari bilan darrov o'chiriladi.
  isDemo: z.boolean(),
  adminFullName: z.string(),
  adminPhone: phoneSchema,
  adminPassword: z.union([z.literal(''), passwordSchema]),
});

export type CreateCompanyFormData = z.infer<typeof createCompanySchema>;

export const SUBSCRIPTION_STATUS_LABELS: Record<SubscriptionStatus, string> = {
  trial: 'Sinov',
  active: 'Faol',
  suspended: "To'xtatilgan",
  cancelled: 'Bekor qilingan',
};

export const SUBSCRIPTION_STATUS_OPTIONS = Object.entries(
  SUBSCRIPTION_STATUS_LABELS,
).map(([value, label]) => ({ value, label }));

/**
 * Korxonaga rahbar tayinlash (platforma).
 * Parol bo'sh qoldirilsa server vaqtinchalik parol yaratadi va bir marta
 * qaytaradi — shuning uchun bu yerda majburiy emas.
 */
export const companyAdminSchema = z.object({
  phone: phoneSchema,
  fullName: z.string(),
  password: z.union([z.literal(''), passwordSchema]),
});

export type CompanyAdminFormData = z.infer<typeof companyAdminSchema>;

/** Super admin faqat platforma darajasidagi rekvizitlarni tuzatadi (nom, asosiy telefon). */
export const editCompanySchema = z.object({
  name: requiredString('Korxona nomi kiritilishi shart'),
  phone: z.string().refine((v) => !v || phoneSchema.safeParse(v).success, {
    message: "Telefon +998XXXXXXXXX formatida bo'lishi kerak",
  }),
});

export type EditCompanyFormData = z.infer<typeof editCompanySchema>;
