import { z } from 'zod';
import { passwordSchema, phoneSchema, requiredString } from '@/schemas/common';

const salaryField = z
  .string()
  .refine((v) => v === '' || (!Number.isNaN(Number(v)) && Number(v) >= 0), {
    message: "Oylik manfiy bo'lmasligi kerak",
  });

export const createUserSchema = z.object({
  fullName: requiredString("To'liq ism kiritilishi shart"),
  phone: phoneSchema,
  password: passwordSchema,
  role: z.enum(['operator', 'manager', 'cashier', 'driver', 'on_site_washer', 'washer', 'packager', 'company_admin']),
  /** Ishga kirgan kun — asosiy maosh shu kundan (tizimga kiritilgan kundan emas). */
  startedOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Sanani tanlang'),
});

export type CreateUserFormData = z.infer<typeof createUserSchema>;

export const updateUserSchema = z.object({
  fullName: requiredString("To'liq ism kiritilishi shart"),
  phone: phoneSchema,
  password: z.string().refine((val) => val === '' || val.length >= 6, {
    message: "Parol kamida 6 ta belgidan iborat bo'lishi kerak",
  }),
  role: z.enum(['operator', 'manager', 'cashier', 'driver', 'on_site_washer', 'washer', 'packager', 'company_admin']),
  isActive: z.enum(['true', 'false']),
  monthlySalary: salaryField,
  telephonyExtension: z
    .string()
    .max(20)
    .refine((v) => v === '' || /^\d+$/.test(v.trim()), {
      message: "Ichki raqam faqat raqamlardan iborat bo'lishi kerak",
    }),
});

export type UpdateUserFormData = z.infer<typeof updateUserSchema>;

export const CREATABLE_ROLES = [
  { value: 'operator', label: 'Operator' },
  { value: 'cashier', label: 'Kassir' },
  { value: 'driver', label: 'Haydovchi' },
  { value: 'on_site_washer', label: 'Joyida yuvuvchi' },
  { value: 'washer', label: 'Yuvuvchi' },
  { value: 'packager', label: 'Qadoqlovchi' },
  { value: 'company_admin', label: 'Korxona rahbari' },
] as const;
