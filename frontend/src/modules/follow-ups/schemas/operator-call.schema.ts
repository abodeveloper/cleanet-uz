import { z } from 'zod';
import {
  timeWindowDraftError,
  type TimeWindowDraft,
} from '@/modules/orders/utils/time-window';
import { validateUrgentReason } from '@/modules/orders/schemas/order.schema';
import { validatePricingAdjustmentFields, servicePriceRuleRowSchema } from '@/modules/orders/lib/discount-form';
import { CUSTOMER_SEGMENTS, CUSTOMER_SOURCES } from '@/modules/customers/constants';
import {
  FORM_PIN_SOURCES,
  type FormPinSource,
} from '@/modules/customers/pin-source';
import { optionalPhoneSchema, phoneSchema } from '@/schemas/common';
import { CONTACT_CHANNELS } from '@/modules/follow-ups/contact-channels';
import {
  FOLLOW_UP_DEFER_REASONS,
  OPERATOR_DECLINE_REASONS,
} from '@/modules/follow-ups/operator-call-reasons';

const servicePriceOverrideSchema = servicePriceRuleRowSchema;

export const OPERATOR_CALL_OUTCOMES = ['order', 'follow_up', 'declined'] as const;

export const operatorCallSchema = z
  .object({
    lookupPhone: phoneSchema,
    customerId: z.string(),
    /** Topilgan odamning ismi noma'lum (javobsiz qo'ng'iroqdan saqlangan). */
    customerNameUnknown: z.boolean(),
    /** Aksiya SMS'iga rozilik — operator so'raydi; standartda BELGILANGAN (rahbar qarori). */
    promoSmsConsent: z.boolean(),
    fullName: z.string(),
    phoneNumber2: optionalPhoneSchema,
    address: z.string(),
    addressDetails: z.string(),
    locationLat: z.number().optional(),
    locationLng: z.number().optional(),
    locationSource: z.enum(FORM_PIN_SOURCES).optional(),
    segment: z.enum(CUSTOMER_SEGMENTS).or(z.literal('')),
    /** Standartsiz — tanlanmasa yangi odam saqlanmaydi (`sourceRequired`). */
    source: z.enum(CUSTOMER_SOURCES).or(z.literal('')),
    sourceNote: z.string(),
    /** Qanday bog'landi — standartsiz (`contact-channels.ts`). */
    channel: z.enum(CONTACT_CHANNELS).or(z.literal('')),
    /** Web formada kanal majburiy; mobil formada tanlov hali yo'q. */
    channelRequired: z.boolean(),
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
    /** Kelishilgan vaqt ORALIG'I (`time-window.ts`); `null` — kelishilmagan. */
    pickupWindow: z.custom<TimeWindowDraft | null>(),
    onSiteNote: z.string(),
    onSiteScheduledAt: z.string(),
    orderType: z.enum(['standard', 'express']),
    isUrgent: z.boolean(),
    urgentReason: z.string(),
    promisedAt: z.string(),
    discountEnabled: z.boolean(),
    servicePriceEnabled: z.boolean(),
    discountPercent: z.string(),
    discountAmount: z.string(),
    /** Aksiya promokodi — server tekshiradi (noto'g'ri bo'lsa buyurtma ochilmaydi). */
    promoCode: z.string(),
    servicePriceOverrides: z.array(servicePriceOverrideSchema),
    /** Qo'shimcha xizmatlar (faqat sexda); mobil formada maydon yo'q. */
    serviceAddons: z.array(z.object({ serviceId: z.string(), addonId: z.string() })).optional(),
    /** Mijoz aytgan taxminiy buyumlar (`expected-items.ts`); mobil formada yo'q. */
    expectedItems: z
      .array(z.object({ name: z.string(), kind: z.string().nullish(), count: z.number() }))
      .optional(),
    followUpScheduledAt: z.string(),
    followUpReasonCategory: z.enum(FOLLOW_UP_DEFER_REASONS).or(z.literal('')),
    followUpNotes: z.string(),
    declinedReasonCategory: z.enum(OPERATOR_DECLINE_REASONS).or(z.literal('')),
    declinedNote: z.string(),
    followUpId: z.string(),
  })
  .superRefine((data, ctx) => {
    const isExisting = Boolean(data.customerId);

    if (
      data.outcome === 'order' &&
      data.fulfillmentMode === 'workshop' &&
      data.pickupMode === 'driver' &&
      data.pickupWindow &&
      timeWindowDraftError(data.pickupWindow)
    ) {
      ctx.addIssue({
        code: 'custom',
        message: "Olib kelish vaqti to'liq kiritilmagan",
        path: ['pickupWindow'],
      });
    }

    // Ismsiz odamga buyurtma ochilmaydi — ism yorliq va chekka chiqadi.
    if (
      isExisting &&
      data.customerNameUnknown &&
      data.outcome === 'order' &&
      !data.fullName.trim()
    ) {
      ctx.addIssue({
        code: 'custom',
        message: 'Mijozning ismini kiriting',
        path: ['fullName'],
      });
    }

    if (!isExisting) {
      if (!data.fullName.trim()) {
        ctx.addIssue({
          code: 'custom',
          message: "F.I.Sh kiritilishi shart",
          path: ['fullName'],
        });
      }
      if (!data.source) {
        ctx.addIssue({
          code: 'custom',
          message: "Mijoz bizni qayerdan bilganini tanlang — aytmasa «Bilmayman»",
          path: ['source'],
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

    if (data.channelRequired && !data.channel) {
      ctx.addIssue({
        code: 'custom',
        message: "Mijoz qanday bog'langanini tanlang",
        path: ['channel'],
      });
    }

    if (data.outcome === 'follow_up' && !data.followUpScheduledAt.trim()) {
      ctx.addIssue({
        code: 'custom',
        message: 'Qayta qo\'ng\'iroq vaqti tanlanishi shart',
        path: ['followUpScheduledAt'],
      });
    }

    if (data.outcome === 'follow_up' && !data.followUpReasonCategory) {
      ctx.addIssue({
        code: 'custom',
        message: 'Sabab tanlanishi shart',
        path: ['followUpReasonCategory'],
      });
    }

    if (
      data.outcome === 'follow_up' &&
      data.followUpReasonCategory === 'other' &&
      !data.followUpNotes.trim()
    ) {
      ctx.addIssue({
        code: 'custom',
        message: 'Izoh kiritilishi shart',
        path: ['followUpNotes'],
      });
    }

    if (data.outcome === 'declined' && !data.declinedReasonCategory) {
      ctx.addIssue({
        code: 'custom',
        message: 'Rad etish sababi tanlanishi shart',
        path: ['declinedReasonCategory'],
      });
    }

    if (
      data.outcome === 'declined' &&
      data.declinedReasonCategory === 'other' &&
      !data.declinedNote.trim()
    ) {
      ctx.addIssue({
        code: 'custom',
        message: 'Izoh kiritilishi shart',
        path: ['declinedNote'],
      });
    }

    if (data.outcome === 'order') {
      validatePricingAdjustmentFields(data, ctx);
      validateUrgentReason(data, ctx);
    }
  });

export type OperatorCallFormData = z.infer<typeof operatorCallSchema>;

export const DEFAULT_OPERATOR_CALL_VALUES: OperatorCallFormData = {
  lookupPhone: '',
  customerId: '',
  customerNameUnknown: false,
  promoSmsConsent: true,
  fullName: '',
  phoneNumber2: '',
  address: '',
  addressDetails: '',
  locationLat: undefined as number | undefined,
  locationLng: undefined as number | undefined,
  locationSource: undefined as FormPinSource | undefined,
  segment: '',
  source: '',
  sourceNote: '',
  channel: '',
  channelRequired: false,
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
  pickupWindow: null,
  onSiteNote: '',
  onSiteScheduledAt: '',
  orderType: 'standard',
  isUrgent: false,
  urgentReason: '',
  promisedAt: '',
  discountEnabled: false,
  servicePriceEnabled: false,
  discountPercent: '',
  discountAmount: '',
  promoCode: '',
  servicePriceOverrides: [{ serviceId: '', unitPrice: '' }],
  followUpScheduledAt: '',
  followUpReasonCategory: '',
  followUpNotes: '',
  declinedReasonCategory: '',
  declinedNote: '',
  followUpId: '',
};
