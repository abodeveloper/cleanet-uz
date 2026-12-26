import type { AddonLeg } from '../common/utils/service-addons.util';
import { Column, Entity, Index, JoinColumn, ManyToOne } from 'typeorm';
import { Announcement } from './announcement.entity';
import { Article } from './article.entity';
import { BaseTenantEntity } from '../common/entities/base-tenant.entity';
import { Customer } from './customer.entity';
import { Order } from './order.entity';
import { User } from './user.entity';

/**
 * MUROJAAT — odamning bitta qiziqishi («Murojaatlar» sahifasi): botdan
 * so'rov, javobsiz qo'ng'iroq, operator yozgan qo'ng'iroq natijasi va
 * rejalashtirilgan qayta qo'ng'iroq (`source`). Odam `customers` da
 * saqlanadi, bosqichi buyurtmalardan hisoblanadi (`customer-stage.util`).
 *
 * 2026-11-19 gacha sotuv qo'ng'iroqlari alohida edi (`customer_follow_ups`,
 * «Qo'ng'iroqlar → Reja»); endi bitta operator navbati va bitta voronka.
 * Sifat qo'ng'iroqlari `customer_follow_ups` da qoladi.
 */
export const ORDER_REQUEST_STATUSES = [
  /** Ochiq — qo'ng'iroq kutmoqda (urinishlar yoki qayta qo'ng'iroq bo'lishi mumkin). */
  'pending',
  /** Kelishildi — mijozga buyurtma ochildi (`order_id`). */
  'converted',
  /** Mijoz voz kechdi (`decline_reason` + izoh). */
  'declined',
  /** Soxta yoki xato so'rov — Telegram akkaunt `blocked_until` gacha to'silgan. */
  'fake',
  /** 3 urinishda ham javob bermadi yoki yozishmada jim qoldi — avtomatik yopildi. */
  'unreachable',
  /** Mijozning o'zi botda bekor qildi. */
  'cancelled',
  /**
   * Gaplashildi, lekin bu buyurtma emas (masalan, mavjud buyurtmasi
   * haqida so'radi). Javobsiz qo'ng'iroqlarning ko'pi shunday — busiz
   * operator «voz kechdi» yoki «soxta» ni bosib, voronkani buzardi.
   */
  'not_order',
  /**
   * Shu odamning boshqa ochiq murojaatiga QO'SHILDI (`merged_into_id`) —
   * bitta odam ikki kanaldan yozgan. Yozishma, izoh va eslatmalar o'sha
   * murojaatga ko'chgan; voronkada sanalmaydi (odam bir marta sanaladi).
   */
  'merged',
] as const;

/** So'rov qayerdan kelgan (o'zgarmaydi). */
export const ORDER_REQUEST_SOURCES = [
  'telegram',
  'missed_call',
  /** Operator «Qo'ng'iroqni qayd etish» formasida yozdi (kiruvchi/chiquvchi). */
  'call',
  /** Oldindan rejalashtirilgan qo'ng'iroq (AI tavsiyasi) — hali gaplashilmagan. */
  'outreach',
  /** Instagram Direct xabari (`instagram_messages`) — telefon bo'lmasligi mumkin. */
  'instagram',
  /**
   * Telegram botda AI bilan suhbat — so'rov qoldirmagan bo'lsa ham murojaat
   * (2026-11-19 kelishilgan, Kommo naqshi: yozgan har odam ko'rinsin).
   * Mijoz keyin so'rov yuborsa shu qator `telegram` ga aylanadi.
   */
  'bot_chat',
] as const;
export type OrderRequestSource = (typeof ORDER_REQUEST_SOURCES)[number];
/**
 * KANAL — odam bu safar QANDAY bog'landi (manba emas: «qayerdan bildi»
 * mijozda). Tizim ochgan murojaatda `source` dan kelib chiqadi
 * (`requestChannelSql`), operator yozganida o'zi tanlaydi va `channel`
 * ustunida saqlanadi. Faqat yaratishda yoziladi.
 */
export const CONTACT_CHANNELS = [
  'call',
  'walk_in',
  'telegram',
  'instagram',
  'whatsapp',
  'other',
] as const;
export type ContactChannel = (typeof CONTACT_CHANNELS)[number];

/**
 * Mijoz so'rovni QAYERDA to'ldirdi (`source = 'telegram'` ichida): botdagi
 * qadamlar (`bot`), mijoz ilovasi — Kabinet (`app`) yoki AI suhbatdan tuzilgan
 * qoralama (`ai`, mijoz «Yuborish» ni bosgan). Kanal baribir Telegram, shuning
 * uchun `source` emas — filtr va voronka o'zgarmaydi. Bo'sh — 2026-11-22 dan
 * oldingi yozuv (taxmin qilinmaydi).
 */
export const ORDER_REQUEST_VIA = ['bot', 'app', 'ai'] as const;
export type OrderRequestVia = (typeof ORDER_REQUEST_VIA)[number];

/**
 * Voronka qatori SQL'da: operator yozgan murojaat (`call`) — u tanlagan kanal
 * (qo'ng'iroq, do'konga keldi, WhatsApp …), tizim ochgani — manbasi
 * (javobsiz qo'ng'iroq alohida qator bo'lib qoladi).
 */
export function requestChannelSql(alias = 'r'): string {
  return `CASE WHEN ${alias}.source = 'call' THEN COALESCE(${alias}.channel, 'call') ELSE ${alias}.source END`;
}

/** Mijozning O'ZI yuborgan so'rovlar — botda/Kabinetda faqat shular ko'rinadi. */
export const CUSTOMER_SUBMITTED_SOURCES: OrderRequestSource[] = ['telegram'];

/** «Hozir qo'ng'iroq qilyapti» belgisi shuncha daqiqa ko'rinadi. */
export const ORDER_REQUEST_CALLING_MINUTES = 10;
/** Soxta so'rovdan keyin Telegram akkaunt shuncha kun to'siladi. */
export const ORDER_REQUEST_BLOCK_DAYS = 30;

/** Voz kechish sababi — qo'ng'iroqlar bo'limidagi bilan bir xil kodlar. */
export const ORDER_REQUEST_DECLINE_REASONS = [
  'price',
  'schedule',
  'not_needed',
  'went_elsewhere',
  'out_of_area',
  'other',
] as const;
/**
 * Mijoz o'zi bekor qilganda (bot, Kabinet) — IXTIYORIY sabab, bekor
 * qilingandan KEYIN so'raladi. `mistake` (xato yubordim) yo'qotilgan mijoz
 * EMAS — voronkaga kirmaydi; qolganlari operator sabablari bilan bir kod.
 */
export const CUSTOMER_CANCEL_REASONS = [
  'price',
  'schedule',
  'went_elsewhere',
  'not_needed',
  'mistake',
] as const;
export type CustomerCancelReason = (typeof CUSTOMER_CANCEL_REASONS)[number];

export type OrderRequestDeclineReason =
  | (typeof ORDER_REQUEST_DECLINE_REASONS)[number]
  | 'mistake'
  /** Yozishmada jim qoldi — tizim yopdi (`SILENT_REASON`). */
  | 'silent';

/** Korxona o'zi qo'shgan sabab (`common/settings/lead-decline-reasons.ts`). */
export type OwnDeclineReasonCode = `own_${string}`;

/** Har qo'ng'iroq urinishi — tarix (kim, qachon, nima bo'ldi). */
export type OrderRequestAttempt = {
  at: string;
  byId: string | null;
  byName: string | null;
  /** `call_in` — mijoz o'zi qo'ng'iroq qildi, operator «Qo'ng'iroq keldi» bilan ochdi. */
  result: 'no_answer' | 'callback' | 'call_in';
  callbackAt?: string | null;
};
export type OrderRequestStatus = (typeof ORDER_REQUEST_STATUSES)[number];

export type OrderRequestWhen = 'today' | 'tomorrow' | 'agree';

/**
 * `detail` — mijoz yozgan miqdor: «2 ta · 3,4×5,2; 2×3 m», «3 dona» (Kabinet
 * formasi; boshqa kanallarda yo'q). Operator ham, mijoz ham shuni ko'radi.
 */
export type OrderRequestService = {
  id: string;
  /** XIZMAT nomi («Gilam yuvish») — narx va operator ishi shu bilan. */
  name: string;
  /** BUYUM nomi («Gilam») — so'rov paytida muzlatiladi; eski yozuvda yo'q. */
  itemName?: string | null;
  detail?: string | null;
  /** Tahrir formasi uchun xom miqdor (Kabinet). */
  sizes?: { w: number; l: number }[];
  count?: number;
  /** Kilogrammli xizmatda mijoz aytgan DONA (`count` u yerda — kilogramm). */
  pieces?: number;
  /** Mijoz belgilagan qo'shimcha xizmatlar (nomi va narxi u ko'rgan paytdagi). */
  addons?: { id: string; name: string; price: number; leg: AddonLeg }[];
};

/** AI operatorga: yozishma mazmuni va AI to'ldirgan maydonlar (`lead-brief-rules.ts`). */
export type OrderRequestAiBrief = {
  /** Oxirgi o'qilgan xabar vaqti (ISO). */
  covers: string;
  at: string;
  summary: {
    wants: string | null;
    agreed: string | null;
    open: string | null;
  } | null;
  /** AI yozgan qiymatlar: keyin faqat O'ZI yozganini yangilaydi. */
  filled: { services?: string; addressText?: string; on?: string };
};

@Entity('customer_order_requests')
@Index(['companyId', 'status', 'createdAt'])
@Index(['companyId', 'customerId'])
// Odamni chat va Instagram bo'yicha topish — migratsiya `LeadPersonIndexes`.
@Index('IDX_order_requests_company_chat', ['companyId', 'chatId'], {
  where: '"chat_id" IS NOT NULL',
})
@Index(
  'IDX_order_requests_company_instagram',
  ['companyId', 'instagramSenderId'],
  { where: '"instagram_sender_id" IS NOT NULL' },
)
export class CustomerOrderRequest extends BaseTenantEntity {
  /** Soxta so'rov bilan yaratilgan mijoz o'chirilsa — null (so'rov tarixda qoladi). */
  @Column({ name: 'customer_id', type: 'uuid', nullable: true })
  customerId: string | null;

  @ManyToOne(() => Customer, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'customer_id' })
  customer: Customer | null;

  /** Yuborilgan paytdagi ism/raqam — mijoz o'chirilsa ham kim yozgani ko'rinsin. */
  @Column({
    name: 'customer_name',
    type: 'varchar',
    length: 255,
    nullable: true,
  })
  customerName: string | null;

  @Column({
    name: 'customer_phone',
    type: 'varchar',
    length: 32,
    nullable: true,
  })
  customerPhone: string | null;

  /** Instagram yuboruvchisi (IGSID) va qaysi hisobimizga yozgani. */
  @Column({
    name: 'instagram_sender_id',
    type: 'varchar',
    length: 64,
    nullable: true,
  })
  instagramSenderId: string | null;

  @Column({
    name: 'instagram_account_id',
    type: 'varchar',
    length: 64,
    nullable: true,
  })
  instagramAccountId: string | null;

  @Column({
    name: 'instagram_username',
    type: 'varchar',
    length: 100,
    nullable: true,
  })
  instagramUsername: string | null;

  /**
   * Profil surati — Meta CDN havolasi (bir necha kunda eskiradi), shuning
   * uchun `instagram_profile_at` bilan: suhbat ochilganda sutkadan eski
   * bo'lsa fonda yangilanadi. Faylni o'zimizga yuklamaymiz.
   */
  @Column({ name: 'instagram_profile_pic', type: 'text', nullable: true })
  instagramProfilePic: string | null;

  @Column({ name: 'instagram_profile_at', type: 'timestamptz', nullable: true })
  instagramProfileAt: Date | null;

  /** Qaysi Telegram chatdan — javob yuborish va soxta bo'lsa to'sish uchun. */
  @Column({ name: 'chat_id', type: 'varchar', length: 64, nullable: true })
  chatId: string | null;

  /**
   * `telegram` — mijoz botdan yubordi; `missed_call` — javobsiz kiruvchi
   * qo'ng'iroqdan tizim ochdi (`MissedCallRequestsService`); `call` —
   * operator qo'ng'iroq natijasini yozdi (`recordOperatorCall`). O'zgarmaydi.
   */
  @Column({ type: 'varchar', length: 16, default: 'telegram' })
  source: string;

  /** Mijoz so'rovni qayerda to'ldirdi (`ORDER_REQUEST_VIA`); faqat `telegram` da. */
  @Column({ type: 'varchar', length: 8, nullable: true })
  via: OrderRequestVia | null;

  /**
   * Mijoz bot yoki Kabinetda kiritgan promokod (yuborishda tekshirilgan).
   * Murojaat buyurtmaga bog'langanda qo'llanadi (`applyRequestPromotions`).
   */
  @Column({ name: 'promo_code', type: 'varchar', length: 32, nullable: true })
  promoCode: string | null;

  /**
   * Mijoz so'rovni YUBORGAN payt. Botdagi AI suhbatidan ochilgan murojaat
   * so'rovga aylansa `created_at` suhbat boshida qoladi — tarixda so'rov
   * kartasi yuborilgan joyida tursin.
   */
  @Column({ name: 'submitted_at', type: 'timestamptz', nullable: true })
  submittedAt: Date | null;

  /** Operator tanlagan kanal (`CONTACT_CHANNELS`); tizim ochganda bo'sh. */
  @Column({ type: 'varchar', length: 16, nullable: true })
  channel: ContactChannel | null;

  /** Shu so'rovga yozilgan javobsiz kiruvchi qo'ng'iroqlar soni. */
  @Column({ name: 'missed_calls', type: 'int', default: 0 })
  missedCalls: number;

  @Column({ name: 'last_missed_call_at', type: 'timestamptz', nullable: true })
  lastMissedCallAt: Date | null;

  @Column({ type: 'varchar', length: 16, default: 'pending' })
  status: OrderRequestStatus;

  /** Mijoz shu so'rov bilan bazaga YANGI yozildi (botdan birinchi marta). */
  @Column({ name: 'new_customer', type: 'boolean', default: false })
  newCustomer: boolean;

  /** Mijoz tanlagan bajarish turi (`workshop` | `on_site`); bilmasa null. */
  @Column({
    name: 'fulfillment_mode',
    type: 'varchar',
    length: 16,
    nullable: true,
  })
  fulfillmentMode: string | null;

  /**
   * Mijoz tanlagan buyurtma turi (`standard` | `express`) — faqat Kabinet
   * formasida, sexda va tezkor narxi bor xizmatda so'raladi. Aks holda null.
   */
  @Column({ name: 'order_type', type: 'varchar', length: 16, nullable: true })
  orderType: string | null;

  /** Tanlangan xizmatlar — nomi bilan muzlatiladi (xizmat keyin o'zgarishi mumkin). */
  @Column({ type: 'jsonb', default: () => "'[]'::jsonb" })
  services: OrderRequestService[];

  @Column({
    name: 'location_lat',
    type: 'decimal',
    precision: 10,
    scale: 7,
    nullable: true,
  })
  locationLat: string | null;

  @Column({
    name: 'location_lng',
    type: 'decimal',
    precision: 10,
    scale: 7,
    nullable: true,
  })
  locationLng: string | null;

  @Column({ name: 'address_text', type: 'text', nullable: true })
  addressText: string | null;

  @Column({
    name: 'preferred_when',
    type: 'varchar',
    length: 16,
    default: 'agree',
  })
  preferredWhen: OrderRequestWhen;

  /**
   * Yozishmada aytilgan ANIQ kun (Toshkent, `YYYY-MM-DD`) va soat (`HH:MM`).
   * `preferredWhen` («bugun / ertaga») so'rov yuborilgan kunga nisbatan — bir
   * necha kunlik suhbatda u o'tib ketgan kunni ko'rsatardi.
   */
  @Column({ name: 'preferred_on', type: 'date', nullable: true })
  preferredOn: string | null;

  @Column({ name: 'preferred_time', type: 'varchar', length: 5, nullable: true })
  preferredTime: string | null;

  /** AI yig'gan qisqa mazmun va u to'ldirgan maydonlar. */
  @Column({ name: 'ai_brief', type: 'jsonb', nullable: true })
  aiBrief: OrderRequestAiBrief | null;

  /** Jim qolgan mijozga yuborilgan bitta eslatma payti (`LeadNudgeService`). */
  @Column({ name: 'nudged_at', type: 'timestamptz', nullable: true })
  nudgedAt: Date | null;

  @Column({ type: 'text', nullable: true })
  comment: string | null;

  @Column({ name: 'order_id', type: 'uuid', nullable: true })
  orderId: string | null;

  @ManyToOne(() => Order, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'order_id' })
  order: Order | null;

  @Column({ name: 'handled_by_id', type: 'uuid', nullable: true })
  handledById: string | null;

  @ManyToOne(() => User, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'handled_by_id' })
  handledBy: User | null;

  @Column({ name: 'handled_at', type: 'timestamptz', nullable: true })
  handledAt: Date | null;

  /** Operator izohi (voz kechish / soxta sababi matni). */
  @Column({ name: 'reject_reason', type: 'text', nullable: true })
  rejectReason: string | null;

  @Column({
    name: 'decline_reason',
    type: 'varchar',
    length: 32,
    nullable: true,
  })
  declineReason: OrderRequestDeclineReason | OwnDeclineReasonCode | null;

  @Column({ type: 'int', default: 0 })
  attempts: number;

  @Column({ name: 'attempt_log', type: 'jsonb', default: () => "'[]'::jsonb" })
  attemptLog: OrderRequestAttempt[];

  @Column({ name: 'calling_by_id', type: 'uuid', nullable: true })
  callingById: string | null;

  @ManyToOne(() => User, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({ name: 'calling_by_id' })
  callingBy: User | null;

  @Column({ name: 'calling_at', type: 'timestamptz', nullable: true })
  callingAt: Date | null;

  @Column({ name: 'callback_at', type: 'timestamptz', nullable: true })
  callbackAt: Date | null;

  /** «Keyinroq» sababi (`FollowUpDeferReason` kodlari). */
  /** Qaysi reklamadan kelgan (bot havolasi yoki reklama raqami). */
  @Column({ name: 'campaign_id', type: 'uuid', nullable: true })
  campaignId: string | null;

  /**
   * Instagram reklamasidan kelgan Direct — Meta'ning reklama ID si
   * (`message.referral.ad_id`). Reklamaga bog'lanmagan bo'lsa rahbar
   * «Reklama» sahifasida bir marta bog'laydi; tizim taxmin qilmaydi.
   */
  @Column({ name: 'ad_id', type: 'varchar', length: 64, nullable: true })
  adId: string | null;

  @Column({ name: 'defer_reason', type: 'varchar', length: 32, nullable: true })
  deferReason: string | null;

  /**
   * Birinchi marta GAPLASHILGAN payt (javob tezligi). Javob bermagan urinish
   * gaplashish emas; operator o'zi yozgan qo'ng'iroqda — yaratilish payti.
   */
  @Column({ name: 'first_contact_at', type: 'timestamptz', nullable: true })
  firstContactAt: Date | null;

  /**
   * Instagram AI agenti murojaatni operatorga o'tkazdi (mijoz odam so'radi,
   * AI javob bera olmadi, chegara) — shundan keyin AI bu murojaatda jim.
   */
  @Column({ name: 'ai_handoff_at', type: 'timestamptz', nullable: true })
  aiHandoffAt: Date | null;

  @Column({
    name: 'ai_handoff_reason',
    type: 'varchar',
    length: 16,
    nullable: true,
  })
  aiHandoffReason: string | null;

  /**
   * Operator suhbatni AI'ga QAYTARDI — bundan oldingi operator xabarlari AI'ni
   * jim qilmaydi. `ai_paused_at` — operator AI'ni qo'lda to'xtatdi (yozmasdan).
   * Ikkalasidan keyingisi amal qiladi.
   */
  /**
   * Mas'ul operator — navbatdan «Olish» bilan (yoki birinchi amali bilan) oladi.
   * FK ATAYLAB yo'q (xodim o'chsa ham iz qolsin), ism ko'rinishda alohida.
   */
  /** «Mijozlar → Yo'qotilgan» dan rejalashtirilgan qaytarish qo'ng'irog'i. */
  @Column({ type: 'boolean', default: false })
  winback: boolean;

  @Column({ name: 'owner_id', type: 'uuid', nullable: true })
  ownerId: string | null;

  @Column({ name: 'owner_at', type: 'timestamptz', nullable: true })
  ownerAt: Date | null;

  /**
   * Raqam bazadagi BOSHQA (mavjud) mijozga mos keldi — operator «Shu odammi?»
   * ni tasdiqlaguncha belgi turadi (jimgina bog'lash xato odamga olib borgan).
   */
  @Column({ name: 'customer_match_check', type: 'boolean', default: false })
  customerMatchCheck: boolean;

  @Column({ name: 'ai_resumed_at', type: 'timestamptz', nullable: true })
  aiResumedAt: Date | null;

  @Column({ name: 'ai_paused_at', type: 'timestamptz', nullable: true })
  aiPausedAt: Date | null;

  /**
   * Mijoz so'rovni E'LONDAN ochilgan formadan yubordi (Kabinet yoki botdagi
   * «Buyurtma berish», `?ann=`). Nomi o'sha paytdagi nusxa — e'lon o'chsa ham
   * yoki nomi o'zgarsa ham murojaat manbasi saqlanadi. FK — o'chsa SET NULL.
   */
  @Column({ name: 'announcement_id', type: 'uuid', nullable: true })
  announcementId: string | null;

  @ManyToOne(() => Announcement, { nullable: true, onDelete: 'SET NULL', createForeignKeyConstraints: true })
  @JoinColumn({ name: 'announcement_id', foreignKeyConstraintName: 'FK_customer_order_requests_announcement' })
  announcement?: Announcement | null;

  @Column({ name: 'announcement_title', type: 'varchar', length: 120, nullable: true })
  announcementTitle: string | null;

  /** Mijoz so'rovni MAQOLA ostidagi formadan yubordi (`?art=`) — e'lon bilan bir qoida. */
  @Column({ name: 'article_id', type: 'uuid', nullable: true })
  articleId: string | null;

  @ManyToOne(() => Article, { nullable: true, onDelete: 'SET NULL', createForeignKeyConstraints: true })
  @JoinColumn({ name: 'article_id', foreignKeyConstraintName: 'FK_customer_order_requests_article' })
  article?: Article | null;

  @Column({ name: 'article_title', type: 'varchar', length: 120, nullable: true })
  articleTitle: string | null;

  /** `merged` holatida — qaysi murojaatga qo'shilgani. */
  @Column({ name: 'merged_into_id', type: 'uuid', nullable: true })
  mergedIntoId: string | null;

  /** Kim gaplashdi — FK ATAYLAB yo'q (xodim o'chsa ham iz qolsin). */
  @Column({ name: 'first_contact_by_id', type: 'uuid', nullable: true })
  firstContactById: string | null;

  /** Soxta so'rovda — shu chat shu sanagacha botdan buyurtma bera olmaydi. */
  @Column({ name: 'blocked_until', type: 'timestamptz', nullable: true })
  blockedUntil: Date | null;
}
