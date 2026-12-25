import type { TimeWindowDraft } from '../utils/time-window';
import { z } from 'zod';
import {
  ORDER_TYPE_VALUES,
} from '@/modules/orders/schemas/order.schema';
import { isNonNegativeNumber } from '@/lib/number-format';
import { validatePricingAdjustmentFields, servicePriceRuleRowSchema } from '@/modules/orders/lib/discount-form';

const servicePriceOverrideSchema = servicePriceRuleRowSchema;

/** Buyum o'lchami / birlik narxi tuzatish — nuqson va javon boshqa forma. */
export const correctOrderItemSchema = z
  .object({
    width: z.string(),
    length: z.string(),
    quantity: z.string(),
    unitPrice: z.string(),
    note: z.string(),
  })
  .superRefine((data, ctx) => {
    const hasMeasure =
      (data.width && isNonNegativeNumber(data.width)) ||
      (data.length && isNonNegativeNumber(data.length));
    const hasQuantity = data.quantity && isNonNegativeNumber(data.quantity);
    const hasPrice = data.unitPrice && isNonNegativeNumber(data.unitPrice);

    if (!hasMeasure && !hasQuantity && !hasPrice) {
      ctx.addIssue({
        code: 'custom',
        message: "Kamida bitta maydonni o'zgartiring",
        path: ['width'],
      });
    }

    if (data.unitPrice && !isNonNegativeNumber(data.unitPrice)) {
      ctx.addIssue({
        code: 'custom',
        message: "To'g'ri narx kiriting",
        path: ['unitPrice'],
      });
    }
  });

export type CorrectOrderItemFormData = z.infer<typeof correctOrderItemSchema>;

export const correctOrderItemDefectSchema = z.object({
  defectNote: z.string(),
  defectPhotos: z.array(z.string()),
});

export type CorrectOrderItemDefectFormData = z.infer<
  typeof correctOrderItemDefectSchema
>;

export const correctOrderItemRackSchema = z.object({
  rackNumber: z.string(),
});

export type CorrectOrderItemRackFormData = z.infer<
  typeof correctOrderItemRackSchema
>;

export const updateOrderAdminSchema = z
  .object({
    notes: z.string(),
    driverNote: z.string(),
    deliveryNotes: z.string(),
    orderType: z.enum(ORDER_TYPE_VALUES),
    promisedAt: z.string(),
    /**
     * Joyida yuvishda «Muddat» bo'limi shu maydonni tahrirlaydi: u yerda
     * tur ham, mustaqil va'da sanasi ham yo'q — mijoz bilan kelishilgan
     * yagona vaqt tashrif, muddat esa uning ko'zgusi.
     */
    onSiteScheduledAt: z.string(),
    /** Sexda: olib kelish uchun kelishilgan ORALIQ (`time-window.ts`). */
    pickupWindow: z.custom<TimeWindowDraft | null>(),
    discountEnabled: z.boolean(),
    servicePriceEnabled: z.boolean(),
    discountPercent: z.string(),
    discountAmount: z.string(),
    servicePriceOverrides: z.array(servicePriceOverrideSchema),
    expectedItems: z
      .array(z.object({ name: z.string(), kind: z.string().nullish(), count: z.number() }))
      .optional(),
    serviceAddons: z.array(z.object({ serviceId: z.string(), addonId: z.string() })).optional(),
  })
  .superRefine(validatePricingAdjustmentFields);

export type UpdateOrderAdminFormData = z.infer<typeof updateOrderAdminSchema>;

/** Admin tahriri qisman yuboriladi — bo‘limlar bir-birini o‘chirib yubormasin. */
export type UpdateOrderAdminPayload = Partial<UpdateOrderAdminFormData>;

/** Shoshilinch bayrog'i — alohida amal, alohida ruxsat (order_mark_urgent). */
export const setOrderUrgentSchema = z
  .object({
    isUrgent: z.boolean(),
    reason: z.string(),
  })
  .superRefine((data, ctx) => {
    if (data.isUrgent && !data.reason?.trim()) {
      ctx.addIssue({
        code: 'custom',
        message: 'Shoshilinch buyurtma uchun sabab kiriting',
        path: ['reason'],
      });
    }
  });

export type SetOrderUrgentFormData = z.infer<typeof setOrderUrgentSchema>;
