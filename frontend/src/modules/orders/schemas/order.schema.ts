import { z } from 'zod';
import { isNonNegativeNumber } from '@/lib/number-format';
import { requiredString } from '@/schemas/common';

const servicePriceOverrideSchema = z.object({
  serviceId: z.string(),
  unitPrice: z.string(),
});

function validateDiscountFields(
  data: {
    discountEnabled: boolean;
    discountPercent: string;
    discountAmount: string;
    servicePriceOverrides: { serviceId: string; unitPrice: string }[];
  },
  ctx: z.RefinementCtx,
) {
  if (!data.discountEnabled) return;

  const percent =
    data.discountPercent && isNonNegativeNumber(data.discountPercent)
      ? Number(data.discountPercent)
      : 0;
  const amount =
    data.discountAmount && isNonNegativeNumber(data.discountAmount)
      ? Number(data.discountAmount)
      : 0;
  const validServiceRows = data.servicePriceOverrides.filter(
    (row) => row.serviceId && row.unitPrice && isNonNegativeNumber(row.unitPrice),
  );

  if (data.discountPercent && !isNonNegativeNumber(data.discountPercent)) {
    ctx.addIssue({
      code: 'custom',
      message: 'Foizni kiriting',
      path: ['discountPercent'],
    });
  } else if (percent > 100) {
    ctx.addIssue({
      code: 'custom',
      message: 'Foiz 100 dan oshmasligi kerak',
      path: ['discountPercent'],
    });
  }

  if (data.discountAmount && !isNonNegativeNumber(data.discountAmount)) {
    ctx.addIssue({
      code: 'custom',
      message: 'Chegirma summasini kiriting',
      path: ['discountAmount'],
    });
  }

  if (percent === 0 && amount === 0 && !validServiceRows.length) {
    ctx.addIssue({
      code: 'custom',
      message: 'Kamida bitta chegirma turini kiriting',
      path: ['discountPercent'],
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
    priority: z.enum(['normal', 'express']),
    priorityReason: z.string(),
    promisedAt: z.string(),
    discountEnabled: z.boolean(),
    discountPercent: z.string(),
    discountAmount: z.string(),
    servicePriceOverrides: z.array(servicePriceOverrideSchema),
  })
  .superRefine(validateDiscountFields);

export type CreateOrderFormData = z.infer<typeof createOrderSchema>;

/**
 * To'lov formasi sxemasi. `commentThreshold` — korxonaning izohsiz kechish
 * chegarasi; undan katta summa kechilsa izoh majburiy bo'ladi.
 *
 * Qator summasi 0 bo'lishi mumkin (qarzga qoldirish) — yuborishda filtrlanadi.
 */
const tenderLineFormSchema = z.object({
  paymentMethod: z.enum(['cash', 'click', 'terminal']),
  amount: z
    .string()
    .refine(
      (v) => v.trim() === '' || (isNonNegativeNumber(v) && Number(v) >= 0),
      { message: "To'g'ri summa kiriting" },
    ),
  receiptUrl: z.string().nullish(),
});

export const tenderLineSchema = z.object({
  paymentMethod: z.enum(['cash', 'click', 'terminal']),
  amount: z
    .string()
    .min(1, "Summa kiriting")
    .refine((v) => isNonNegativeNumber(v) && Number(v) > 0, {
      message: "To'g'ri summa kiriting",
    }),
  receiptUrl: z.string().nullish(),
});

export type TenderLineData = z.infer<typeof tenderLineFormSchema>;

export function makeCompletePaymentSchema(commentThreshold = 0) {
  return z
    .object({
      // Aralash to'lov: usullar bo'yicha qatorlar. Bo'sh / 0 = to'lovsiz (qarzga).
      lines: z.array(tenderLineFormSchema),
      debtDueAt: z.string().optional(),
      waiveAmount: z.string().optional(),
      waiveReason: z.string().optional(),
    })
    .superRefine((data, ctx) => {
      const waive = Number(data.waiveAmount) || 0;
      if (waive > commentThreshold + 0.01 && !(data.waiveReason ?? '').trim()) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['waiveReason'],
          message: 'Kechish uchun izoh kiriting',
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
