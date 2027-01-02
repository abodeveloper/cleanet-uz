import type { CustomerPerks } from '@/modules/customers/types/customer.types';
/** Mijoz botdan yuborgan buyurtma so'rovi (`GET /order-requests`). */
export type OrderRequestStatus =
  | 'pending'
  | 'converted'
  | 'declined'
  | 'fake'
  | 'unreachable'
  | 'cancelled'
  /** Gaplashildi, lekin buyurtma emas. */
  | 'not_order'
  /** Shu odamning boshqa murojaatiga qo'shilgan (`mergedIntoId`). */
  | 'merged';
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
  /** Telegram botda AI bilan suhbat — so'rov qoldirmagan bo'lsa ham. */
  'bot_chat',
] as const;
export type OrderRequestSource = (typeof ORDER_REQUEST_SOURCES)[number];

/** Operator qo'ng'irog'idan yoki rejadan — mijoz hech narsa tanlamagan. */
export function isOperatorCallSource(source: string): boolean {
  return source === 'call' || source === 'outreach';
}
export type OrderRequestWhen = 'today' | 'tomorrow' | 'agree';

/** Murojaat holati — backend `lead-pipeline.ts` bilan bir xil tartibda. */
export const LEAD_STAGES = ['new', 'ai', 'working', 'later', 'closed'] as const;
export type LeadStage = (typeof LEAD_STAGES)[number];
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
  | (typeof ORDER_REQUEST_DECLINE_REASONS)[number]
  // Mijoz o'zi bekor qilganda (bot, Kabinet) — operator ro'yxatida yo'q.
  | 'mistake'
  // Yozishmada jim qoldi — tizim yopdi.
  | 'silent'
  // Korxona o'zi qo'shgan sabab (nomi — `useDeclineReasons`).
  | `own_${string}`;

export type OrderRequestAttempt = {
  at: string;
  byId: string | null;
  byName: string | null;
  /** `call_in` — mijoz o'zi qo'ng'iroq qildi («Qo'ng'iroq keldi»). */
  result: 'no_answer' | 'callback' | 'call_in';
  callbackAt?: string | null;
};

export interface OrderRequestBrief {
  /** Shu paytgacha bo'lgan xabarlar o'qilgan. */
  covers: string;
  summary: { wants: string | null; agreed: string | null; open: string | null } | null;
  /** «Nima xohlaydi» ni AI to'ldirgan — operator tekshirsin. */
  filled: boolean;
}

export interface OrderRequest {
  id: string;
  status: OrderRequestStatus;
  source: OrderRequestSource | string;
  /** Telegram so'rovi qayerda to'ldirildi; eski yozuvda `null`. */
  via?: 'bot' | 'app' | 'ai' | null;
  /** E'londan ochilgan formadan yuborilgan — qaysi e'lon (nomi nusxa). */
  announcement?: { id: string; title: string } | null;
  /** Maqola ostidagi formadan yuborilgan. */
  article?: { id: string; title: string } | null;
  /** Mijoz so'rovni yuborgan payt (eskisida yo'q — `createdAt`). */
  submittedAt?: string | null;
  /** «Murojaatlar» ning qaysi bo'limida (faqat bitta murojaat javobida). */
  inboxView?: InboxView | null;
  /** Ikki kanalli murojaatda qaysi kanal qachondan beri javob kutyapti. */
  channelWaiting?: { telegram: string | null; instagram: string | null } | null;
  /** Lead jarayoni (serverda hisoblanadi). */
  stage?: LeadStage;
  /** Mas'ul operator (navbatdan «Olish»). */
  owner?: { id: string; fullName: string | null; avatarUrl?: string | null } | null;
  /** Botdagi chat — yozishma va operator javobi shu chat bo'yicha. */
  chatId?: string | null;
  /** `merged` holatida — qaysi murojaatga qo'shilgani. */
  mergedIntoId?: string | null;
  /** Raqam bazadagi boshqa mijozga mos keldi — «Shu odammi?». */
  customerMatchCheck?: boolean;
  /** Shu so'rovga yozilgan javobsiz qo'ng'iroqlar soni va oxirgisi. */
  missedCalls?: number;
  lastMissedCallAt?: string | null;
  /** AI suhbatni operatorga o'tkazdi (Instagram va bot) — «Operator kerak». */
  aiHandoffAt?: string | null;
  aiHandoffReason?: 'operator' | 'failed' | 'limit' | null;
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
  /** Mijoz Kabinetda tanlagan tur; so'ralmagan bo'lsa `null`. */
  orderType?: 'standard' | 'express' | null;
  /** `detail` — mijoz Kabinetda yozgan miqdor («2 ta · 3,4×5,2; 2×3 m»). */
  /** `name` — xizmat («Gilam yuvish»), `itemName` — buyum («Gilam»; eskisida yo'q). */
  services: {
    id: string;
    name: string;
    itemName?: string | null;
    detail?: string | null;
    sizes?: { w: number; l: number }[];
    count?: number;
    /** Kilogrammli xizmatda aytilgan dona. */
    pieces?: number;
    /** Mijoz belgilagan qo'shimcha xizmatlar (nomi `detail` da ham bor). */
    addons?: { id: string; name: string }[];
  }[];
  location: { lat: number; lng: number } | null;
  /** Joy xizmat hududidan tashqarida — sexdan necha km (`null` — ichkarida yoki hukm yo'q). */
  outsideAreaKm?: number | null;
  addressText: string | null;
  preferredWhen: OrderRequestWhen;
  /** Yozishmada aytilgan aniq kun (`YYYY-MM-DD`) va soat — `preferredWhen` dan ustun. */
  preferredOn?: string | null;
  preferredTime?: string | null;
  /** AI yozishmadan yig'gani (`POST :id/ai-brief`). */
  brief?: OrderRequestBrief | null;
  /** Mijoz so'rovda yozgan promokod — buyurtma ochilganda o'zi qo'llanadi. */
  promoCode?: string | null;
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
  /** «Kim bu?» — faqat bitta murojaat javobida (`GET /order-requests/:id`). */
  profile?: OrderRequestProfile | null;
}

/** Odam haqida qisqa ma'lumot — murojaat kartasining o'ng ustuni. */
export interface OrderRequestProfile {
  /** `customer-stage.util` qoidasi (Qiziqqan / Mijoz / Doimiy / Yo'qotilgan). */
  stage: 'lead' | 'customer' | 'regular' | 'lapsed';
  ordersCount: number;
  lastOrder: { id: string; orderNumber: number; status: string; createdAt: string } | null;
  debt: number;
  debtDueAt: string | null;
  source: string;
  sourceNote: string | null;
  /** Manba haqiqatan so'ralgan (`source_asked_at`) — aks holda ishonchsiz. */
  sourceAsked: boolean;
  campaignName: string | null;
  rating: { avg: number; count: number } | null;
  telegramLinked: boolean;
  phone2: string | null;
  perks?: CustomerPerks;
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
    /** Yozgan xodim (ism va rasm); AI, mijoz yoki Instagram ilovasidan bo'lsa yo'q. */
    sentBy?: { id: string; fullName: string; avatarUrl: string | null } | null;
    /** AI agenti yozgan javob. */
    byAi?: boolean;
    /** Mijoz bu chiquvchi xabarni ko'rgan payt. */
    readAt?: string | null;
  }[];
}

/**
 * «Murojaatlar» — IKKI o'q (backend `request-inbox.ts`, 2026-11-21): DOIRA —
 * kimniki, HOLAT — nima qilish kerak (ochiqlari kesishmaydi).
 */
export const INBOX_SCOPES = ['mine', 'unowned', 'all'] as const;
export type InboxScope = (typeof INBOX_SCOPES)[number];
export const INBOX_VIEWS = ['waiting', 'due', 'later', 'ai', 'working', 'closed'] as const;
export type InboxView = (typeof INBOX_VIEWS)[number];
export type InboxGroup = Exclude<InboxView, 'closed'>;
/** Kanal filtri: Telegram (bot so'rovi + AI suhbati), Instagram, telefon. */
export const INBOX_CHANNELS = ['telegram', 'instagram', 'phone'] as const;
export type InboxChannel = (typeof INBOX_CHANNELS)[number];

export type InboxCounts = {
  /** Tanlangan doira (va mas'ul) ichidagi holatlar — yig'indisi doiradagi ochiqlar. */
  views: Record<Exclude<InboxView, 'closed'>, number>;
  /** Doiralar — ochiq murojaatlar. */
  scopes: Record<InboxScope, number>;
  channels: Record<InboxChannel, number>;
  /** JAVOB KERAK: yozib kutayotganlar va qo'ng'iroq vaqti kelganlar. Hamma joydagi son shu. */
  todo: Record<InboxScope, number>;
  /** Menyu belgisi — rolga qarab (operatorga o'ziniki va mas'ulsiz). */
  badge: number;
  /** Sahifa shu yerda ochiladi — belgi sanagan ish ko'rinadigan joy. */
  start?: { scope: InboxScope; view: InboxView };
};

/** Ochiq murojaatlar hozir kimda (`GET /order-requests/inbox/holders`). */
export type LeadHolder = {
  kind: 'ai' | 'person' | 'nobody';
  ownerId: string | null;
  fullName: string | null;
  avatarUrl: string | null;
  open: number;
  /** Yagona murojaat bo'lsa — uning o'zi. */
  onlyId: string | null;
  names: string[];
};
export type LeadHolders = {
  open: number;
  need: number;
  holders: LeadHolder[];
  morePeople: number;
};

/** Ro'yxat qatori: oddiy murojaat + ro'yxat qo'shimchasi. */
export type InboxItem = OrderRequest & {
  inbox: {
    /** Mijoz javob kutyapti — qachondan beri (`null` — kutmayapti). */
    waitingSince: string | null;
    /** Suhbatni AI olib boryapti. */
    aiActive: boolean;
    /** Ro'yxat sarlavhasi (`view=active`); yopilganlarda `null`. */
    group?: InboxGroup | null;
    /** Oxirgi xabar (Instagram yoki botdagi AI suhbati); boshqa kanalda yo'q. */
    lastMessage: {
      text: string | null;
      direction: 'in' | 'out';
      byAi: boolean;
      /** Javobni yozgan xodim; Instagram ilovasidan yozilgan bo'lsa `null`. */
      by?: { id: string; fullName: string | null } | null;
      at: string;
      hasAttachment: boolean;
    } | null;
  } & ReplyTimes;
};

/** «Kimda qancha» qatori — ochiq murojaatlar bitta mas'ul bo'yicha. */
/**
 * Qachongacha javob kerak (server, `reply-deadline.ts`): muddat faqat ish vaqtida
 * yuradi. `warnAt` — sariq va operatorga xabar, `replyBy` — qizil va rahbarga xabar;
 * `null` — kutmayapti yoki muddat o'chiq.
 */
export type ReplyTimes = { warnAt: string | null; replyBy: string | null };

/** Javob kerak bo'lgan murojaat («Umumiy»). */
export type TodoLead = {
  id: string;
  name: string | null;
  username: string | null;
  phone: string | null;
  kind: 'waiting' | 'due';
  /** Qachondan beri kutyapti yoki va'da qilingan qo'ng'iroq vaqti. */
  since: string;
} & ReplyTimes;

export type InboxTeamLine = {
  open: number;
  waiting: number;
  /** Eng uzoq kutayotgan mijoz qachondan beri (`null` — hech kim kutmayapti). */
  oldestWaitingSince: string | null;
  /** Qayta qo'ng'iroq vaqti o'tganlar. */
  dueOverdue: number;
  /** Javob kerak bo'lganlar, eng uzoq kutgani birinchi. */
  leads: TodoLead[];
};

/** «Umumiy holat» (rahbar, menejer) — `GET /order-requests/inbox/team`. */
export type InboxTeam = {
  unassigned: InboxTeamLine;
  members: (InboxTeamLine & {
    owner: {
      id: string;
      fullName: string | null;
      role: string;
      avatarUrl?: string | null;
      online: boolean;
      lastSeenAt: string | null;
    };
  })[];
  slaMinutes: number;
};

export type InboxList = {
  items: InboxItem[];
  hasMore: boolean;
  counts: InboxCounts;
  /** Joriy ko'rinish (mas'ul, qidiruv bilan) — kanal bo'yicha va jami. */
  viewChannels?: { total: number } & Record<InboxChannel, number>;
  /** Javob muddati, daqiqa (0 — o'chiq). */
  slaMinutes: number;
};

/** Telegram botdagi AI suhbati — faqat o'qish (`GET /order-requests/:id/bot-chat`). */
export type BotChatMessage = {
  id: string;
  question: string;
  /** AI javobi; javob bera olmagan bo'lsa `null` (`outcome` sababi). */
  answer: string | null;
  outcome: string;
  at: string;
};

/** Ichki izoh — faqat xodimlar ko'radi. */
export type OrderRequestNote = {
  id: string;
  text: string;
  createdAt: string;
  author: { id: string; fullName: string } | null;
};

/** `textRu` — ixtiyoriy ruscha matn (mijoz ruscha yozsa shu tushadi). */
export type QuickReply = { id: string; title: string; text: string; textRu?: string };

/** Tez javobga qo'yiladigan korxona ma'lumoti (`{korxona}`, `{telefon}`, `{ish vaqti}`). */
export type QuickReplyVars = {
  company: string | null;
  phone: string | null;
  hours: { uz: string; ru: string } | null;
};

/** Mijoz botga yuborgan fayl — o'zi so'ralganda Telegram'dan olinadi. */
export type ChatMediaView = {
  kind: 'voice' | 'photo' | 'video' | 'document';
  name: string | null;
  /** 20 MB dan katta — faqat Telegram'ning o'zida ochiladi. */
  tooBig: boolean;
};

/** AI yozgan qoralama; bo'lmasa — sababi. */
export type AiDraft = {
  text: string | null;
  reason: 'off' | 'answered' | 'limit' | 'failed' | null;
};

/** Botdagi yozishma (`GET /order-requests/:id/telegram`). */
export type TelegramThread = {
  /** Korxona boti bor va murojaat ochiq — operator javob yoza oladi. */
  canReply: boolean;
  /** Brauzerdagi Kabinet suhbati — javob yozib bo'lmaydi, qo'ng'iroq qilinadi. */
  kabinet?: boolean;
  /** Korxona bot AI'ni yoqqan. */
  aiAvailable: boolean;
  /** Suhbatni hozir AI olib boryapti. */
  aiActive: boolean;
  messages: {
    id: string;
    direction: 'in' | 'out';
    text: string;
    sentAt: string;
    byAi: boolean;
    sentById: string | null;
    /** Yozgan xodim (ism va rasm); AI, mijoz yoki Instagram ilovasidan bo'lsa yo'q. */
    sentBy?: { id: string; fullName: string; avatarUrl: string | null } | null;
    media?: ChatMediaView | null;
  }[];
};

/** Murojaatga qo'yilgan eslatma (`GET /order-requests/:id/reminders`). */
/** Shu odamning boshqa ochiq murojaati (birlashtirish uchun). */
export type OrderRequestDuplicate = {
  id: string;
  source: OrderRequestSource | string;
  createdAt: string;
  hasInstagram: boolean;
  hasTelegram: boolean;
};

export type OrderRequestReminder = {
  id: string;
  text: string;
  dueAt: string;
  author: { id: string; fullName: string };
};

/** Kiruvchi qo'ng'iroq kartasi (`GET /order-requests/call-context/:callId`). */
export interface IncomingCallContext {
  callId: string;
  phone: string;
  status: string;
  operatorId: string | null;
  startedAt: string;
  customer: { id: string; name: string | null; phoneNumber: string } | null;
  openRequest: { id: string; source: OrderRequestSource; createdAt: string } | null;
  ordersCount: number;
  lastOrder: { id: string; orderNumber: number | null; status: string } | null;
}

/** «Qo'ng'iroq keldi» — raqam bo'yicha qidiruv natijasi. */
export interface PhoneLookup {
  phone: string;
  customer: {
    id: string;
    name: string | null;
    ordersCount: number;
    lastOrderNumber: number | null;
    perks?: CustomerPerks;
  } | null;
  openRequest: { id: string; source: string; createdAt: string } | null;
  /** Bugun va kecha raqamsiz yozganlar — raqam bazada bo'lmasa. */
  candidates: Array<{
    id: string;
    source: string;
    name: string | null;
    profilePic: string | null;
    preview: string | null;
    at: string;
  }>;
}

/** «Bosqichlar» ustunlari: ochiq — holat bo'yicha, yopilgan — natija bo'yicha. */
export const BOARD_COLUMNS = ['new', 'ai', 'working', 'later', 'converted', 'lost'] as const;
export type BoardColumn = (typeof BOARD_COLUMNS)[number];

/** `waitingSince` — mijoz javob kutyapti (`null` — kutmayapti). */
export type BoardItem = OrderRequest & { waitingSince: string | null } & ReplyTimes;

/** Operatorning o'z sonlari (`GET /order-requests/my-stages`); `new` — hamma uchun umumiy. */
export interface MyStages {
  new: number;
  working: number;
  workingNeed: number;
  later: number;
  nextCallAt: string | null;
  converted: number;
}

export interface InboxBoard {
  days: number;
  columns: Array<{ key: BoardColumn; count: number; items: BoardItem[] }>;
}

/** «Mijozlar → Yo'qotilgan» — qaytarish holati. */
export type WinbackState = 'none' | 'planned' | 'open' | 'talked' | 'declined';

export interface WinbackItem {
  id: string;
  name: string;
  phone: string | null;
  address: string | null;
  orders: number;
  spent: number;
  typicalGapDays: number;
  silentDays: number;
  overdueDays: number;
  lastOrderAt: string | null;
  state: WinbackState;
  request: {
    id: string;
    status: string;
    ownerName: string | null;
    callbackAt: string | null;
    declineReason: string | null;
    deferReason: string | null;
  } | null;
}

export interface WinbackList {
  total: number;
  states: { none: number; planned: number; talked: number; declined: number };
  /** `revenue` — menejer va operatorga chiqmaydi (korxona tushumi). */
  returned: { count: number; revenue: number | null };
  items: WinbackItem[];
}
