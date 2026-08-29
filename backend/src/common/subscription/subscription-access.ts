import {
  SubscriptionAccessMode,
  SubscriptionSeverity,
  SubscriptionState,
  SubscriptionStatus,
} from '../enums';
import {
  businessDateLabel,
  businessDayDiff,
} from '../utils/business-time.util';

/**
 * Obuna holatini hisoblaydigan YAGONA joy.
 *
 * Ikki manba bor va ular ataylab ajratilgan:
 * - `subscriptionStatus` — super adminning **niyati** (sinov / faol / to'xtatilgan / bekor).
 * - `subscriptionExpiresAt` — **haqiqat**: obuna qachongacha to'langan (NULL = cheksiz).
 *
 * Guard `mode` ga, UI banneri `severity` ga qaraydi — ikkalasi ham holat
 * kodlarini o'zi qaytadan sanab chiqmasin. Yangi qoida faqat shu faylga
 * qo'shiladi.
 *
 * Sof funksiya: DB, vaqt zonasi hiylalari va NestJS'ga bog'liq emas —
 * shuning uchun to'liq test bilan qoplanadi.
 */

export interface SubscriptionDefaults {
  /** Muddat tugagach necha kun ish to'xtamaydi. */
  graceDays: number;
  /** Tugashiga necha kun qolganda ogohlantirish boshlanadi. */
  warnDays: number;
}

export const SUBSCRIPTION_DEFAULTS: SubscriptionDefaults = {
  graceDays: 3,
  warnDays: 7,
};

/** `resolveSubscription` uchun kerak bo'lgan korxona maydonlari. */
export interface SubscriptionCompanyInfo {
  subscriptionStatus: SubscriptionStatus;
  isActive: boolean;
  /** To'lov qayergacha qilingan. Cheksiz rejimda ham saqlanadi. */
  subscriptionExpiresAt: Date | string | null;
  /** Cheksiz rejim — muddat e'tiborga olinmaydi, lekin o'chirilmaydi. */
  isUnlimited?: boolean;
  /** Obuna to'xtatilgan payt — muddat soati shu nuqtada muzlaydi. */
  suspendedAt?: Date | string | null;
  /** NULL bo'lsa platforma defaulti ishlatiladi. */
  graceDays?: number | null;
}

export interface SubscriptionSnapshot {
  state: SubscriptionState;
  /** Enforcement shunga qaraydi. */
  mode: SubscriptionAccessMode;
  /** UI banneri shunga qaraydi. */
  severity: SubscriptionSeverity;
  expiresAt: Date | null;
  /** Imtiyozli muhlat qachon tugaydi (muddati bor obunada). */
  graceEndsAt: Date | null;
  /**
   * Tugashiga qolgan **kalendar kunlar** (Toshkent vaqti bo'yicha):
   * bugun tugasa 0, ertaga tugasa 1, kecha tugagan bo'lsa −1.
   * `null` = cheksiz obuna.
   */
  daysLeft: number | null;
  /** Foydalanuvchiga ko'rsatiladigan o'zbekcha izoh (yo'q bo'lsa — hammasi joyida). */
  message: string | null;
  /** Cheksiz rejim yoqilganmi (muddat saqlangan bo'lsa ham). */
  isUnlimited: boolean;
  /**
   * To'xtatilgan obunada: muzlatilgan qolgan kunlar. Tiklanganda aynan shu
   * kunlar qaytariladi, shuning uchun UI ham shuni ko'rsatadi.
   */
  frozenDaysLeft: number | null;
}

const DAY_MS = 24 * 60 * 60 * 1000;

function toDate(value: Date | string | null): Date | null {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

function snapshot(
  state: SubscriptionState,
  mode: SubscriptionAccessMode,
  severity: SubscriptionSeverity,
  message: string | null,
  extra: Partial<SubscriptionSnapshot> = {},
): SubscriptionSnapshot {
  return {
    state,
    mode,
    severity,
    expiresAt: null,
    graceEndsAt: null,
    daysLeft: null,
    message,
    isUnlimited: false,
    frozenDaysLeft: null,
    ...extra,
  };
}

export function resolveSubscription(
  company: SubscriptionCompanyInfo,
  defaults: SubscriptionDefaults = SUBSCRIPTION_DEFAULTS,
  now: Date = new Date(),
): SubscriptionSnapshot {
  // 1. Arxivlangan — muddatdan qat'i nazar hamma narsadan ustun.
  if (!company.isActive) {
    return snapshot(
      SubscriptionState.ARCHIVED,
      SubscriptionAccessMode.BLOCKED,
      SubscriptionSeverity.CRITICAL,
      'Korxona arxivlangan. Tizimdan foydalanish yopilgan.',
    );
  }

  // 2. Shartnoma bekor qilingan — terminal holat, tiklash faqat super admin orqali.
  if (company.subscriptionStatus === SubscriptionStatus.CANCELLED) {
    return snapshot(
      SubscriptionState.CANCELLED,
      SubscriptionAccessMode.BLOCKED,
      SubscriptionSeverity.CRITICAL,
      'Korxona obunasi bekor qilingan.',
    );
  }

  const expiresAt = toDate(company.subscriptionExpiresAt);
  const isUnlimited = Boolean(company.isUnlimited);

  // 3. Qo'lda to'xtatilgan — ma'lumot qolsin, lekin ish yurmasin.
  if (company.subscriptionStatus === SubscriptionStatus.SUSPENDED) {
    // Qolgan kunlar to'xtatilgan paytga qarab hisoblanadi: soat muzlagan,
    // shuning uchun to'xtab turgan vaqt kunlarni yemaydi.
    const suspendedAt = toDate(company.suspendedAt ?? null);
    const frozenDaysLeft =
      !isUnlimited && expiresAt && suspendedAt
        ? businessDayDiff(suspendedAt, expiresAt)
        : null;

    const frozenNote =
      frozenDaysLeft !== null && frozenDaysLeft >= 0
        ? ` Tiklanganda ${frozenDaysLeft} kun saqlanib qoladi.`
        : '';

    return snapshot(
      SubscriptionState.SUSPENDED,
      SubscriptionAccessMode.READ_ONLY,
      SubscriptionSeverity.CRITICAL,
      "Obuna to'xtatilgan — tizim faqat ko'rish rejimida." + frozenNote,
      { expiresAt, isUnlimited, frozenDaysLeft },
    );
  }

  const isTrial = company.subscriptionStatus === SubscriptionStatus.TRIAL;

  // 4. Cheksiz rejim yoki muddat umuman qo'yilmagan — ogohlantirish bo'lmaydi.
  //    `expiresAt` saqlanib qoladi: cheksizlik bekor qilinsa o'sha sana qaytadi.
  if (isUnlimited || !expiresAt) {
    return snapshot(
      isTrial ? SubscriptionState.TRIAL : SubscriptionState.ACTIVE,
      SubscriptionAccessMode.FULL,
      SubscriptionSeverity.NONE,
      null,
      { expiresAt, isUnlimited: true },
    );
  }

  const graceDays = Math.max(
    0,
    company.graceDays ?? defaults.graceDays,
  );
  const graceEndsAt = new Date(expiresAt.getTime() + graceDays * DAY_MS);
  const daysLeft = businessDayDiff(now, expiresAt);
  const base = { expiresAt, graceEndsAt, daysLeft };
  const dateLabel = businessDateLabel(expiresAt);
  const subject = isTrial ? 'Sinov muddati' : 'Obuna muddati';

  // 5. Muddat o'tdi.
  if (now.getTime() >= expiresAt.getTime()) {
    // 5a. Imtiyozli muhlat — ish to'xtamaydi, faqat qattiq ogohlantiriladi.
    if (now.getTime() < graceEndsAt.getTime()) {
      const graceLeft = Math.max(0, businessDayDiff(now, graceEndsAt));
      return snapshot(
        SubscriptionState.GRACE,
        SubscriptionAccessMode.FULL,
        SubscriptionSeverity.CRITICAL,
        `${subject} ${dateLabel} kuni tugadi. Imtiyozli muhlat: yana ${graceLeft} kun. To'lov qilinmasa tizim faqat ko'rish rejimiga o'tadi.`,
        base,
      );
    }

    // 5b. Muhlat ham tugadi — yozuv yopiladi, o'qish ochiq qoladi.
    return snapshot(
      SubscriptionState.EXPIRED,
      SubscriptionAccessMode.READ_ONLY,
      SubscriptionSeverity.CRITICAL,
      `${subject} ${dateLabel} kuni tugagan — tizim faqat ko'rish rejimida. Yangi buyurtma va to'lov qabul qilinmaydi.`,
      base,
    );
  }

  // 6. Muddat hali bor, lekin ogohlantirish oynasidan tashqarida.
  if (daysLeft > defaults.warnDays) {
    return snapshot(
      isTrial ? SubscriptionState.TRIAL : SubscriptionState.ACTIVE,
      SubscriptionAccessMode.FULL,
      SubscriptionSeverity.NONE,
      null,
      base,
    );
  }

  // 7. Tugash yaqin — daraja qolgan kunga qarab.
  const severity =
    daysLeft <= 1
      ? SubscriptionSeverity.CRITICAL
      : daysLeft <= 3
        ? SubscriptionSeverity.WARNING
        : SubscriptionSeverity.INFO;

  const remaining =
    daysLeft === 0 ? 'bugun tugaydi' : `${daysLeft} kundan keyin tugaydi`;

  return snapshot(
    SubscriptionState.EXPIRING_SOON,
    SubscriptionAccessMode.FULL,
    severity,
    `${subject} ${remaining} (${dateLabel}). To'lovni kechiktirmang.`,
    base,
  );
}

/** Yozuv so'rovlari (POST/PATCH/DELETE) ruxsat etilganmi. */
export function canWrite(snapshotValue: SubscriptionSnapshot): boolean {
  return snapshotValue.mode === SubscriptionAccessMode.FULL;
}

/** Umuman tizimga kira oladimi (o'qish ham). */
export function canRead(snapshotValue: SubscriptionSnapshot): boolean {
  return snapshotValue.mode !== SubscriptionAccessMode.BLOCKED;
}
