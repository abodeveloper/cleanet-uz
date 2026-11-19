/** Mijoz botdan yuborgan buyurtma so'rovi (`GET /order-requests`). */
export type OrderRequestStatus =
  | 'pending'
  | 'converted'
  | 'declined'
  | 'fake'
  | 'unreachable'
  | 'cancelled'
  /** Gaplashildi, lekin buyurtma emas. */
  | 'not_order';
/**
 * `telegram` — mijoz botdan; `missed_call` — javobsiz qo'ng'iroqdan tizim
 * ochgan; `call` — operator qo'ng'iroq natijasini yozgan; `outreach` —
 * oldindan rejalashtirilgan qo'ng'iroq (AI tavsiyasi).
 */
export const ORDER_REQUEST_SOURCES = [
  'telegram',
  'missed_call',
  'call',
  'outreach',
  /** Instagram Direct — telefon bo'lmasligi mumkin, javob Direct'da. */
  'instagram',
] as const;
export type OrderRequestSource = (typeof ORDER_REQUEST_SOURCES)[number];

/** Operator qo'ng'irog'idan yoki rejadan — mijoz hech narsa tanlamagan. */
export function isOperatorCallSource(source: string): boolean {
  return source === 'call' || source === 'outreach';
}
export type OrderRequestWhen = 'today' | 'tomorrow' | 'agree';

/** Lead bosqichi — backend `lead-pipeline.ts` bilan bir xil tartibda. */
export const LEAD_STAGES = ['new', 'ai', 'ready', 'working', 'later', 'closed'] as const;
export type LeadStage = (typeof LEAD_STAGES)[number];
export const LEAD_TEMPERATURES = ['hot', 'warm', 'cold'] as const;
export type LeadTemperature = (typeof LEAD_TEMPERATURES)[number];
export type OrderRequestView = 'open' | 'closed';

export const ORDER_REQUEST_DECLINE_REASONS = [
  'price',
  'schedule',
  'not_needed',
  'went_elsewhere',
  'out_of_area',
  'other',
] as const;
export type OrderRequestDeclineReason =
  (typeof ORDER_REQUEST_DECLINE_REASONS)[number];

export type OrderRequestAttempt = {
  at: string;
  byId: string | null;
  byName: string | null;
  result: 'no_answer' | 'callback';
  callbackAt?: string | null;
};

export interface OrderRequest {
  id: string;
  status: OrderRequestStatus;
  source: OrderRequestSource | string;
  /** Lead jarayoni (serverda hisoblanadi). */
  stage?: LeadStage;
  temperature?: LeadTemperature;
  /** Toifani operator qo'lda qo'ygan. */
  temperatureManual?: boolean;
  /** Mas'ul operator (navbatdan «Olish»). */
  owner?: { id: string; fullName: string | null } | null;
  /** Raqam bazadagi boshqa mijozga mos keldi — «Shu odammi?». */
  customerMatchCheck?: boolean;
  /** Shu so'rovga yozilgan javobsiz qo'ng'iroqlar soni va oxirgisi. */
  missedCalls?: number;
  lastMissedCallAt?: string | null;
  /** Instagram Direct murojaati (`source = instagram`). */
  instagram?: {
    username: string | null;
    /** Profil surati (Meta havolasi — eskirishi mumkin, xatoda bosh harf). */
    profilePic?: string | null;
    /** AI agenti suhbatni operatorga o'tkazdi. */
    aiHandoffAt?: string | null;
    aiHandoffReason?: 'operator' | 'failed' | 'limit' | null;
  } | null;
  createdAt: string;
  fulfillmentMode: 'workshop' | 'on_site' | null;
  services: { id: string; name: string }[];
  location: { lat: number; lng: number } | null;
  /** Joy xizmat hududidan tashqarida — sexdan necha km (`null` — ichkarida yoki hukm yo'q). */
  outsideAreaKm?: number | null;
  addressText: string | null;
  preferredWhen: OrderRequestWhen;
  comment: string | null;
  /** Operator izohi (voz kechish / soxta). */
  note: string | null;
  declineReason: OrderRequestDeclineReason | null;
  attempts: number;
  maxAttempts: number;
  attemptLog: OrderRequestAttempt[];
  callbackAt: string | null;
  /** «Keyinroq» sababi (`FOLLOW_UP_DEFER_REASONS`). */
  deferReason?: string | null;
  /** Birinchi marta gaplashilgan payt (javob tezligi). */
  firstContactAt?: string | null;
  calling: { id: string; fullName: string; at: string } | null;
  blockedUntil: string | null;
  handledAt: string | null;
  handledBy: { id: string; fullName: string } | null;
  order: { id: string; orderNumber: number } | null;
  customer: {
    id: string | null;
    fullName: string;
    phoneNumber: string;
    address: string | null;
    /** Shu so'rov bilan bazaga yangi yozilgan mijoz. */
    isNew: boolean;
    /** Soxta so'rov tozalangach mijoz yozuvi yo'q. */
    removed: boolean;
    /** Notanish raqamdan qo'ng'iroq — odam hali bazada yo'q. */
    unknown?: boolean;
    ordersCount: number;
    debt: number;
  };
}

export interface OrderRequestCounts {
  open: number;
  closed: number;
  /** Hozir qilinadigan (kelajakdagi qayta qo'ng'iroqsiz) — badge shu. */
  due: number;
}

export type OrderRequestOutcomeInput = (
  | { result: 'no_answer' }
  | {
      result: 'callback';
      callbackAt: string;
      /** «Keyinroq» sababi (`FOLLOW_UP_DEFER_REASONS`). */
      deferReason?: string;
      note?: string;
    }
  | { result: 'declined'; declineReason: OrderRequestDeclineReason; note?: string }
  | { result: 'not_order'; note?: string }
  | { result: 'fake'; note?: string }
) & {
  /** Ismsiz odam — gaplashib bilingan ism (ixtiyoriy). */
  customerName?: string;
};

/** Murojaatdagi Instagram suhbati (`GET /order-requests/:id/instagram`). */
export interface InstagramThread {
  username: string | null;
  /** Mijozning oxirgi xabaridan `replyWindowHours` o'tmagan — javob mumkin. */
  canReply: boolean;
  replyWindowHours: number;
  /** AI agenti hozir javob beryapti (operator yozsa jim bo'ladi). */
  aiActive?: boolean;
  /** Korxona Instagram AI'ni yoqqan — «AI'ni to'xtatish / qaytarish» tugmasi. */
  aiAvailable?: boolean;
  /** AI oxirgi xabarga javob bera olmadi — nega (`detail` faqat rahbarga). */
  aiIssue?: { outcome: string; detail: string | null; at: string } | null;
  /** AI hozir javob yozyapti. */
  aiTyping?: boolean;
  messages: {
    id: string;
    direction: 'in' | 'out';
    text: string | null;
    attachments: { type: string; url: string | null }[];
    sentAt: string;
    sentById: string | null;
    /** AI agenti yozgan javob. */
    byAi?: boolean;
    /** Mijoz bu chiquvchi xabarni ko'rgan payt. */
    readAt?: string | null;
  }[];
}

/** «Yozishmalar» ko'rinishlari (backend `CONVERSATION_VIEWS`). */
export const CONVERSATION_VIEWS = [
  'waiting',
  'unassigned',
  'mine',
  'handoff',
  'ai',
  'later',
  'open',
  'closed',
] as const;
export type ConversationView = (typeof CONVERSATION_VIEWS)[number];
export type ConversationCounts = Record<Exclude<ConversationView, 'closed'>, number>;

/** Suhbatlar ro'yxatining bitta qatori. */
export type ConversationItem = {
  id: string;
  status: string;
  name: string | null;
  username: string | null;
  profilePic: string | null;
  phone: string | null;
  owner: { id: string; fullName: string } | null;
  stage: LeadStage;
  temperature: LeadTemperature;
  aiActive: boolean;
  /** «Operator kerak» sababi, bo'lmasa null. */
  handoff: string | null;
  callbackAt: string | null;
  /** Mijoz javob kutyapti — qachondan beri (javobdan keyingi birinchi xabari). */
  waitingSince: string | null;
  lastMessage: {
    text: string | null;
    direction: 'in' | 'out';
    byAi: boolean;
    sentAt: string;
    hasAttachment: boolean;
  } | null;
};

export type ConversationList = {
  items: ConversationItem[];
  hasMore: boolean;
  counts: ConversationCounts;
  /** Javob muddati, daqiqa (0 — o'chiq). */
  slaMinutes: number;
};

/** Ichki izoh — faqat xodimlar ko'radi. */
export type OrderRequestNote = {
  id: string;
  text: string;
  createdAt: string;
  author: { id: string; fullName: string } | null;
};

export type QuickReply = { id: string; title: string; text: string };
