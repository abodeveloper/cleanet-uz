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

export const companySettingsSchema = z
  .object({
    name: requiredString('Korxona nomi kiritilishi shart'),
    phone: z
      .string()
      .refine((val) => !val || phoneSchema.safeParse(val).success, {
        message: "Telefon +998XXXXXXXXX formatida bo'lishi kerak",
      }),
    // Kechib yuborish (write-off) sozlamalari
    waiverMaxAmount: nonNegativeMoney("To'g'ri summa kiriting"),
    waiverCommentThreshold: nonNegativeMoney("To'g'ri summa kiriting"),
    // Yetkazishdan keyingi sifat baholash qo'ng'irog'i
    qualityCallEnabled: z.boolean(),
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
