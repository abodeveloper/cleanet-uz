import { z } from 'zod';
import { isNonNegativeNumber } from '@/lib/number-format';
import { requiredString } from '@/schemas/common';
import { validatePricingAdjustmentFields } from '@/modules/orders/lib/discount-form';
import { orderWaiveNeedsManualType } from '@/modules/payments/utils/waive-type-required';

/** Buyurtma turi — mijozga beriladigan muddat. Shoshilinch bu yerda emas. */
export const ORDER_TYPE_VALUES = ['standard', 'express'] as const;

const servicePriceOverrideSchema = z.object({
  serviceId: z.string(),
  unitPrice: z.string(),
});

/** Shoshilinchda sabab majburiy — jurnalda «nima uchun» qolishi kerak. */
export function validateUrgentReason(
  data: { isUrgent: boolean; urgentReason: string },
  ctx: z.RefinementCtx,
) {
  if (data.isUrgent && !data.urgentReason?.trim()) {
    ctx.addIssue({
      code: 'custom',
      message: 'Shoshilinch buyurtma uchun sabab kiriting',
      path: ['urgentReason'],
    });
  }
}

export const createOrderSchema = z
  .object({
    customerId: requiredString('Mijoz tanlanishi shart'),
    fulfillmentMode: z.enum(['workshop', 'on_site']),
    onSiteWasherId: z.string(),
    pickupMode: z.enum(['driver', 'customer']),
    deliveryMode: z.enum(['driver', 'customer']),
    driverId: z.string(),
    deliveryDriverId: z.string(),
    sameAsPickupDriver: z.boolean(),
    notes: z.string(),
    driverNote: z.string(),
    orderType: z.enum(ORDER_TYPE_VALUES),
    isUrgent: z.boolean(),
    urgentReason: z.string(),
    promisedAt: z.string(),
    discountEnabled: z.boolean(),
    servicePriceEnabled: z.boolean(),
    discountPercent: z.string(),
    discountAmount: z.string(),
    servicePriceOverrides: z.array(servicePriceOverrideSchema),
  })
  .superRefine(validatePricingAdjustmentFields)
  .superRefine(validateUrgentReason);

export type CreateOrderFormData = z.infer<typeof createOrderSchema>;

/**
 * To'lov formasi sxemasi. `autoLimit` — avtomatik kechish chegarasi:
 * undan kichik kechishda tur so'ralmaydi (tizim `threshold` qo'yadi);
 * undan katta kechishda qo'lda tur majburiy.
 *
 * Qator summasi 0 bo'lishi mumkin (qarzga qoldirish) — yuborishda filtrlanadi.
 */
const TENDER_METHODS = ['cash', 'click'] as const;

const tenderLineFormSchema = z.object({
  paymentMethod: z.enum(TENDER_METHODS),
  amount: z
    .string()
    .refine(
      (v) => v.trim() === '' || (isNonNegativeNumber(v) && Number(v) >= 0),
      { message: "To'g'ri summa kiriting" },
    ),
  receiptUrl: z.string().nullish(),
  /** Kartaga o'tkazmada — qaysi karta (Click qatorida). */
  placeId: z.string().nullish(),
});

export const tenderLineSchema = z.object({
  paymentMethod: z.enum(TENDER_METHODS),
  amount: z
    .string()
    .min(1, "Summa kiriting")
    .refine((v) => isNonNegativeNumber(v) && Number(v) > 0, {
      message: "To'g'ri summa kiriting",
    }),
  receiptUrl: z.string().nullish(),
  /** Kartaga o'tkazmada — qaysi karta (Click qatorida). */
  placeId: z.string().nullish(),
});

export type TenderLineData = z.infer<typeof tenderLineFormSchema>;

const manualWaiverTypeSchema = z.enum([
  'uncollectible',
  'goodwill',
  'quality',
  'error',
  'other',
]);

export function makeCompletePaymentSchema(autoLimit = 0) {
  return z
    .object({
      lines: z.array(tenderLineFormSchema),
      debtDueAt: z.string().optional(),
      waiveAmount: z.string().optional(),
      waiveType: manualWaiverTypeSchema.optional(),
      waiveReason: z.string().optional(),
    })
    .superRefine((data, ctx) => {
      const waive = Number(data.waiveAmount) || 0;
      if (orderWaiveNeedsManualType(waive, autoLimit) && !data.waiveType) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['waiveType'],
          message: 'Kechish turi tanlanishi shart',
        });
      }
      if (
        waive > 0.01 &&
        data.waiveType === 'other' &&
        !(data.waiveReason ?? '').trim()
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['waiveReason'],
          message: '«Boshqa» turi uchun izoh kiriting',
        });
      }
      // To'lov usullari takrorlanmasligi kerak (bir usul — bitta qator)
      const methods = data.lines.map((l) => l.paymentMethod);
      if (new Set(methods).size !== methods.length) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['lines'],
          message: "Har bir to'lov usuli faqat bir marta",
        });
      }
      data.lines.forEach((line, index) => {
        const amount = Number(line.amount) || 0;
        if (
          amount > 0.01 &&
          line.paymentMethod !== 'cash' &&
          !line.receiptUrl?.trim()
        ) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ['lines', index, 'receiptUrl'],
            message: 'Click to\'lovi uchun chek majburiy',
          });
        }
      });
    });
}

export const completePaymentSchema = makeCompletePaymentSchema();

export type CompletePaymentFormData = z.infer<
  ReturnType<typeof makeCompletePaymentSchema>
>;

export const pickupLineSchema = z.object({
  serviceId: z.string().min(1, 'Xizmat tanlang'),
  quantity: z.string().min(1, 'Miqdor kiriting'),
  width: z.string().optional(),
  length: z.string().optional(),
});
