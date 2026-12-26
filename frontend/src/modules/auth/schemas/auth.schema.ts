import { z } from 'zod';
import type { DispatchRules } from '@/modules/dispatch/types';
import { phoneSchema, passwordSchema, requiredString } from '@/schemas/common';
import {
  CONTACT_PHONES_MAX,
  normalizeSocial,
  SOCIAL_KINDS,
} from './contact-links-form';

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

/** Inputdagi son: bo'sh bo'lmasin va oraliqdan chiqmasin. */
const numberInRange = (min: number, max: number) =>
  z.string().refine(
    (val) => {
      const n = Number(val);
      return val.trim() !== '' && Number.isInteger(n) && n >= min && n <= max;
    },
    { message: `${min}–${max} oralig'ida butun son kiriting` },
  );

/** «Chiziqli + tezkor» joylar — quritish va sexga qabul uchun bir xil. */
const expressSlotsSchema = z.object({
  enabled: z.boolean(),
  rows: numberInRange(1, 26),
  express: z.array(z.string()),
});

const actionRoleGrantSchema = z.object({
  // Har amalning o'z rollari bor (sexga qabul — qadoqlovchi/yuvuvchi,
  // shoshilinch — operator/haydovchi), shuning uchun ro'yxat umumiy.
  role: z.enum(['packager', 'washer', 'manager', 'operator', 'cashier', 'driver']),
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
    /** «Yo'l» / «Xaritada ochish» tugmalari qaysi ilovani ochadi. */
    navigationApp: z.enum(['yandex', 'google']).optional(),
    /** Murojaatlarni operatorlarga tizim taqsimlaydi. */
    leadAutoAssign: z.boolean().optional(),
    /** Voz kechish sabablari; `code` bo'sh — hali saqlanmagan yangi sabab. */
    leadDeclineReasons: z.object({
      hidden: z.array(z.string()),
      own: z.array(z.object({ code: z.string(), name: z.string(), hidden: z.boolean() })),
    }),
    /** Yorliq va chek tili (korxona bo'yicha bitta). */
    printLocale: z.enum(['uz-Latn', 'uz-New', 'uz-Cyrl', 'ru', 'en']).optional(),
    /** Xizmat hududi: radius (bo'sh — belgilanmagan) va hududdan tashqari rejim. */
    serviceArea: z
      .object({ radiusKm: z.string(), outside: z.enum(['flag', 'reject']) })
      .optional(),
    /** Korxona nuqtasi xaritada (`null` — belgilanmagan). */
    workshopLocation: z.object({ lat: z.number(), lng: z.number() }).nullable().optional(),
    /**
     * Nuqta shu formada o'zgartirildimi. Faqat shunda yuboriladi: sozlamalar
     * formasi bitta va har saqlash hamma maydonni yuboradi — aks holda
     * davomatda keyinroq o'zgartirilgan sex joyi eski qiymat bilan bosilardi.
     */
    workshopLocationTouched: z.boolean().optional(),
    /**
     * Sexning ish kalendari (davomat bilan BIR ma'lumot). Faqat shu formada
     * o'zgartirilganda yuboriladi (`workCalendarTouched`) — aks holda
     * davomatda keyin o'zgartirilgan ish kunlari eski qiymat bilan bosilardi.
     */
    workCalendar: z
      .object({
        workDays: z.array(z.number()),
        holidays: z.array(z.object({ date: z.string(), name: z.string() })),
      })
      .optional(),
    workCalendarTouched: z.boolean().optional(),
    /** Mijozlar uchun qo'shimcha aloqa — `contact-links-form.ts`. */
    contactLinks: z.object({
      phones: z
        .array(
          z
            .string()
            .refine((val) => !val || phoneSchema.safeParse(val).success, {
              message: "Telefon +998XXXXXXXXX formatida bo'lishi kerak",
            }),
        )
        .max(CONTACT_PHONES_MAX),
      socials: z.array(
        z
          .object({ kind: z.enum(SOCIAL_KINDS), value: z.string() })
          // Bo'sh qator — xato emas, saqlashda tashlab yuboriladi.
          .refine((v) => !v.value.trim() || normalizeSocial(v.kind, v.value) !== null, {
            message: "Nom yoki havola noto'g'ri — namunadagidek yozing",
            path: ['value'],
          }),
      ),
    }),
    waiverMaxAmount: nonNegativeMoney("To'g'ri summa kiriting"),
    waiverCommentThreshold: nonNegativeMoney("To'g'ri summa kiriting"),
    qualityCallEnabled: z.boolean(),
    /** Sexga qabul — rollar va ixtiyoriy tanlangan xodimlar. */
    intakePermissions: actionPermissionSchema,
    /** Omborga joylashtirish — rollar va ixtiyoriy tanlangan xodimlar. */
    warehouseDispatchPermissions: actionPermissionSchema,
    /** Sexdan berib yuborish — rollar va ixtiyoriy tanlangan xodimlar. */
    /** Shoshilinchga olish — rollar va ixtiyoriy tanlangan xodimlar. */
    urgentPermissions: actionPermissionSchema,
    /** Chiqimni tasdiqlash — rollar va ixtiyoriy tanlangan xodimlar. */
    expenseApprovePermissions: actionPermissionSchema,
    /** Yo'qotish ishini yopish — rollar va ixtiyoriy tanlangan xodimlar. */
    lossResolvePermissions: actionPermissionSchema,
    /** Gilamga yangi yorliq berish. */
    itemLabelReissuePermissions: actionPermissionSchema,
    /** Xato kiritilgan buyum qatorini o‘chirish. */
    itemRemovePermissions: actionPermissionSchema,
    /** «Menejer huquqlari» — o'chirgichlar (`MANAGER_PERMISSION_GROUPS`). */
    managerPermissions: z.object({
      orders: z.boolean(),
      order_cancel: z.boolean(),
      workshop_handover: z.boolean(),
      customers: z.boolean(),
      staff_pay: z.boolean(),
      attendance: z.boolean(),
      vehicles: z.boolean(),
      control: z.boolean(),
      promotions: z.boolean(),
      customer_gift: z.boolean(),
      promo_sms: z.boolean(),
    }),
    /** «Jismoniy joy» maydonlarining rejimi. */
    fieldRules: z.object({
      intake_location: z.enum(['off', 'optional', 'required']),
      drying_location: z.enum(['off', 'optional', 'required']),
      packaging_rack: z.enum(['off', 'optional', 'required']),
      warehouse_location: z.enum(['off', 'optional', 'required']),
    }),
    /**
     * Mijoz boti: buyurtma so'rovi, baho va mijozlar uchun ish vaqti.
     * Vaqt `HH:MM` matni; yopilish ochilishdan keyin bo'lsin.
     */
    customerBot: z
      .object({
        ordering: z.boolean(),
        rating: z.boolean(),
        staffName: z.boolean(),
        hoursEnabled: z.boolean(),
        days: z.array(z.number().int().min(1).max(7)),
        open: z.string(),
        close: z.string(),
        // `/start` salomlashuvi — chegaralar backend bilan bir xil
        // (`WELCOME_TEXT_MAX`); qatorlar sonini server qisadi.
        welcomeUz: z.string().max(500),
        welcomeRu: z.string().max(500),
        welcomePhoto: z.string().nullable(),
        descriptionRu: z.string().max(512),
        // Erkin matnga AI javobi — standartda o'chiq (pul bilan bog'liq).
        aiEnabled: z.boolean(),
        aiNudge: z.boolean(),
        // Savol-javoblar — chegaralar backend bilan bir xil
        // (`CUSTOMER_BOT_FAQ_*`).
        aiFaq: z
          .array(z.object({ q: z.string().max(200), a: z.string().max(600) }))
          .max(30),
        // Korxona ochilgan yil (server `sanitizeFoundedYear`: 1950 — joriy yil)
        // va mo'ljal (`CUSTOMER_BOT_LANDMARK_MAX`).
        aiFoundedYear: z
          .string()
          .refine(
            (v) => {
              if (!v.trim()) return true;
              const n = Number(v.trim());
              return Number.isInteger(n) && n >= 1950 && n <= new Date().getFullYear();
            },
            { message: `1950–${new Date().getFullYear()} oralig‘idagi yilni kiriting` },
          ),
        aiLandmark: z.string().max(150),
        // Kabinet ko'rinishi — chegaralar backend bilan bir xil
        // (`CABINET_SLOGAN_MAX`, `CABINET_TAGLINE_MAX`).
        cabinetLogo: z.enum(['auto', 'mark', 'wordmark']),
        cabinetColor: z.string().nullable(),
        sloganUz: z.string().max(80),
        sloganRu: z.string().max(80),
        taglineUz: z.string().max(140),
        taglineRu: z.string().max(140),
        // `CABINET_ABOUT_MAX` (backend) bilan bir xil.
        aboutUz: z.string().max(700),
        aboutRu: z.string().max(700),
      })
      .superRefine((v, ctx) => {
        if (!v.hoursEnabled) return;
        const valid = [v.open, v.close].every((x) => /^\d{2}:\d{2}$/.test(x));
        const message =
          v.days.length === 0
            ? 'Kamida bitta ish kunini tanlang'
            : !valid || v.close <= v.open
              ? 'Yopilish vaqti ochilishdan keyin bo‘lsin'
              : null;
        if (message) ctx.addIssue({ code: 'custom', message, path: ['close'] });
      }),
    /**
     * Vaqt qoidalari (matn — inputdan keladi). Chegaralar backenddagi
     * `COMPANY_TIMING_LIMITS` bilan bir xil.
     */
    timingRules: z.object({
      reminder_first_minutes: numberInRange(0, 720),
      reminder_last_minutes: numberInRange(0, 180),
      day_reminder_hour: numberInRange(0, 23),
      storage_notice_days: numberInRange(0, 14),
      debt_notice_days: numberInRange(0, 30),
      promise_notice_days: numberInRange(0, 14),
      quality_call_hour: numberInRange(0, 23),
      quality_call_delay_hours: numberInRange(1, 72),
      loss_investigation_days: numberInRange(0, 60),
      lead_response_minutes: numberInRange(0, 240),
      lead_call_attempts: numberInRange(1, 10),
      lead_silent_days: numberInRange(2, 30),
      logistics_in_van_minutes: numberInRange(15, 720),
      logistics_en_route_minutes: numberInRange(15, 720),
      logistics_handover_minutes: numberInRange(5, 480),
      logistics_signal_minutes: numberInRange(5, 240),
      express_wait_minutes: numberInRange(5, 480),
      express_stage_minutes: numberInRange(5, 1440),
      urgent_wait_minutes: numberInRange(5, 480),
      urgent_stage_minutes: numberInRange(5, 1440),
      standard_lead_days: numberInRange(0, 30),
      express_lead_days: numberInRange(0, 30),
      promise_hour: numberInRange(0, 23),
    }),
    /**
     * Qadoqlash javoni katak to'ri. O'chirilgan bo'lsa javon raqami
     * erkin matn bo'lib qoladi (bugungi xatti-harakat).
     */
    packagingRacks: z.object({
      enabled: z.boolean(),
      /** `grid` — qator × joy (A1…C4); `linear` — bitta qator (A, B, C…). */
      mode: z.enum(['grid', 'linear']),
      /** Matritsada — qatorlar soni; chiziqlida — JOYLAR soni. */
      rows: numberInRange(1, 26),
      columns: numberInRange(1, 26),
    }),
    /**
     * Quritish joylari va sexdagi qabul joyi — HAR DOIM chiziqli, shuning
     * uchun `mode` yo'q. `express` — «tezkor uchun» belgilangan kodlar.
     */
    dryingLocations: expressSlotsSchema,
    intakeLocations: expressSlotsSchema,
    /** Ombor joylari — bir xil forma, lekin `express` ishlatilmaydi. */
    warehouseLocations: expressSlotsSchema,
    /** Va'da muddati avtomatik hisoblansinmi. */
    autoPromiseEnabled: z.boolean(),
    /** Ichki tartib-qoidalar bo'limi ishlatilsinmi. */
    internalRulesEnabled: z.boolean(),
    /** Qo'shimcha ishlar: yuvish narxining ichida yoki alohida qator. */
    addonPricing: z.object({
      mode: z.enum(['included', 'separate']),
      discount: z.boolean(),
      staffPercent: z.boolean(),
    }),
    itemLabelsEnabled: z.boolean(),
    /** Olib ketishda imzolangan shartnoma rasmi majburiy. */
    pickupContractRequired: z.boolean(),
    /** 0 — xato kod cheklovi o'chiq. */
    itemLabelBadLimit: z.number().int().min(0).max(100),
    itemLabelBadWindowMinutes: z.number().int().min(1).max(1440),
    /** Tartib-qoidalarni tahrirlash — rollar va ixtiyoriy tanlangan xodimlar. */
    rulesEditPermissions: actionPermissionSchema,
    /** Mashinalarni boshqarish (avtopark). */
    vehicleManagePermissions: actionPermissionSchema,
    /** Dvigatelni masofadan bloklash / yoqish. */
    vehicleEnginePermissions: actionPermissionSchema,
    promotionsManagePermissions: actionPermissionSchema,
    customerGiftPermissions: actionPermissionSchema,
    /** Ish haqi davrini yopish — default faqat rahbar. */
    /** Buyurtma tarixi saqlash muddati. Bo'sh yoki 0 = cheksiz. */
    orderHistoryRetentionDays: z.string().refine(
      (val) => {
        if (!val.trim()) return true;
        const n = Number(val);
        return Number.isInteger(n) && n >= 0 && n <= 3650;
      },
      { message: '0–3650 kun oralig‘ida butun son kiriting (0 — cheksiz)' },
    ),
    /** Davomat belgilash surati saqlash muddati: 7–365 kun. */
    attendancePhotoRetentionDays: z.string().refine(
      (val) => {
        const n = Number(val);
        return Number.isInteger(n) && n >= 7 && n <= 365;
      },
      { message: '7–365 kun oralig‘ida butun son kiriting' },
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
    /**
     * Taqsimlash sozlamasi — alohida endpoint (`PUT /dispatch/settings`),
     * lekin «Ish qoidalari» da BITTA saqlash bo'lsin deb shu formada turadi.
     * Korxona so'roviga yuborilmaydi (`handleCompanySave` ajratadi).
     */
    dispatchRules: z.custom<DispatchRules>().nullable().optional(),
  });

export type CompanySettingsFormData = z.infer<typeof companySettingsSchema>;
