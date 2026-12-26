import { customerAppUrl } from '../companies/company-telegram.util';
import { getTelegramBotRuntime } from './telegram-bot-context';
import type { TelegramInlineButton } from './telegram-api.service';
import { L } from './telegram-locale';

/**
 * Bot KABINETGA (mini ilova) yo'naltiradi (egasi, 2026-12-26): chat —
 * gaplashish uchun, Kabinet — ish qilish uchun. Pastki katta tugmalar yo'q,
 * o'rnida yozish maydoni yonidagi «Kabinet» (`setChatMenuButton`).
 *
 * Telegram faqat HTTPS manzilni ochadi: `FRONTEND_URL` HTTPS bo'lmasa bot
 * eski tugmalar va chatdagi oqim bilan ishlayveradi (zaxira).
 *
 * TARIFDA Kabinet bo'lmasa ham — zaxira: server Kabinetni ochmaydi
 * (`CustomerAppService.assertServing`), mijoz esa ochilmaydigan tugmani
 * ko'rardi (2026-12-26). Bot ichida belgi `TelegramBotRuntime.kabinet` dan;
 * botdan tashqarida (xabar, e'lon) chaqiruvchi tarifni O'ZI tekshiradi.
 *
 * Tugmalar INLINE: pastki klaviaturadagi `web_app` imzoli `initData` bermaydi,
 * Kabinet esa mijozni faqat shu imzodan taniydi.
 */
export function kabinetUrl(companyId: string, path = ''): string | null {
  if (getTelegramBotRuntime()?.kabinet === false) return null;
  const base = customerAppUrl(process.env.FRONTEND_URL, companyId);
  return base ? `${base}${path}` : null;
}

export const kabinetOn = (): boolean => kabinetUrl('x') !== null;

export type KabinetPlace = 'order' | 'prices' | 'orders' | 'account' | 'bonus';

export const KABINET_PATH: Record<KabinetPlace, string> = {
  order: '/new',
  prices: '/prices',
  orders: '/orders',
  // Qarz kartasi va «To'lash» — bosh sahifada.
  account: '',
  bonus: '/bonus',
};

export function kabinetText(place: KabinetPlace): string {
  return {
    order: L('Buyurtma berish', 'Оформить заказ'),
    prices: L('Narxlar', 'Цены'),
    orders: L('Buyurtmalarim', 'Мои заказы'),
    account: L('Hisobimni ko‘rish', 'Открыть счёт'),
    bonus: L('Bonusni ko‘rish', 'Посмотреть бонусы'),
  }[place];
}

/** Kabinetning kerakli sahifasi; manzil sozlanmagan — `null`. */
export function kabinetButton(
  companyId: string,
  place: KabinetPlace,
  text = kabinetText(place),
): TelegramInlineButton | null {
  const url = kabinetUrl(companyId, KABINET_PATH[place]);
  if (!url) return null;
  return {
    text,
    web_app: { url },
    ...(place === 'order' ? { style: 'success' as const } : {}),
  };
}
