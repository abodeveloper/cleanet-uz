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
  subscriptionStatus: subscriptionStatusSchema,
  adminFullName: z.string(),
  adminPhone: phoneSchema,
  adminPassword: z.union([z.literal(''), passwordSchema]),
});

export type CreateCompanyFormData = z.infer<typeof createCompanySchema>;

export const updateCompanyStatusSchema = z.object({
  subscriptionStatus: subscriptionStatusSchema,
});

export type UpdateCompanyStatusFormData = z.infer<typeof updateCompanyStatusSchema>;

export const SUBSCRIPTION_STATUS_LABELS: Record<SubscriptionStatus, string> = {
  trial: 'Sinov',
  active: 'Faol',
  suspended: "To'xtatilgan",
  cancelled: 'Bekor qilingan',
};

export const SUBSCRIPTION_STATUS_OPTIONS = Object.entries(
  SUBSCRIPTION_STATUS_LABELS,
).map(([value, label]) => ({ value, label }));
