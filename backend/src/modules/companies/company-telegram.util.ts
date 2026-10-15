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
  >,
): { description: string; shortDescription: string; name: string } {
  const phone = company.customerPhone?.trim() || company.phone?.trim();
  const contactBits = [
    phone ? `Tel: ${phone}` : null,
    company.address?.trim() ? `Manzil: ${company.address.trim()}` : null,
  ].filter(Boolean);
  const contactHint = contactBits.length ? ` ${contactBits.join('. ')}.` : '';
  const custom = company.telegramBotDescription?.trim() || '';
  return {
    description: (
      custom ||
      `${company.name} mijozlari uchun rasmiy yordamchi bot.${contactHint} Buyurtma berish, buyurtma holati, narxlar va to'lov shu yerda.`
    ).slice(0, 512),
    shortDescription: (custom || `${company.name} — mijoz boti`).slice(0, 120),
    name: company.name.trim().slice(0, 64),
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
