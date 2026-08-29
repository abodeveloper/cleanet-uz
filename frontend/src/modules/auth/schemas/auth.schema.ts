import { z } from 'zod';
import { phoneSchema, passwordSchema, requiredString } from '@/schemas/common';

export const loginSchema = z.object({
  phone: phoneSchema,
  password: requiredString('Parol kiritilishi shart'),
});

export type LoginFormData = z.infer<typeof loginSchema>;

export const profileSchema = z.object({
  fullName: requiredString("To'liq ism kiritilishi shart"),
  phone: phoneSchema,
});

export type ProfileFormData = z.infer<typeof profileSchema>;

export const passwordChangeSchema = z
  .object({
    currentPassword: requiredString('Joriy parol kiritilishi shart'),
    newPassword: passwordSchema,
    confirmPassword: requiredString('Parolni tasdiqlang'),
  })
  .refine((data) => data.newPassword === data.confirmPassword, {
    message: 'Parollar mos kelmaydi',
    path: ['confirmPassword'],
  });

export type PasswordChangeFormData = z.infer<typeof passwordChangeSchema>;

const nonNegativeMoney = (message: string) =>
  z.string().refine(
    (val) => {
      if (!val) return true;
      const n = Number(val);
      return Number.isFinite(n) && n >= 0;
    },
    { message },
  );

const actionRoleGrantSchema = z.object({
  role: z.enum(['packager', 'washer']),
  enabled: z.boolean(),
  scope: z.enum(['all', 'selected']),
  userIds: z.array(z.string()),
});

const actionPermissionSchema = z.object({
  grants: z.array(actionRoleGrantSchema),
});

export const companySettingsSchema = z
  .object({
    name: requiredString('Korxona nomi kiritilishi shart'),
    phone: z
      .string()
      .refine((val) => !val || phoneSchema.safeParse(val).success, {
        message: "Telefon +998XXXXXXXXX formatida bo'lishi kerak",
      }),
    customerPhone: z
      .string()
      .refine((val) => !val || phoneSchema.safeParse(val).success, {
        message: "Telefon +998XXXXXXXXX formatida bo'lishi kerak",
      }),
    address: z.string().max(500).optional(),
    waiverMaxAmount: nonNegativeMoney("To'g'ri summa kiriting"),
    waiverCommentThreshold: nonNegativeMoney("To'g'ri summa kiriting"),
    qualityCallEnabled: z.boolean(),
    /** Sexga qabul — rollar va ixtiyoriy tanlangan xodimlar. */
    intakePermissions: actionPermissionSchema,
    /** Omborga joylashtirish — rollar va ixtiyoriy tanlangan xodimlar. */
    warehousePermissions: actionPermissionSchema,
    /** «Jismoniy joy» maydonlarining rejimi. */
    fieldRules: z.object({
      intake_location: z.enum(['off', 'optional', 'required']),
      drying_location: z.enum(['off', 'optional', 'required']),
      packaging_rack: z.enum(['off', 'optional', 'required']),
      warehouse_location: z.enum(['off', 'optional', 'required']),
    }),
    /** Buyurtma tarixi saqlash muddati. Bo'sh yoki 0 = cheksiz. */
    orderHistoryRetentionDays: z.string().refine(
      (val) => {
        if (!val.trim()) return true;
        const n = Number(val);
        return Number.isInteger(n) && n >= 0 && n <= 3650;
      },
      { message: '0–3650 kun oralig‘ida butun son kiriting (0 — cheksiz)' },
    ),
    auditRetentionDays: z
      .string()
      .refine(
        (val) => {
          const n = Number(val);
          return Number.isInteger(n) && n >= 30 && n <= 3650;
        },
        { message: '30–3650 kun oralig‘ida butun son kiriting' },
      ),
    telegramBotUsername: z.string().optional(),
    telegramBotDescription: z
      .string()
      .max(512, 'Description 512 belgidan oshmasligi kerak')
      .optional(),
    telegramBotToken: z.string().optional(),
    telegramWebhookSecret: z.string().optional(),
  })
  .refine(
    (data) =>
      (Number(data.waiverCommentThreshold) || 0) <=
      (Number(data.waiverMaxAmount) || 0),
    {
      message: 'Izohsiz kechish chegarasi maksimal summadan oshmasligi kerak',
      path: ['waiverCommentThreshold'],
    },
  );

export type CompanySettingsFormData = z.infer<typeof companySettingsSchema>;
