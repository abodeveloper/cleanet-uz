import { z } from 'zod';
import { isNonNegativeNumber } from '@/lib/number-format';

const servicePriceOverrideSchema = z.object({
  serviceId: z.string(),
  unitPrice: z.string(),
});

export const correctOrderItemSchema = z
  .object({
    width: z.string(),
    length: z.string(),
    quantity: z.string(),
    unitPrice: z.string(),
    rackNumber: z.string(),
    note: z.string(),
  })
  .superRefine((data, ctx) => {
    const hasMeasure =
      (data.width && isNonNegativeNumber(data.width)) ||
      (data.length && isNonNegativeNumber(data.length));
    const hasQuantity = data.quantity && isNonNegativeNumber(data.quantity);
    const hasPrice = data.unitPrice && isNonNegativeNumber(data.unitPrice);
    const hasRack = data.rackNumber.trim().length > 0;

    if (!hasMeasure && !hasQuantity && !hasPrice && !hasRack) {
      ctx.addIssue({
        code: 'custom',
        message: 'Kamida bitta maydonni o\'zgartiring',
        path: ['width'],
      });
    }

    if (data.unitPrice && !isNonNegativeNumber(data.unitPrice)) {
      ctx.addIssue({
        code: 'custom',
        message: 'To\'g\'ri narx kiriting',
        path: ['unitPrice'],
      });
    }
  });

export type CorrectOrderItemFormData = z.infer<typeof correctOrderItemSchema>;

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

export const updateOrderAdminSchema = z
  .object({
    notes: z.string(),
    driverNote: z.string(),
    deliveryNotes: z.string(),
    priority: z.enum(['normal', 'express']),
    discountEnabled: z.boolean(),
    discountPercent: z.string(),
    discountAmount: z.string(),
    servicePriceOverrides: z.array(servicePriceOverrideSchema),
  })
  .superRefine(validateDiscountFields);

export type UpdateOrderAdminFormData = z.infer<typeof updateOrderAdminSchema>;
