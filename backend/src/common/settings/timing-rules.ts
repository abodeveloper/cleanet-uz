/**
 * Korxona sozlaydigan VAQT qoidalari.
 *
 * Ilgari bu raqamlar kodda qotib turardi: quritish umuman hisobga olinmasdi,
 * eslatma har doim 60 va 15 daqiqa oldin kelardi, tezkor buyurtma esa 20
 * daqiqadan keyin «kutmoqda» bo'lardi. Korxonalar bir xil emas — kichik sexda
 * gilam ikki soatda quriydi, kattasida yarim kun; shahar ichida haydovchi 15
 * daqiqada yetib boradi, tumanlar orasida bir soat.
 *
 * Shuning uchun har bir muddat sozlanadi. **Defaultlar — bugungi xatti-harakat**
 * (`drying_hours` 0, ya'ni sozlanmagan korxonada hech narsa o'zgarmaydi).
 *
 * Yagona ataylab qilingan istisno — va'da muddati (`*_lead_days`): u yangi
 * imkoniyat, defaulti 3/1 kun va `companies.auto_promise_enabled` bilan
 * butunlay o'chiriladi.
 */
export const COMPANY_TIMINGS = {
  /**
   * Yuvilgan buyum necha soat quriydi. 0 — quritish kutilmaydi, buyum
   * yuvilishi bilan qadoqlashga tayyor (eski xatti-harakat).
   */
  DRYING_HOURS: 'drying_hours',
  /** Olib kelish/tashrif/yetkazishdan necha daqiqa oldin birinchi eslatma. */
  REMINDER_FIRST_MINUTES: 'reminder_first_minutes',
  /** Oxirgi eslatma — belgilangan vaqtga shuncha daqiqa qolganda. */
  REMINDER_LAST_MINUTES: 'reminder_last_minutes',
  /** Tezkor buyurtma shuncha daqiqa egasiz tursa — ogohlantirish. */
  EXPRESS_WAIT_MINUTES: 'express_wait_minutes',
  /** Tezkor buyurtma bir bosqichda shuncha daqiqa qotib qolsa — ogohlantirish. */
  EXPRESS_STAGE_MINUTES: 'express_stage_minutes',
  /** Shoshilinch (urgent) — tezkordan qat'iyroq chegaralar. */
  URGENT_WAIT_MINUTES: 'urgent_wait_minutes',
  URGENT_STAGE_MINUTES: 'urgent_stage_minutes',
  /** Ombordan topshirish sanasidan necha kun oldin eslatiladi. */
  STORAGE_NOTICE_DAYS: 'storage_notice_days',
  /** Mijoz qarzi muddatidan necha kun oldin eslatiladi. */
  DEBT_NOTICE_DAYS: 'debt_notice_days',
  /**
   * Va'da muddati (`promised_at`) dan necha kun oldin eslatiladi.
   * O'sha kuni va kechikkan kunlar ham alohida eslatma beradi.
   */
  PROMISE_NOTICE_DAYS: 'promise_notice_days',
  /** Kunlik eslatmalar (qarz, ombor) shu soatdan keyin yuboriladi. */
  DAY_REMINDER_HOUR: 'day_reminder_hour',
  /**
   * Sifat qo'ng'irog'i — eng erta soat (ish vaqtining boshi). Qo'ng'iroq
   * vaqti `QUALITY_CALL_DELAY_HOURS` dan hisoblanadi va shu soatdan oldin
   * yoki kechqurun tushsa — shu soatga suriladi (`qualityCallTime`).
   */
  QUALITY_CALL_HOUR: 'quality_call_hour',
  /**
   * Yetkazilgandan necha soat keyin sifat qo'ng'irog'i. Default 18 — ertasi
   * kuni (bugungi xatti-harakat): mijoz gilamni yoyib ko'rishga ulgursin.
   */
  QUALITY_CALL_DELAY_HOURS: 'quality_call_delay_hours',
  /**
   * Standart buyurtma: buyum qo'lga tekkan kundan necha kunda topshiriladi.
   * 0 — o'sha kuni.
   */
  STANDARD_LEAD_DAYS: 'standard_lead_days',
  /** Tezkor buyurtma: necha kunda topshiriladi. Standartdan katta bo'lolmaydi. */
  EXPRESS_LEAD_DAYS: 'express_lead_days',
  /** Va'da kunining qaysi soatiga qo'yiladi (masalan 18:00 gacha). */
  PROMISE_HOUR: 'promise_hour',
  /**
   * Yo'qolgan buyum bo'yicha qaror necha kunda chiqishi kerak.
   *
   * 0 — muddat belgilanmaydi va kechikkan ish eslatmasi yuborilmaydi
   * (ish o'zi baribir ochiladi va ro'yxatda turadi).
   *
   * Defaulti 3 — bu «defaultlar bugungi xatti-harakat» qoidasidan ATAYLAB
   * qilingan istisno (`*_lead_days` bilan bir xil sabab): eslatma yangi
   * imkoniyat, uni butunlay o'chirish 0 orqali. Ilgari yo'qotish hech
   * kimning ish ro'yxatiga tushmasdi va oylab «hal qilinmagan» bo'lib
   * yotardi.
   */
  LOSS_INVESTIGATION_DAYS: 'loss_investigation_days',
  /**
   * Logistika taxtasidagi «Diqqat talab qiladi» chegaralari. Ular hech
   * qanday oqimni to'smaydi va xabar yubormaydi — faqat taxtada band
   * paydo bo'ladi, shuning uchun defaulti noldan farqli (yangi ko'rinish,
   * «defaultlar bugungi xatti-harakat» qoidasiga zid emas).
   *
   * Gilam mashinada shuncha daqiqa tursa (olib kelishda sexga
   * topshirilmagan, yetkazishda yo'lga chiqilmagan).
   */
  LOGISTICS_IN_VAN_MINUTES: 'logistics_in_van_minutes',
  /** Sexga topshirilgan / qaytarilgan gilam shuncha daqiqa qabul kutsa. */
  LOGISTICS_HANDOVER_MINUTES: 'logistics_handover_minutes',
  /**
   * Haydovchi «Yo'lga chiqdim» bosganidan beri shuncha daqiqa o'tdi, mijozga
   * yetib kelmadi va ishni yakunlamadi. Ilgari bu faqat kelishilgan vaqt
   * o'tganda ko'rinardi — vaqtsiz buyurtma bir kun «yo'lda» tursa ham hech
   * kim sezmasdi. Shahar va hudud kattaligiga qarab korxona sozlaydi.
   */
  LOGISTICS_EN_ROUTE_MINUTES: 'logistics_en_route_minutes',
  /** Yo'ldagi haydovchidan joy shuncha daqiqa kelmasa. */
  LOGISTICS_SIGNAL_MINUTES: 'logistics_signal_minutes',
  /**
   * Mijozga javob muddati, daqiqa (`reply-deadline.ts`): tugashiga oz qolsa
   * operatorning o'ziga, o'tib ketsa rahbar va menejerga xabar; ekranda rang.
   * 0 — o'chiq. Standart 15 (egasi, 2026-12-26) — «defaultlar bugungi
   * xatti-harakat» qoidasidan ATAYLAB istisno: ilgari o'chiq turardi va hech
   * bir korxona yoqmagan, kutib qolgan mijozni hech kim bilmasdi.
   */
  LEAD_RESPONSE_MINUTES: 'lead_response_minutes',
  /**
   * Mijoz shuncha marta qo'ng'iroqni ko'tarmasa murojaat «Bog'lanib bo'lmadi»
   * deb yopiladi. Muddat emas, lekin shu katalogda: chegara va saqlash bir xil.
   */
  LEAD_CALL_ATTEMPTS: 'lead_call_attempts',
  /**
   * Yozishmada mijoz shuncha kun jim qolsa murojaat yopiladi (biz qarzdor
   * bo'lsak — yo'q, `lead-silence.ts`). Kamida 2: eslatma ertasi kuni ketadi.
   */
  LEAD_SILENT_DAYS: 'lead_silent_days',
} as const;

export type CompanyTimingCode =
  (typeof COMPANY_TIMINGS)[keyof typeof COMPANY_TIMINGS];

export const COMPANY_TIMING_DEFAULTS: Record<CompanyTimingCode, number> = {
  [COMPANY_TIMINGS.DRYING_HOURS]: 0,
  [COMPANY_TIMINGS.REMINDER_FIRST_MINUTES]: 60,
  [COMPANY_TIMINGS.REMINDER_LAST_MINUTES]: 15,
  [COMPANY_TIMINGS.EXPRESS_WAIT_MINUTES]: 20,
  [COMPANY_TIMINGS.EXPRESS_STAGE_MINUTES]: 45,
  [COMPANY_TIMINGS.URGENT_WAIT_MINUTES]: 10,
  [COMPANY_TIMINGS.URGENT_STAGE_MINUTES]: 25,
  [COMPANY_TIMINGS.STORAGE_NOTICE_DAYS]: 1,
  [COMPANY_TIMINGS.DEBT_NOTICE_DAYS]: 1,
  [COMPANY_TIMINGS.PROMISE_NOTICE_DAYS]: 1,
  [COMPANY_TIMINGS.DAY_REMINDER_HOUR]: 9,
  [COMPANY_TIMINGS.QUALITY_CALL_HOUR]: 10,
  [COMPANY_TIMINGS.QUALITY_CALL_DELAY_HOURS]: 18,
  [COMPANY_TIMINGS.STANDARD_LEAD_DAYS]: 3,
  [COMPANY_TIMINGS.EXPRESS_LEAD_DAYS]: 1,
  [COMPANY_TIMINGS.PROMISE_HOUR]: 18,
  [COMPANY_TIMINGS.LOSS_INVESTIGATION_DAYS]: 3,
  [COMPANY_TIMINGS.LOGISTICS_IN_VAN_MINUTES]: 120,
  [COMPANY_TIMINGS.LOGISTICS_HANDOVER_MINUTES]: 30,
  [COMPANY_TIMINGS.LOGISTICS_EN_ROUTE_MINUTES]: 120,
  [COMPANY_TIMINGS.LOGISTICS_SIGNAL_MINUTES]: 15,
  [COMPANY_TIMINGS.LEAD_RESPONSE_MINUTES]: 15,
  [COMPANY_TIMINGS.LEAD_CALL_ATTEMPTS]: 3,
  [COMPANY_TIMINGS.LEAD_SILENT_DAYS]: 3,
};

/** Ruxsat etilgan oraliq — sozlamada bema'ni qiymat saqlanib qolmasin. */
export const COMPANY_TIMING_LIMITS: Record<
  CompanyTimingCode,
  { min: number; max: number }
> = {
  [COMPANY_TIMINGS.DRYING_HOURS]: { min: 0, max: 72 },
  [COMPANY_TIMINGS.REMINDER_FIRST_MINUTES]: { min: 0, max: 720 },
  [COMPANY_TIMINGS.REMINDER_LAST_MINUTES]: { min: 0, max: 180 },
  [COMPANY_TIMINGS.EXPRESS_WAIT_MINUTES]: { min: 5, max: 480 },
  [COMPANY_TIMINGS.EXPRESS_STAGE_MINUTES]: { min: 5, max: 1440 },
  [COMPANY_TIMINGS.URGENT_WAIT_MINUTES]: { min: 5, max: 480 },
  [COMPANY_TIMINGS.URGENT_STAGE_MINUTES]: { min: 5, max: 1440 },
  [COMPANY_TIMINGS.STORAGE_NOTICE_DAYS]: { min: 0, max: 14 },
  [COMPANY_TIMINGS.DEBT_NOTICE_DAYS]: { min: 0, max: 30 },
  [COMPANY_TIMINGS.PROMISE_NOTICE_DAYS]: { min: 0, max: 14 },
  [COMPANY_TIMINGS.DAY_REMINDER_HOUR]: { min: 0, max: 23 },
  [COMPANY_TIMINGS.QUALITY_CALL_HOUR]: { min: 0, max: 23 },
  [COMPANY_TIMINGS.QUALITY_CALL_DELAY_HOURS]: { min: 1, max: 72 },
  [COMPANY_TIMINGS.STANDARD_LEAD_DAYS]: { min: 0, max: 30 },
  [COMPANY_TIMINGS.EXPRESS_LEAD_DAYS]: { min: 0, max: 30 },
  [COMPANY_TIMINGS.PROMISE_HOUR]: { min: 0, max: 23 },
  [COMPANY_TIMINGS.LOSS_INVESTIGATION_DAYS]: { min: 0, max: 60 },
  [COMPANY_TIMINGS.LOGISTICS_IN_VAN_MINUTES]: { min: 15, max: 720 },
  [COMPANY_TIMINGS.LOGISTICS_HANDOVER_MINUTES]: { min: 5, max: 480 },
  [COMPANY_TIMINGS.LOGISTICS_EN_ROUTE_MINUTES]: { min: 15, max: 720 },
  [COMPANY_TIMINGS.LOGISTICS_SIGNAL_MINUTES]: { min: 5, max: 240 },
  [COMPANY_TIMINGS.LEAD_RESPONSE_MINUTES]: { min: 0, max: 240 },
  [COMPANY_TIMINGS.LEAD_CALL_ATTEMPTS]: { min: 1, max: 10 },
  [COMPANY_TIMINGS.LEAD_SILENT_DAYS]: { min: 2, max: 30 },
};

export const COMPANY_TIMING_CODES = Object.keys(
  COMPANY_TIMING_DEFAULTS,
) as CompanyTimingCode[];

/** Korxona sozlamasi: kod → qiymat. Kalit yo'q bo'lsa — default. */
export type CompanyTimingRules = Partial<Record<CompanyTimingCode, number>>;

export type ResolvedTimings = Record<CompanyTimingCode, number>;

function clamp(code: CompanyTimingCode, value: number): number {
  const { min, max } = COMPANY_TIMING_LIMITS[code];
  return Math.min(max, Math.max(min, Math.round(value)));
}

export function resolveTiming(
  code: CompanyTimingCode,
  stored?: CompanyTimingRules | null,
): number {
  const value = stored?.[code];
  return typeof value === 'number' && Number.isFinite(value)
    ? clamp(code, value)
    : COMPANY_TIMING_DEFAULTS[code];
}

export function resolveAllTimings(
  stored?: CompanyTimingRules | null,
): ResolvedTimings {
  return applyLeadDaysInvariant(
    COMPANY_TIMING_CODES.reduce((acc, code) => {
      acc[code] = resolveTiming(code, stored);
      return acc;
    }, {} as ResolvedTimings),
  );
}

/** Mijozdan kelgan obyektni tozalaydi: noma'lum kalit va chegaradan chiqqan son tashlanadi. */
export function sanitizeTimingRules(
  input: Record<string, unknown> | null | undefined,
): CompanyTimingRules {
  const out: CompanyTimingRules = {};
  if (!input || typeof input !== 'object') return out;
  for (const code of COMPANY_TIMING_CODES) {
    const raw = input[code];
    const value = typeof raw === 'string' ? Number(raw) : raw;
    if (typeof value === 'number' && Number.isFinite(value)) {
      out[code] = clamp(code, value);
    }
  }
  return applyLeadDaysInvariant(out);
}

/**
 * Tezkor standartdan uzoq bo'lolmaydi — aks holda «tezkor» so'zining ma'nosi
 * qolmaydi. Saqlashda ham, o'qishda ham qo'llanadi (eski/qo'lda tahrirlangan
 * JSON ham to'g'ri ishlasin).
 */
export function applyLeadDaysInvariant<T extends CompanyTimingRules>(
  rules: T,
): T {
  const standard = rules[COMPANY_TIMINGS.STANDARD_LEAD_DAYS];
  const express = rules[COMPANY_TIMINGS.EXPRESS_LEAD_DAYS];
  if (
    typeof standard === 'number' &&
    typeof express === 'number' &&
    express > standard
  ) {
    return { ...rules, [COMPANY_TIMINGS.EXPRESS_LEAD_DAYS]: standard };
  }
  return rules;
}
