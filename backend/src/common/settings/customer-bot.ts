/**
 * Mijoz botining korxona sozlamalari (`companies.customer_bot_settings`).
 *
 * Model `field_rules` / `timing_rules` bilan bir xil: kalit yo'q = default,
 * saqlashda ham, o'qishda ham `sanitizeCustomerBotSettings` dan o'tadi.
 *
 * Defaultlar — «defaultlar bugungi xatti-harakat» qoidasidan ATAYLAB qilingan
 * istisno (`internal_rules_enabled` bilan bir xil sabab): buyurtma so'rovi va
 * baho hech bir mavjud oqimni o'zgartirmaydi, faqat operator navbatiga /
 * buyurtma tarixiga YANGI yozuv qo'shadi. O'chirish bitta o'chirgich bilan.
 */

/** ISO hafta kuni: 1 = dushanba … 7 = yakshanba. */
export type IsoWeekday = 1 | 2 | 3 | 4 | 5 | 6 | 7;

export interface CustomerBotHours {
  days: IsoWeekday[];
  /** Kun boshidan daqiqa (Toshkent vaqti). */
  open: number;
  close: number;
}

export interface CustomerBotSettings {
  /** Mijoz botdan buyurtma so'rovi yubora oladimi. */
  ordering: boolean;
  /** Buyurtma yopilgach botda baho so'raladimi. */
  rating: boolean;
  /**
   * Operator javobi tepasida ismi yoziladimi («Dilnoza Yusupova, operator:»).
   * Bot va Instagram uchun BITTA sozlama: mijozga ikkalasi ham bir korxona.
   */
  staffName: boolean;
  /** Mijozlar uchun ish vaqti; `null` = kiritilmagan (botda aytilmaydi). */
  hours: CustomerBotHours | null;
  /**
   * `/start` dagi korxona matni (taklif, aksiya, ish uslubi). Tuzilma qat'iy:
   * sarlavha, raqam ulashish chaqirig'i va menyu tugmalari sozlanmaydi —
   * ular bot ishlashi uchun kerak. `null` — standart qator. Til bo'yicha:
   * ruscha bo'sh bo'lsa ruscha mijozga standart qator chiqadi.
   */
  welcome: { uz: string | null; ru: string | null };
  /** Salomlashuv rasmi (banner) — `/uploads/...`; `null` — rasmsiz. */
  welcomePhoto: string | null;
  /**
   * Bot tavsifining RUSCHA nusxasi («Bu bot nima qila oladi?»). O'zbekchasi
   * `companies.telegram_bot_description` da (eski ustun). Bo'sh — ruscha
   * standart tavsif.
   */
  descriptionRu: string | null;
  /**
   * Erkin matnga AI javobi (`modules/customer-bot-ai`). Standartda O'CHIQ —
   * pul bilan bog'liq (Cleanet kalitida korxonaning oylik AI hisobiga
   * yoziladi). Narx qoidasi BITTA va sozlanmaydi: AI katalog narxini
   * aytadi, mijoz aytgan o'lcham bo'yicha TAXMINIY summani server
   * hisoblaydi. Ilgari «narx aytmasin, «Narxlar» ga yo'naltirsin» tanlovi
   * bor edi — ma'nosiz edi (o'sha narxlar botning «Narxlar» bo'limida
   * baribir ochiq) va rahbar «nega tanlov?» deb so'ragan (2026-11-18).
   * Eski saqlangan `prices` o'qishda tashlanadi.
   */
  ai: CustomerBotAiSettings;
  /** Mini App («Kabinet») ko'rinishi — logotip turi, asosiy rang, shior. */
  cabinet: CustomerCabinetSettings;
}

/**
 * Logotip qanday: `mark` — faqat belgi (yonida korxona nomi yoziladi),
 * `wordmark` — nomi logotipning o'zida (nom qayta yozilmaydi), `auto` —
 * rahbar tanlamagan: ekran rasm shaklidan taxmin qiladi (keng — nomli).
 */
export const CABINET_LOGO_KINDS = ['auto', 'mark', 'wordmark'] as const;
export type CabinetLogoKind = (typeof CABINET_LOGO_KINDS)[number];

export interface CustomerCabinetSettings {
  logo: CabinetLogoKind;
  /** Asosiy rang `#rrggbb`; `null` — standart (suv ko'ki). */
  color: string | null;
  /** Bosh sahifa tepasidagi katta jumla; `null` — standart. */
  slogan: { uz: string | null; ru: string | null };
  /** Shior ostidagi qisqa tavsif; `null` — yo'q. */
  tagline: { uz: string | null; ru: string | null };
  /**
   * «Biz haqimizda» matni (bir necha qator). Bot tavsifi
   * (`telegramBotDescription`) bu yerda ATAYLAB ishlatilmaydi — u BotFather
   * oynasi uchun yozilgan («Demo bot») va mijozga korxona haqida hech narsa
   * demaydi (owner, 2026-12-02). Bo'sh — blok chiqmaydi.
   */
  about: { uz: string | null; ru: string | null };
}

export const CABINET_SLOGAN_MAX = 80;
export const CABINET_TAGLINE_MAX = 140;
export const CABINET_ABOUT_MAX = 700;
/** «Biz haqimizda» da ko'pi bilan shuncha qator — uzun matn sahifani ko'mardi. */
export const CABINET_ABOUT_LINES_MAX = 8;

export interface CustomerBotAiSettings {
  enabled: boolean;
  /**
   * Narx yoki buyurtma so'rab jim qolgan mijozga ertasi kuni BITTA eslatma
   * (`LeadNudgeService`; bot va Instagram uchun bitta sozlama). Matni tayyor,
   * AI hisobiga yozilmaydi — shuning uchun standartda yoniq.
   */
  nudge: boolean;
  /**
   * Korxonaning savol-javoblari — AI ko'p so'raladigan savolga AYNAN shu
   * javob bilan javob beradi (dog', quritish, kafolat, nima kiradi).
   * Bitta tilda yoziladi — model mijoz tiliga o'giradi.
   */
  faq: CustomerBotFaqItem[];
  /**
   * Korxona ochilgan yil — AI «necha yildan beri ishlaysiz?» ga javob beradi
   * (`experienceOf`). Erkin matn emas, YIL: tajriba raqami model o'ylab
   * topmasin, ma'lumotdan hisoblansin (owner, 2026-12-01).
   */
  foundedYear: number | null;
  /** Mo'ljal («Chilonzor bozori yonida») — «qayerdasiz?» ga manzil bilan. */
  landmark: string | null;
}

export const CUSTOMER_BOT_LANDMARK_MAX = 150;
export const CUSTOMER_BOT_FOUNDED_MIN = 1950;

/** Yil — 1950 dan joriy yilgacha butun son; boshqasi `null`. */
function sanitizeFoundedYear(
  v: unknown,
  now: Date = new Date(),
): number | null {
  const n = typeof v === 'string' ? Number(v.trim()) : v;
  if (typeof n !== 'number' || !Number.isInteger(n)) return null;
  const year = new Date(now.getTime() + 5 * 3_600_000).getUTCFullYear();
  return n >= CUSTOMER_BOT_FOUNDED_MIN && n <= year ? n : null;
}

/** Mo'ljal — bitta qator, havolasiz (bot korxona nomidan saytga yo'naltirmasin). */
function sanitizeLandmark(v: unknown): string | null {
  if (typeof v !== 'string') return null;
  const text = v
    .replace(/https?:\/\/\S+|t\.me\/\S+|www\.\S+/gi, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, CUSTOMER_BOT_LANDMARK_MAX);
  return text || null;
}

export interface CustomerBotFaqItem {
  q: string;
  a: string;
}

/** Savol-javob chegaralari — promptga sig'sin. */
export const CUSTOMER_BOT_FAQ_MAX = 30;
export const CUSTOMER_BOT_FAQ_Q_MAX = 200;
export const CUSTOMER_BOT_FAQ_A_MAX = 600;

function sanitizeFaq(v: unknown): CustomerBotFaqItem[] {
  if (!Array.isArray(v)) return [];
  const text = (x: unknown, max: number) =>
    typeof x === 'string'
      ? x
          .replace(/[ \t]+/g, ' ')
          .trim()
          .slice(0, max)
      : '';
  return v
    .map((item) => {
      const r =
        item && typeof item === 'object'
          ? (item as Record<string, unknown>)
          : {};
      return {
        q: text(r.q, CUSTOMER_BOT_FAQ_Q_MAX),
        a: text(r.a, CUSTOMER_BOT_FAQ_A_MAX),
      };
    })
    .filter((i) => i.q && i.a)
    .slice(0, CUSTOMER_BOT_FAQ_MAX);
}

export const CUSTOMER_BOT_DEFAULTS: CustomerBotSettings = {
  ordering: true,
  rating: true,
  staffName: true,
  hours: null,
  welcome: { uz: null, ru: null },
  welcomePhoto: null,
  descriptionRu: null,
  ai: {
    enabled: false,
    nudge: true,
    faq: [],
    foundedYear: null,
    landmark: null,
  },
  cabinet: {
    logo: 'auto',
    color: null,
    slogan: { uz: null, ru: null },
    tagline: { uz: null, ru: null },
    about: { uz: null, ru: null },
  },
};

/** Salomlashuv matni chegarasi — rasm izohiga (1024) sig'sin. */
export const WELCOME_TEXT_MAX = 500;
/** Salomlashuvda ko'pi bilan shuncha qator — uzun matn menyuni ko'mardi. */
export const WELCOME_LINES_MAX = 6;

/** Qisqa erkin matn: bo'sh qatorlar qisiladi, qator va belgi soni cheklanadi. */
function sanitizeWelcomeText(v: unknown): string | null {
  if (typeof v !== 'string') return null;
  const lines = v
    .replace(/\r/g, '')
    .split('\n')
    .map((l) => l.trim())
    .filter((l, i, arr) => l !== '' || (i > 0 && arr[i - 1] !== ''))
    .slice(0, WELCOME_LINES_MAX);
  const text = lines.join('\n').trim().slice(0, WELCOME_TEXT_MAX).trim();
  return text || null;
}

/** Faqat o'z yuklamamiz — tashqi URL yoki yo'ldan chiqish qabul qilinmaydi. */
function sanitizeUploadPath(v: unknown): string | null {
  if (typeof v !== 'string') return null;
  const p = v.trim();
  return /^\/uploads\/[\w./-]+$/.test(p) && !p.includes('..') ? p : null;
}

/** Shu bahodan past (≤) — rahbarga xabar ketadi va izoh so'raladi. */
export const LOW_RATING_MAX = 3;

/**
 * Past baho SABABI — botda tayyor tugmalar (2026-11-21, rahbar: erkin izohni
 * ko'pchilik yozmaydi, sabab tugmasi esa hisobotda «past baholarning yarmi —
 * kechikish» degan xulosa beradi). Kod bazada (`orders.customer_rating_reason`),
 * nom — ekranda (`ratingReasons.*`) va botda (`CUSTOMER_COPY`).
 */
export const RATING_REASONS = [
  'late',
  'stain',
  'damaged',
  'service',
  'price',
  'other',
] as const;
export type RatingReason = (typeof RATING_REASONS)[number];

export function isRatingReason(v: unknown): v is RatingReason {
  return (
    typeof v === 'string' && (RATING_REASONS as readonly string[]).includes(v)
  );
}

/** Server matni (rahbar xabari, AI) — ekrandagi nom bilan bir xil. */
export const RATING_REASON_UZ: Record<RatingReason, string> = {
  late: 'Kech olib kelishdi',
  stain: 'Dog‘ yoki hid ketmagan',
  damaged: 'Buyum shikastlangan',
  service: 'Muomala yoqmadi',
  price: 'Narx qimmat',
  other: 'Boshqa',
};

const DAY_MINUTES = 24 * 60;

function minuteOf(v: unknown): number | null {
  if (typeof v === 'number' && Number.isInteger(v)) {
    return v >= 0 && v <= DAY_MINUTES ? v : null;
  }
  if (typeof v === 'string') {
    const m = /^(\d{1,2}):(\d{2})$/.exec(v.trim());
    if (!m) return null;
    const h = Number(m[1]);
    const min = Number(m[2]);
    if (h > 24 || min > 59 || (h === 24 && min > 0)) return null;
    return h * 60 + min;
  }
  return null;
}

function sanitizeHours(v: unknown): CustomerBotHours | null {
  if (!v || typeof v !== 'object') return null;
  const raw = v as Record<string, unknown>;
  const open = minuteOf(raw.open);
  const close = minuteOf(raw.close);
  if (open === null || close === null || close <= open) return null;
  const days = Array.isArray(raw.days)
    ? [...new Set(raw.days.map(Number))]
        .filter((d): d is IsoWeekday => Number.isInteger(d) && d >= 1 && d <= 7)
        .sort((a, b) => a - b)
    : [];
  if (days.length === 0) return null;
  return { days, open, close };
}

export function sanitizeCustomerBotSettings(
  stored: unknown,
): CustomerBotSettings {
  const raw =
    stored && typeof stored === 'object'
      ? (stored as Record<string, unknown>)
      : {};
  return {
    ordering:
      typeof raw.ordering === 'boolean'
        ? raw.ordering
        : CUSTOMER_BOT_DEFAULTS.ordering,
    rating:
      typeof raw.rating === 'boolean'
        ? raw.rating
        : CUSTOMER_BOT_DEFAULTS.rating,
    staffName:
      typeof raw.staffName === 'boolean'
        ? raw.staffName
        : CUSTOMER_BOT_DEFAULTS.staffName,
    hours: sanitizeHours(raw.hours),
    welcome: {
      uz: sanitizeWelcomeText(
        (raw.welcome as Record<string, unknown> | undefined)?.uz,
      ),
      ru: sanitizeWelcomeText(
        (raw.welcome as Record<string, unknown> | undefined)?.ru,
      ),
    },
    welcomePhoto: sanitizeUploadPath(raw.welcomePhoto),
    descriptionRu:
      typeof raw.descriptionRu === 'string'
        ? raw.descriptionRu.trim().slice(0, 512) || null
        : null,
    ai: sanitizeAi(raw.ai),
    cabinet: sanitizeCabinet(raw.cabinet),
  };
}

/** Bir qatorli qisqa matn — bo'sh joylar qisiladi, chegaradan kesiladi. */
function oneLine(v: unknown, max: number): string | null {
  if (typeof v !== 'string') return null;
  return v.replace(/\s+/g, ' ').trim().slice(0, max).trim() || null;
}

function sanitizeCabinet(v: unknown): CustomerCabinetSettings {
  const raw = v && typeof v === 'object' ? (v as Record<string, unknown>) : {};
  const pair = (x: unknown, max: number) => {
    const r = x && typeof x === 'object' ? (x as Record<string, unknown>) : {};
    return { uz: oneLine(r.uz, max), ru: oneLine(r.ru, max) };
  };
  // Rang sarlavha va Telegram tepa paneliga ham ketadi — faqat qat'iy hex.
  const color =
    typeof raw.color === 'string' && /^#[0-9a-f]{6}$/i.test(raw.color.trim())
      ? raw.color.trim().toLowerCase()
      : null;
  return {
    logo: (CABINET_LOGO_KINDS as readonly string[]).includes(raw.logo as string)
      ? (raw.logo as CabinetLogoKind)
      : 'auto',
    color,
    slogan: pair(raw.slogan, CABINET_SLOGAN_MAX),
    tagline: pair(raw.tagline, CABINET_TAGLINE_MAX),
    about: (() => {
      const r =
        raw.about && typeof raw.about === 'object'
          ? (raw.about as Record<string, unknown>)
          : {};
      return { uz: aboutText(r.uz), ru: aboutText(r.ru) };
    })(),
  };
}

/** Ko'p qatorli matn: qator ichidagi bo'shliqlar qisiladi, bo'sh qatorlar tashlanadi. */
function aboutText(v: unknown): string | null {
  if (typeof v !== 'string') return null;
  const lines = v
    .replace(/\r/g, '')
    .split('\n')
    .map((l) => l.replace(/[ \t]+/g, ' ').trim())
    .filter(Boolean)
    .slice(0, CABINET_ABOUT_LINES_MAX);
  return lines.join('\n').slice(0, CABINET_ABOUT_MAX).trim() || null;
}

function sanitizeAi(v: unknown): CustomerBotAiSettings {
  const raw = v && typeof v === 'object' ? (v as Record<string, unknown>) : {};
  return {
    enabled:
      typeof raw.enabled === 'boolean'
        ? raw.enabled
        : CUSTOMER_BOT_DEFAULTS.ai.enabled,
    nudge:
      typeof raw.nudge === 'boolean'
        ? raw.nudge
        : CUSTOMER_BOT_DEFAULTS.ai.nudge,
    faq: sanitizeFaq(raw.faq),
    foundedYear: sanitizeFoundedYear(raw.foundedYear),
    landmark: sanitizeLandmark(raw.landmark),
  };
}

/** Toshkent (UTC+5, yozgi vaqt yo'q) bo'yicha hafta kuni va daqiqa. */
function tashkentClock(at: Date): { weekday: IsoWeekday; minute: number } {
  const local = new Date(at.getTime() + 5 * 60 * 60_000);
  const jsDay = local.getUTCDay();
  return {
    weekday: (jsDay === 0 ? 7 : jsDay) as IsoWeekday,
    minute: local.getUTCHours() * 60 + local.getUTCMinutes(),
  };
}

/** Hozir ish vaqtimi. Ish vaqti kiritilmagan bo'lsa — `null` (noma'lum). */
export function isWithinCustomerHours(
  hours: CustomerBotHours | null,
  at: Date = new Date(),
): boolean | null {
  if (!hours) return null;
  const { weekday, minute } = tashkentClock(at);
  return (
    hours.days.includes(weekday) && minute >= hours.open && minute < hours.close
  );
}

export function clockText(minute: number): string {
  const h = Math.floor(minute / 60);
  const m = minute % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}
