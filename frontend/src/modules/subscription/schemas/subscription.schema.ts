import { z } from 'zod';

export const subscriptionPaymentMethodSchema = z.enum([
  'cash',
  'card',
  'bank_transfer',
  'payme',
  'click',
  'other',
]);

/**
 * Uzaytirish: odatda oylar bilan, ba'zan kelishuv bo'yicha aniq sana bilan.
 * Ikkalasi bitta formada — rejim tanlanadi, kerakmas maydon tekshirilmaydi.
 */
export const periodUnitSchema = z.enum(['day', 'month']);
export type PeriodUnit = z.infer<typeof periodUnitSchema>;

export const renewSubscriptionSchema = z
  .object({
    mode: z.enum(['period', 'date']),
    unit: periodUnitSchema,
    count: z.string(),
    expiresAt: z.string(),
    amount: z
      .string()
      .refine((v) => v !== '' && Number(v) >= 0, {
        message: "Summani kiriting",
      }),
    method: subscriptionPaymentMethodSchema,
    note: z.string(),
  })
  .refine((data) => data.mode !== 'date' || Boolean(data.expiresAt), {
    message: 'Tugash sanasini tanlang',
    path: ['expiresAt'],
  })
  .refine((data) => data.mode !== 'period' || Number(data.count) >= 1, {
    message: 'Davrni tanlang',
    path: ['count'],
  });

export type RenewSubscriptionFormData = z.infer<typeof renewSubscriptionSchema>;

/** To'lov yozuvini tuzatish formasi (davr tahrirlanmaydi). */
export const editInvoiceSchema = z.object({
  amount: z
    .string()
    .refine((v) => v !== '' && Number(v) >= 0, { message: 'Summani kiriting' }),
  method: subscriptionPaymentMethodSchema,
  paidAt: z.string(),
  note: z.string(),
});

export type EditInvoiceFormData = z.infer<typeof editInvoiceSchema>;

/**
 * Kelishuv shartlari: oylik narx, imtiyozli muhlat va izoh.
 * Bo'sh qoldirilgan maydon = «kelishilmagan» (platforma defaulti ishlaydi),
 * shuning uchun nol emas, bo'sh satr saqlanadi.
 */
export const billingSettingsSchema = z.object({
  monthlyFee: z
    .string()
    .refine((v) => v.trim() === "" || Number(v) >= 0, {
      message: "Summa manfiy bo'lmasin",
    }),
  graceDays: z
    .string()
    .refine(
      (v) =>
        v.trim() === "" ||
        (Number.isInteger(Number(v)) && Number(v) >= 0 && Number(v) <= 90),
      { message: "Imtiyozli muhlat 0–90 kun oralig'ida bo'lsin" },
    ),
  billingNote: z.string().max(500, { message: 'Izoh juda uzun' }),
});

export type BillingSettingsFormData = z.infer<typeof billingSettingsSchema>;

export interface UpdateSubscriptionPayload {
  unlimited?: boolean;
  expiresAt?: string;
  graceDays?: number | null;
  monthlyFee?: number | null;
  billingNote?: string;
}

/**
 * Uzaytirish tugmalari. Kun va oy alohida: amalda «yarim oy», «bir hafta»,
 * «10 kun» kabi kelishuvlar uchraydi va ularni oyga aylantirib bo'lmaydi.
 */
export interface PeriodPreset {
  unit: PeriodUnit;
  count: number;
}

export const RENEW_DAY_PRESETS: PeriodPreset[] = [
  { unit: 'day', count: 1 },
  { unit: 'day', count: 3 },
  { unit: 'day', count: 7 },
  { unit: 'day', count: 10 },
  { unit: 'day', count: 15 },
];

export const RENEW_MONTH_PRESETS: PeriodPreset[] = [
  { unit: 'month', count: 1 },
  { unit: 'month', count: 3 },
  { unit: 'month', count: 6 },
  { unit: 'month', count: 12 },
];

/** Yangi korxona ochilganda beriladigan sinov muddati variantlari (kun). */
export const TRIAL_DAY_OPTIONS = [1, 3, 7, 10, 14, 15, 30] as const;
