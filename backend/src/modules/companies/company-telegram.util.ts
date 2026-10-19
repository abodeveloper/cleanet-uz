import { sanitizeCustomerBotSettings } from '../../common/settings/customer-bot';
import type { Company } from '../../entities/company.entity';

/** Korxona o‘z mijoz botini sozlaganmi (token + username). */
export function companyHasCustomerBot(
  company:
    | Pick<Company, 'telegramBotToken' | 'telegramBotUsername'>
    | null
    | undefined,
): boolean {
  return Boolean(
    company?.telegramBotToken?.trim() && company?.telegramBotUsername?.trim(),
  );
}

export function companyBotDeepLink(
  username: string | null | undefined,
): string | null {
  const u = username?.trim().replace(/^@/, '');
  if (!u) return null;
  return `https://t.me/${u}`;
}

/** Bot menyusidagi Mini App tugmasi — Telegram bitta matn beradi, ikki tilda tushunarli so'z. */
export const CUSTOMER_APP_MENU_TEXT = 'Kabinet';

/**
 * Mijoz Mini App manzili. Telegram faqat HTTPS ni ochadi — lokal
 * `http://localhost` bilan tugma qo'yilmaydi (null).
 */
export function customerAppUrl(
  frontendUrl: string | null | undefined,
  companyId: string,
): string | null {
  const base = frontendUrl?.trim().replace(/\/+$/, '');
  if (!base || !/^https:\/\//i.test(base)) return null;
  return `${base}/tg/${companyId}`;
}

/**
 * Korxona mijoz botining Telegram profili (tavsif, qisqa tavsif, nom) —
 * BITTA joyda: «Botni saqlash» ham, server ishga tushgandagi tekshiruv
 * (`healCustomerBots`) ham shundan oladi, aks holda ikkalasi bir-birini
 * almashtirib turardi.
 */
export function customerBotProfile(
  company: Pick<
    Company,
    'name' | 'phone' | 'customerPhone' | 'address' | 'telegramBotDescription'
  > &
    Partial<Pick<Company, 'customerBotSettings'>>,
): {
  description: string;
  shortDescription: string;
  name: string;
  /** Ruscha Telegram'li mijozga (`language_code: 'ru'`). */
  descriptionRu: string;
  shortDescriptionRu: string;
} {
  const phone = company.customerPhone?.trim() || company.phone?.trim();
  const address = company.address?.trim();
  const contact = (tel: string, addr: string) =>
    [phone ? `${tel}: ${phone}` : null, address ? `${addr}: ${address}` : null]
      .filter(Boolean)
      .join('. ');
  const uzContact = contact('Tel', 'Manzil');
  const ruContact = contact('Тел', 'Адрес');
  const custom = company.telegramBotDescription?.trim() || '';
  const customRu =
    sanitizeCustomerBotSettings(company.customerBotSettings).descriptionRu ||
    '';
  return {
    description: (
      custom ||
      `${company.name} mijozlari uchun rasmiy yordamchi bot.${uzContact ? ` ${uzContact}.` : ''} Buyurtma berish, buyurtma holati, narxlar va to'lov shu yerda.`
    ).slice(0, 512),
    shortDescription: (custom || `${company.name} — mijoz boti`).slice(0, 120),
    name: company.name.trim().slice(0, 64),
    descriptionRu: (
      customRu ||
      `Официальный бот для клиентов ${company.name}.${ruContact ? ` ${ruContact}.` : ''} Оформление заказа, статус, цены и оплата — здесь.`
    ).slice(0, 512),
    shortDescriptionRu: (customRu || `${company.name} — бот для клиентов`).slice(
      0,
      120,
    ),
  };
}

/**
 * Lokal muhitda webhook'ni ko'chirishga ruxsat berilgan vaqtinchalik
 * manzillar (tunnel, localhost). Boshqasi — ishlayotgan server.
 */
export const DEV_WEBHOOK_HOST =
  /(^localhost$|^127\.0\.0\.1$|\.localhost$|\.test$|ngrok|trycloudflare\.com$|loca\.lt$)/i;

export const BOT_OWNED_ELSEWHERE_MESSAGE =
  'Bu bot boshqa serverga ulangan — lokal muhit uni o‘ziga ko‘chirmaydi, aks holda ishlayotgan serverdagi mijozlar botdan uziladi. Lokal sinov uchun @BotFather da alohida test bot oching.';
