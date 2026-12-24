import { z } from 'zod';
import { optionalPhoneSchema, phoneSchema, requiredString } from '@/schemas/common';
import { CUSTOMER_SEGMENTS, CUSTOMER_SOURCES } from '../constants';
import { FORM_PIN_SOURCES } from '../pin-source';

const customerFields = {
  fullName: requiredString("F.I.Sh kiritilishi shart"),
  phoneNumber: phoneSchema,
  phoneNumber2: optionalPhoneSchema,
  address: z.string(),
  addressDetails: z.string(),
  locationLat: z.number().optional(),
  locationLng: z.number().optional(),
  locationSource: z.enum(FORM_PIN_SOURCES).optional(),
  segment: z.enum(CUSTOMER_SEGMENTS).or(z.literal('')),
  source: z.enum(CUSTOMER_SOURCES).or(z.literal('')),
  sourceNote: z.string(),
};

const withSourceValidation = <T extends z.ZodObject<typeof customerFields>>(schema: T) =>
  schema.superRefine((data, ctx) => {
    if (!data.source) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['source'],
        message: "Mijoz bizni qayerdan bilganini tanlang — aytmasa «Bilmayman»",
      });
    }
    if (data.source === 'manual' && !data.sourceNote.trim()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['sourceNote'],
        message: "Qo'lda manba tanlanganda izoh kiritilishi shart",
      });
    }
  });

export const createCustomerSchema = withSourceValidation(z.object(customerFields));

export const updateCustomerSchema = withSourceValidation(z.object(customerFields));

export type CreateCustomerFormData = z.infer<typeof createCustomerSchema>;
export type UpdateCustomerFormData = z.infer<typeof updateCustomerSchema>;
