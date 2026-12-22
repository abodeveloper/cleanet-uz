import { z } from 'zod';
import type { TranslationParams } from '@/i18n';

type T = (key: string, params?: TranslationParams) => string;

export const PASSWORD_MIN = 6;

/*
 * `modules/auth` dagi `loginSchema` xato matnini faqat o'zbekcha beradi, kirish
 * sahifasida esa til kirishdan OLDIN tanlanadi — ruscha forma ostida o'zbekcha
 * xato chiqardi. Shuning uchun matn shu yerda `t` bilan quriladi.
 */
const phone = (t: T) => z.string().regex(/^\+998\d{9}$/, t('login.form.phoneInvalid'));

export const createLoginSchema = (t: T) =>
  z.object({ phone: phone(t), password: z.string().min(1, t('login.form.passwordRequired')) });

export const createResetPhoneSchema = (t: T) => z.object({ phone: phone(t) });
export type ResetPhoneData = z.infer<ReturnType<typeof createResetPhoneSchema>>;

export const createNewPasswordSchema = (t: T) =>
  z
    .object({
      newPassword: z
        .string()
        .min(PASSWORD_MIN, t('login.reset.passwordShort', { count: PASSWORD_MIN })),
      confirmPassword: z.string(),
    })
    .refine((data) => data.newPassword === data.confirmPassword, {
      message: t('login.reset.mismatch'),
      path: ['confirmPassword'],
    });
export type NewPasswordData = z.infer<ReturnType<typeof createNewPasswordSchema>>;
