import { z } from 'zod';
import { isNonNegativeNumber } from '@/lib/number-format';
import { CUSTOMER_SEGMENTS, CUSTOMER_SOURCES } from '@/modules/customers/constants';
import { optionalPhoneSchema, phoneSchema } from '@/schemas/common';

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

export const OPERATOR_CALL_OUTCOMES = ['order', 'follow_up', 'declined'] as const;

export const operatorCallSchema = z
  .object({
    lookupPhone: phoneSchema,
    customerId: z.string(),
    fullName: z.string(),
    phoneNumber2: optionalPhoneSchema,
    address: z.string(),
    locationLat: z.number().optional(),
    locationLng: z.number().optional(),
    segment: z.enum(CUSTOMER_SEGMENTS),
    source: z.enum(CUSTOMER_SOURCES),
    sourceNote: z.string(),
    outcome: z.enum(OPERATOR_CALL_OUTCOMES),
    fulfillmentMode: z.enum(['workshop', 'on_site']),
    onSiteWasherId: z.string(),
    pickupMode: z.enum(['driver', 'customer']),
    deliveryMode: z.enum(['driver', 'customer']),
    driverId: z.string(),
    deliveryDriverId: z.string(),
    sameAsPickupDriver: z.boolean(),
    notes: z.string(),
    driverNote: z.string(),
    pickupScheduledAt: z.string(),
    onSiteNote: z.string(),
    onSiteScheduledAt: z.string(),
    priority: z.enum(['normal', 'express']),
    priorityReason: z.string(),
    promisedAt: z.string(),
    discountEnabled: z.boolean(),
    discountPercent: z.string(),
    discountAmount: z.string(),
    servicePriceOverrides: z.array(servicePriceOverrideSchema),
    followUpScheduledAt: z.string(),
    followUpNotes: z.string(),
    declinedNote: z.string(),
    followUpId: z.string(),
  })
  .superRefine((data, ctx) => {
    const isExisting = Boolean(data.customerId);

    if (!isExisting) {
      if (!data.fullName.trim()) {
        ctx.addIssue({
          code: 'custom',
          message: "F.I.Sh kiritilishi shart",
          path: ['fullName'],
        });
      }
      if (data.source === 'manual' && !data.sourceNote.trim()) {
        ctx.addIssue({
          code: 'custom',
          message: "Qo'lda manba tanlanganda izoh kiritilishi shart",
          path: ['sourceNote'],
        });
      }
    }

    if (data.outcome === 'follow_up' && !data.followUpScheduledAt.trim()) {
      ctx.addIssue({
        code: 'custom',
        message: 'Qayta qo\'ng\'iroq vaqti tanlanishi shart',
        path: ['followUpScheduledAt'],
      });
    }

    if (data.outcome === 'order') {
      validateDiscountFields(data, ctx);
    }
  });

export type OperatorCallFormData = z.infer<typeof operatorCallSchema>;

export const DEFAULT_OPERATOR_CALL_VALUES: OperatorCallFormData = {
  lookupPhone: '',
  customerId: '',
  fullName: '',
  phoneNumber2: '',
  address: '',
  locationLat: undefined as number | undefined,
  locationLng: undefined as number | undefined,
  segment: 'narx',
  source: 'instagram',
  sourceNote: '',
  outcome: 'order',
  fulfillmentMode: 'workshop',
  onSiteWasherId: '',
  pickupMode: 'driver',
  deliveryMode: 'driver',
  driverId: '',
  deliveryDriverId: '',
  sameAsPickupDriver: true,
  notes: '',
  driverNote: '',
  pickupScheduledAt: '',
  onSiteNote: '',
  onSiteScheduledAt: '',
  priority: 'normal',
  priorityReason: '',
  promisedAt: '',
  discountEnabled: false,
  discountPercent: '',
  discountAmount: '',
  servicePriceOverrides: [{ serviceId: '', unitPrice: '' }],
  followUpScheduledAt: '',
  followUpNotes: '',
  declinedNote: '',
  followUpId: '',
};
