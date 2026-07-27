import { z } from 'zod';

export const phoneSchema = z
  .string()
  .min(1, 'Telefon raqam kiritilishi shart')
  .regex(/^\+998\d{9}$/, "Telefon +998XXXXXXXXX formatida bo'lishi kerak");

export const optionalPhoneSchema = z
  .string()
  .refine((val) => !val || phoneSchema.safeParse(val).success, {
    message: "Telefon +998XXXXXXXXX formatida bo'lishi kerak",
  });

export const passwordSchema = z
  .string()
  .min(6, "Parol kamida 6 ta belgidan iborat bo'lishi kerak");

export const requiredString = (message: string) =>
  z.string().min(1, message);
