import type { z } from 'zod';
import { isNonNegativeNumber } from '@/lib/number-format';

export type DiscountFormFields = {
  discountEnabled: boolean;
  servicePriceEnabled: boolean;
  discountPercent: string;
  discountAmount: string;
  servicePriceOverrides: { serviceId: string; unitPrice: string }[];
};

/** Haqiqiy chegirma (foiz / summa) — kelishilgan narxdan alohida. */
export function validateOrderDiscountFields(
  data: Pick<
    DiscountFormFields,
    'discountEnabled' | 'discountPercent' | 'discountAmount'
  >,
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

  if (percent === 0 && amount === 0) {
    ctx.addIssue({
      code: 'custom',
      message: 'Foiz yoki summa kiriting',
      path: ['discountPercent'],
    });
  }
}

/** Kelishilgan xizmat narxi — chegirmadan mustaqil (pastga ham, yuqoriga ham). */
export function validateServicePriceFields(
  data: Pick<
    DiscountFormFields,
    'servicePriceEnabled' | 'servicePriceOverrides'
  >,
  ctx: z.RefinementCtx,
) {
  if (!data.servicePriceEnabled) return;

  const validRows = data.servicePriceOverrides.filter(
    (row) =>
      row.serviceId && row.unitPrice && isNonNegativeNumber(row.unitPrice),
  );

  data.servicePriceOverrides.forEach((row, index) => {
    if (!row.serviceId && !row.unitPrice) return;
    if (!row.serviceId) {
      ctx.addIssue({
        code: 'custom',
        message: 'Xizmatni tanlang',
        path: ['servicePriceOverrides', index, 'serviceId'],
      });
    }
    if (!row.unitPrice || !isNonNegativeNumber(row.unitPrice)) {
      ctx.addIssue({
        code: 'custom',
        message: 'Narxni kiriting',
        path: ['servicePriceOverrides', index, 'unitPrice'],
      });
    }
  });

  if (!validRows.length) {
    ctx.addIssue({
      code: 'custom',
      message: 'Kamida bitta kelishilgan narx kiriting',
      path: ['servicePriceOverrides'],
    });
  }
}

export function validatePricingAdjustmentFields(
  data: DiscountFormFields,
  ctx: z.RefinementCtx,
) {
  validateOrderDiscountFields(data, ctx);
  validateServicePriceFields(data, ctx);
}
