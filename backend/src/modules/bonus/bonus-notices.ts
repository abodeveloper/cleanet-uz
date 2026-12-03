import { NotificationChannel } from '../../common/enums';
import type { CustomerFeedDraft } from '../notifications/customer-feed.service';
import type { RoutedOutbound } from '../notifications/notification.types';
import { card, COPY, esc, fact } from '../telegram-bot/telegram-copy';
import { withBotLocale } from '../telegram-bot/telegram-locale';
import {
  formatBusinessDay,
  formatSom,
} from '../telegram-bot/telegram-order-format';
import { giftHeadline, type GiftReason } from './gift-rules';

/**
 * Mijozga sovg'a / bonus xabari — bot va Kabinet «Xabarlar» (bepul).
 * Telegram'siz mijozga ham yasaladi (`to` bo'sh): `NotificationsService`
 * lentaga yozadi va oila a'zolariga nusxa yuboradi (`withFamilyCopies`).
 * Shakl — mijoz boti qoidasi: sarlavha + karta + izoh (`ReferralRewardsService`).
 */
export interface NoticeCustomer {
  id: string;
  telegramChatId: string | null;
}

type Lang = 'uz' | 'ru';
type Built = {
  title: string;
  facts: [string, string][];
  note: string;
};

function outbound(
  companyName: string | null,
  customer: NoticeCustomer,
  emoji: string,
  build: (lang: Lang) => Built,
  dedupeKey: string,
): RoutedOutbound {
  const render = (lang: Lang) =>
    withBotLocale(lang, () => {
      const b = build(lang);
      return {
        ...b,
        text: [
          COPY.notify(companyName, b.title, null, emoji),
          card(b.facts.map(([k, v]) => fact(k, v))),
          esc(b.note),
        ].join('\n\n'),
      };
    });
  const uz = render('uz');
  const ru = render('ru');
  const feed: CustomerFeedDraft = {
    customerId: customer.id,
    kind: 'gift',
    title: { uz: uz.title, ru: ru.title },
    facts: { uz: uz.facts, ru: ru.facts },
    note: { uz: uz.note, ru: ru.note },
    dedupeKey,
  };
  return {
    channel: NotificationChannel.TELEGRAM,
    topic: 'customer_status',
    to: customer.telegramChatId ?? '',
    text: uz.text,
    meta: { audience: 'customer', textRu: ru.text, feed },
  };
}

const until = (d: Date, lang: Lang) => {
  const day = formatBusinessDay(d) ?? '—';
  return lang === 'uz' ? `${day} gacha` : `до ${day}`;
};

/** Keyingi buyurtmaga chegirma berildi. */
export function giftDiscountNotice(input: {
  companyName: string | null;
  customer: NoticeCustomer;
  gift: {
    id: string;
    reason: GiftReason;
    rewardType: 'percent' | 'amount';
    rewardValue: number;
    expiresAt: Date;
  };
}): RoutedOutbound {
  const g = input.gift;
  return outbound(
    input.companyName,
    input.customer,
    '🎁',
    (lang) => {
      const value =
        g.rewardType === 'percent'
          ? `${g.rewardValue}%`
          : formatSom(g.rewardValue);
      return {
        title: giftHeadline(g.reason, lang),
        facts:
          lang === 'uz'
            ? [
                ['Keyingi buyurtmangizga', `${value} chegirma`],
                ['Amal qiladi', until(g.expiresAt, lang)],
              ]
            : [
                ['На следующий заказ', `скидка ${value}`],
                ['Действует', until(g.expiresAt, lang)],
              ],
        note:
          lang === 'uz'
            ? 'Buyurtma berganingizda o‘zi qo‘llanadi.'
            : 'Применится автоматически при заказе.',
      };
    },
    `gift:${g.id}`,
  );
}

export type BonusNoticeKind = 'gift' | 'birthday';

/** Bonus tushdi (xodim sovg'asi yoki tug'ilgan kun). */
export function bonusArrivedNotice(input: {
  companyName: string | null;
  customer: NoticeCustomer;
  lotId: string;
  kind: BonusNoticeKind;
  reason?: GiftReason;
  amount: number;
  balance: number;
  expiresAt: Date;
}): RoutedOutbound {
  return outbound(
    input.companyName,
    input.customer,
    input.kind === 'birthday' ? '🎂' : '🎁',
    (lang) => ({
      title:
        input.kind === 'birthday'
          ? lang === 'uz'
            ? 'Tug‘ilgan kuningiz bilan!'
            : 'С днём рождения!'
          : giftHeadline(input.reason ?? 'other', lang),
      facts:
        lang === 'uz'
          ? [
              ['Sizga bonus', formatSom(input.amount)],
              ['Balans', formatSom(input.balance)],
              ['Amal qiladi', until(input.expiresAt, lang)],
            ]
          : [
              ['Вам бонус', formatSom(input.amount)],
              ['Баланс', formatSom(input.balance)],
              ['Действует', until(input.expiresAt, lang)],
            ],
      note:
        lang === 'uz'
          ? 'Keyingi buyurtmada o‘zi ishlatiladi.'
          : 'Спишется автоматически при следующем заказе.',
    }),
    `bonus:${input.lotId}`,
  );
}

/** Bonus yonishidan oldin — bir marta (`bonus_lots.expiry_notified_at`). */
export function bonusExpiringNotice(input: {
  companyName: string | null;
  customer: NoticeCustomer;
  amount: number;
  expiresAt: Date;
  dedupeKey: string;
}): RoutedOutbound {
  return outbound(
    input.companyName,
    input.customer,
    '⏳',
    (lang) => {
      const day = formatBusinessDay(input.expiresAt) ?? '—';
      return {
        title: lang === 'uz' ? 'Bonusingiz yonadi' : 'Бонусы сгорят',
        facts:
          lang === 'uz'
            ? [[`${day} yonadi`, formatSom(input.amount)]]
            : [[`Сгорят ${day}`, formatSom(input.amount)]],
        note:
          lang === 'uz'
            ? 'Undan oldin buyurtma bersangiz, o‘zi ishlatiladi.'
            : 'Закажите до этой даты — бонусы спишутся автоматически.',
      };
    },
    input.dedupeKey,
  );
}
