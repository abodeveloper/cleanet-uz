import type { CustomerFeedDraft } from '../customer-feed.service';
import {
  KABINET_PATH,
  kabinetText,
  kabinetUrl,
  type KabinetPlace,
} from '../../telegram-bot/kabinet-links';
import { L } from '../../telegram-bot/telegram-locale';

type InlineRow = Record<string, unknown>[];

const PLACE_BY_KIND: Partial<Record<CustomerFeedDraft['kind'], KabinetPlace>> =
  {
    debt: 'account',
    paid: 'account',
    gift: 'bonus',
    request: 'orders',
    received: 'orders',
  };

/**
 * Mijoz xabari ostidagi Kabinet tugmasi — BITTA joyda (kanal), har yuboruvchi
 * o'zi qo'shmaydi: yangi xabar turi ham tugmasiz qolmaydi. Buyurtma xabari —
 * shu buyurtma, qarz — hisob, sovg'a — bonus. Xabarning o'z tugmalari (baho,
 * to'lov) birinchi turadi, shunda bu tugma yashil emas: asosiy harakat bitta.
 * Oila a'zosining nusxasida tugma yo'q (`withFamilyCopies`).
 */
export function withKabinetButton(
  replyMarkup: unknown,
  companyId: string | undefined,
  feed: {
    kind: CustomerFeedDraft['kind'];
    orderNumber?: CustomerFeedDraft['orderNumber'];
  } | null,
): unknown {
  if (!companyId || !feed) return replyMarkup;
  const own = replyMarkup as { inline_keyboard?: InlineRow[] } | undefined;
  if (own && !Array.isArray(own.inline_keyboard)) return replyMarkup;
  const place = PLACE_BY_KIND[feed.kind];
  const target = feed.orderNumber
    ? {
        path: `/o/${feed.orderNumber}`,
        text: L('Buyurtmani ko‘rish', 'Посмотреть заказ'),
      }
    : place
      ? { path: KABINET_PATH[place], text: kabinetText(place) }
      : null;
  const url = target && kabinetUrl(companyId, target.path);
  if (!target || !url) return replyMarkup;
  const rows = own?.inline_keyboard ?? [];
  return {
    inline_keyboard: [
      ...rows,
      [
        {
          text: target.text,
          web_app: { url },
          ...(rows.length ? {} : { style: 'success' }),
        },
      ],
    ],
  };
}
