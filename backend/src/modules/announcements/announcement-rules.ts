/**
 * E'lonlar qoidalari — SOF funksiyalar (baza va Telegram'siz).
 *
 * E'lon faqat MIJOZLAR uchun (aksiya, yangilik, ish tartibi). Kanallar:
 * Kabinet — doim; korxona boti — ixtiyoriy, rahbar alohida yoqadi; SMS —
 * faqat alohida `modules/announcement-sms` orqali va faqat ROZI mijozga
 * (Eskiz bilan 2026-11-28 kelishuv, `docs/agents/eskiz-sms-rules.md`).
 */
import type {
  Announcement,
  AnnouncementAudience,
  AnnouncementButton,
  AnnouncementKind,
} from '../../entities/announcement.entity';

export const ANNOUNCEMENT_KINDS: AnnouncementKind[] = ['promo', 'news', 'notice'];
export const ANNOUNCEMENT_BUTTONS: AnnouncementButton[] = ['order', 'details', 'none'];
export const ANNOUNCEMENT_AUDIENCES: AnnouncementAudience[] = ['all', 'customers', 'prospects'];

export const ANNOUNCEMENT_TITLE_MAX = 120;
/** Rasm izohi Telegram'da 1024 belgi — sarlavha va muddat bilan sig'sin. */
export const ANNOUNCEMENT_BODY_MAX = 800;
/**
 * Mijozga bir vaqtda yuboriladigan e'lonlar — faqat himoya chegarasi.
 * Ilgari 10 edi: ortig'i mijozdan yo'qolar, rahbarda esa «Amalda» turardi.
 */
export const ANNOUNCEMENT_LIVE_MAX = 100;
/**
 * Botga haftasiga (siljuvchi 7 kun) ko'pi bilan shuncha e'lon — ko'p
 * yuborilsa mijozlar botni bloklaydi va buyurtma xabarlari ham yetmay qoladi.
 */
export const ANNOUNCEMENT_BOT_WEEKLY_MAX = 2;
/** Kechasi (Toshkent) botga yuborilmaydi: 21:00 dan 09:00 gacha. */
export const BOT_QUIET_FROM_HOUR = 21;
export const BOT_QUIET_TO_HOUR = 9;
/** Tugmani bosgan odamning shuncha kundagi murojaati — e'lon natijasi. */
export const ANNOUNCEMENT_REQUEST_DAYS = 7;
/** Bir tikda bitta e'londan shuncha chat (Telegram: ~30 xabar/soniya). */
export const BOT_BATCH_SIZE = 20;
export const BOT_MAX_ATTEMPTS = 3;

export const PROMO_OPT_OUT_CALLBACK = 'an:off';
export const PROMO_OPT_IN_CALLBACK = 'an:on';

const TASHKENT_OFFSET_MS = 5 * 60 * 60 * 1000;

export type AnnouncementPhase = 'draft' | 'scheduled' | 'active' | 'ended';

/** Holat USTUNDA emas — qoralama belgisi va sanalardan. */
export function announcementPhase(
  a: Pick<Announcement, 'status' | 'startsAt' | 'endsAt'>,
  now: Date = new Date(),
): AnnouncementPhase {
  if (a.status !== 'published') return 'draft';
  if (a.endsAt && a.endsAt.getTime() <= now.getTime()) return 'ended';
  if (a.startsAt.getTime() > now.getTime()) return 'scheduled';
  return 'active';
}

function tashkentHour(at: Date): number {
  return new Date(at.getTime() + TASHKENT_OFFSET_MS).getUTCHours();
}

/** Toshkent bo'yicha kechasimi (botga yuborilmaydi). */
export function isBotQuietHour(at: Date): boolean {
  const h = tashkentHour(at);
  return h >= BOT_QUIET_FROM_HOUR || h < BOT_QUIET_TO_HOUR;
}

/**
 * Yuborish vaqti kechaga tushsa — keyingi 09:00 (Toshkent). Kunduzgi vaqt
 * o'zgarmaydi.
 */
export function botSendTime(at: Date): Date {
  if (!isBotQuietHour(at)) return at;
  const local = new Date(at.getTime() + TASHKENT_OFFSET_MS);
  const day = local.getUTCHours() >= BOT_QUIET_FROM_HOUR ? local.getUTCDate() + 1 : local.getUTCDate();
  const wall = Date.UTC(local.getUTCFullYear(), local.getUTCMonth(), day, BOT_QUIET_TO_HOUR, 0, 0, 0);
  return new Date(wall - TASHKENT_OFFSET_MS);
}

/**
 * Kimga ko'rinadi: `customers` — bekor qilinmagan buyurtmasi bor odam,
 * `prospects` — hali buyurtma bermagan (mehmon ham shu). Bosqich
 * ustunda emas — buyurtmalardan (`customer-stage.util.ts` bilan bir qoida).
 */
export function audienceFits(audience: AnnouncementAudience, hasOrder: boolean): boolean {
  if (audience === 'customers') return hasOrder;
  if (audience === 'prospects') return !hasOrder;
  return true;
}

export type AnnouncementInput = {
  kind?: string;
  title?: string;
  body?: string;
  photo?: string | null;
  button?: string;
  serviceId?: string | null;
  audience?: string;
  status?: string;
  startsAt?: string | null;
  endsAt?: string | null;
  pinned?: boolean;
  sendToBot?: boolean;
  botSendAt?: string | null;
};

export function pick<T extends string>(value: string | undefined, allowed: T[], fallback: T): T {
  return allowed.includes(value as T) ? (value as T) : fallback;
}

export function cleanText(value: string | undefined | null, max: number): string {
  return (value ?? '')
    .replace(/\r\n?/g, '\n')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .slice(0, max);
}

const UZ_MONTHS = [
  'yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun',
  'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr',
];
const RU_MONTHS = [
  'января', 'февраля', 'марта', 'апреля', 'мая', 'июня',
  'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря',
];

/** «30-noyabrgacha» / «до 30 ноября» — e'lon muddati matni. */
export function untilText(endsAt: Date, locale: 'uz' | 'ru'): string {
  const d = new Date(endsAt.getTime() + TASHKENT_OFFSET_MS);
  const day = d.getUTCDate();
  return locale === 'ru'
    ? `до ${day} ${RU_MONTHS[d.getUTCMonth()]}`
    : `${day}-${UZ_MONTHS[d.getUTCMonth()]}gacha`;
}

function escHtml(text: string): string {
  return text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/**
 * Botdagi xabar matni (HTML): sarlavha, matn, muddat kartasi. KESILMAYDI:
 * Telegram 1024 ni tegsiz sanaydi va maydon chegaralari bunga sig'adi; tayyor
 * HTML ni kesish esa tegni yarim qoldirib, xabarni hech kimga yubormasdi.
 */
export function botCaption(
  a: Pick<Announcement, 'title' | 'body' | 'endsAt'>,
  locale: 'uz' | 'ru',
): string {
  const parts = [`<b>${escHtml(a.title)}</b>`];
  if (a.body) parts.push(escHtml(a.body));
  if (a.endsAt) {
    const label = locale === 'ru' ? 'Срок' : 'Muddat';
    parts.push(`<blockquote>${label}: <b>${escHtml(untilText(a.endsAt, locale))}</b></blockquote>`);
  }
  return parts.join('\n\n');
}

export type BotButton = {
  text: string;
  callback_data?: string;
  web_app?: { url: string };
  style?: 'success';
};

/**
 * Tugmalar: «Batafsil» (Kabinetda e'lon), «Buyurtma berish» (Kabinet
 * formasi, xizmat tanlangan; Kabinet havolasi bo'lmasa — botdagi oqim),
 * ostida «Bunday xabarlar kerak emas». Havola `ann=` bilan — bosish e'lon
 * natijasiga yoziladi.
 */
export function botButtons(
  a: Pick<Announcement, 'id' | 'button' | 'serviceId'> & { articleId?: string | null },
  appUrl: string | null,
  locale: 'uz' | 'ru',
): BotButton[][] {
  const L = (uz: string, ru: string) => (locale === 'ru' ? ru : uz);
  const top: BotButton[] = [];
  if (appUrl && a.articleId) {
    // Maqola — bitta tugma: xabarda faqat qisqa gap, matni Kabinetda.
    top.push({
      text: L('O‘qish', 'Читать'),
      web_app: { url: `${appUrl}/articles/${a.articleId}` },
      style: 'success',
    });
  } else if (appUrl && a.button !== 'none') {
    top.push({ text: L('Batafsil', 'Подробнее'), web_app: { url: `${appUrl}/news/${a.id}` } });
  }
  if (a.button === 'order') {
    const service = a.serviceId ? `service=${a.serviceId}&` : '';
    top.push(
      appUrl
        ? {
            text: L('Buyurtma berish', 'Заказать'),
            web_app: { url: `${appUrl}/new?${service}ann=${a.id}` },
            style: 'success',
          }
        : { text: L('Buyurtma berish', 'Заказать'), callback_data: 'ai:order', style: 'success' },
    );
  }
  const rows: BotButton[][] = [];
  if (top.length) rows.push(top);
  rows.push([
    {
      text: L('Bunday xabarlar kerak emas', 'Не присылать такие сообщения'),
      callback_data: `${PROMO_OPT_OUT_CALLBACK}:${a.id}`,
    },
  ]);
  return rows;
}

/** AI ma'lumoti uchun qisqa qator — faqat amaldagi e'lonlar. */
export function aiAnnouncementLine(
  a: Pick<Announcement, 'title' | 'body' | 'endsAt'>,
): string {
  const until = a.endsAt ? ` (${untilText(a.endsAt, 'uz')})` : '';
  const body = a.body ? `: ${a.body.replace(/\s+/g, ' ').slice(0, 300)}` : '';
  return `${a.title}${until}${body}`;
}
