import {
  CallDirection,
  CallStatus,
  TelephonyProviderKind,
} from '../../../common/enums';

/** Korxonaning provayderdagi hisob ma'lumotlari. */
export type TelephonyCredentials = {
  apiKey: string;
  apiSecret: string;
};

/**
 * Provayderning xom webhook so'rovi. Adapter faqat shu ma'lumotni ko'radi —
 * yadro kod HTTP tafsilotlarini bilmaydi.
 */
export type RawWebhookRequest = {
  /** Kichik harfga keltirilgan sarlavhalar. */
  headers: Record<string, string | undefined>;
  /** Parse qilingan tana (form-urlencoded yoki JSON). */
  body: Record<string, unknown>;
  /** Query parametrlar. */
  query: Record<string, unknown>;
  /** Webhook endpoint yo'li — ba'zi provayderlar imzoga qo'shadi. */
  path: string;
};

/** Qo'ng'iroqning bir hodisasi — barcha provayderlar uchun umumiy shakl. */
export type NormalizedCallEvent = {
  /**
   * `start` — qo'ng'iroq boshlandi (javob berilmagan)
   * `answer` — javob berildi
   * `end` — tugadi (yakuniy status va davomiylik shu yerda)
   * `record` — yozuv fayli tayyor
   */
  type: 'start' | 'answer' | 'end' | 'record';
  externalId: string;
  direction: CallDirection;
  callerNumber: string;
  calleeNumber: string | null;
  internalExtension: string | null;
  occurredAt: Date;
  status?: CallStatus;
  durationSec?: number;
  /** Zadarma: `call_id_with_rec` — yozuv fayli identifikatori. */
  recordingId?: string | null;
  /**
   * «Bu qo'ng'iroqda yozuv bo'lishi kerak» — lekin `call_id_with_rec` hali
   * kelmagan. Zadarma buni chiquvchi qo'ng'iroqlarda umuman yubormasligi
   * mumkin, shuning uchun javob berilgan qo'ng'iroq ham nomzod hisoblanadi.
   * Yozuv `pbx_call_id` orqali so'raladi.
   */
  isRecorded?: boolean;
  raw: Record<string, unknown>;
};

/**
 * `zd_echo` kabi tekshiruv so'rovlari uchun: provayder URL'ni saqlashdan oldin
 * ma'lum bir javobni kutadi. Adapter shuni qaytaradi, controller esa xom
 * matn sifatida javob beradi.
 */
export type WebhookChallenge = { challenge: string };

/**
 * Yozuv havolasini so'rash natijasi.
 *
 * `missing` va `retry` ni ajratish shart: birinchisida qayta urinish mantiqsiz
 * (yozuv umuman yo'q — masalan korxonada yozib olish yoqilmagan), ikkinchisida
 * esa fayl hali tayyor emas yoki tarmoq uzilgan va keyinroq olinadi.
 */
export type RecordingLink =
  | { status: 'ok'; url: string }
  | { status: 'missing' }
  | { status: 'retry'; reason: string };

/**
 * Provayder tarixidan olingan TUGAGAN qo'ng'iroq.
 *
 * Webhook «jonli» oqim: server o'chgan, tarmoq uzilgan yoki imzo qoidasi mos
 * kelmagan paytdagi qo'ng'iroqlar shunchaki yo'qoladi. Provayderda esa ular
 * qoladi — shu tur o'sha tarixni qaytarib olish uchun. Hodisa emas, butun
 * qo'ng'iroq: statistika satri qo'ng'iroqning yakuniy holatini beradi.
 */
export type ProviderCallRecord = {
  externalId: string;
  direction: CallDirection;
  status: CallStatus;
  callerNumber: string;
  calleeNumber: string | null;
  internalExtension: string | null;
  startedAt: Date;
  durationSec: number;
  recordingId: string | null;
  isRecorded: boolean;
  raw: Record<string, unknown>;
};

export type CallHistoryRange = {
  from: Date;
  to: Date;
};

export type CallbackRequest = {
  /** Xodimning ichki raqami. */
  from: string;
  /** Chaqiriladigan tashqi raqam. */
  to: string;
};

/**
 * Provayder adapteri. Yangi provayder qo'shish = shu interfeysning yangi
 * implementatsiyasi. Qolgan kod (mijozni topish, yozuv, hisobot) o'zgarmaydi.
 */
export interface TelephonyProviderAdapter {
  readonly kind: TelephonyProviderKind;

  /**
   * URL saqlashdagi tekshiruv so'rovi bo'lsa — javobni qaytaradi.
   * Aks holda `null` (demak bu oddiy hodisa so'rovi).
   */
  resolveChallenge(request: RawWebhookRequest): WebhookChallenge | null;

  /**
   * Imzoni tekshiradi. `false` bo'lsa so'rov rad etiladi — aks holda
   * webhook manzilini bilgan har kim soxta qo'ng'iroq yozdira oladi.
   */
  verifySignature(
    request: RawWebhookRequest,
    credentials: TelephonyCredentials,
  ): boolean;

  /** Xom payloadni umumiy shaklga o'giradi. Tanilmagan hodisada `null`. */
  parseEvent(request: RawWebhookRequest): NormalizedCallEvent | null;

  /** Click-to-call: provayder avval xodimga, keyin mijozga qo'ng'iroq qiladi. */
  requestCallback(
    credentials: TelephonyCredentials,
    request: CallbackRequest,
  ): Promise<void>;

  /**
   * Yozuv faylining vaqtinchalik havolasi.
   * `recordingId` — `call_id_with_rec`; ishlamasa `pbxCallId` sinanadi.
   */
  getRecordingUrl(
    credentials: TelephonyCredentials,
    recordingId: string | null,
    pbxCallId?: string | null,
  ): Promise<RecordingLink>;

  /**
   * Berilgan oraliqdagi qo'ng'iroqlar tarixi.
   *
   * Webhook yo'qotgan qo'ng'iroqlarni tiklash uchun. Provayder oraliqni
   * cheklashi mumkin (Zadarma — 30 kun), shuning uchun chaqiruvchi uzun
   * oraliqni o'zi bo'lakka bo'ladi.
   */
  fetchCallHistory(
    credentials: TelephonyCredentials,
    range: CallHistoryRange,
  ): Promise<ProviderCallRecord[]>;
}
