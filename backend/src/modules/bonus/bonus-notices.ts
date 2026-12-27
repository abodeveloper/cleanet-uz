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
import type { LotUse } from './order-bonus';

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

export const until = (d: Date | null, lang: Lang) => {
  if (!d) return lang === 'uz' ? 'muddatsiz' : 'бессрочно';
  const day = formatBusinessDay(d) ?? '—';
  // Yil faqat boshqa yilda aytiladi: 12 oylik bonus «24-dekabr gacha» deb
  // borardi va berilgan kuniyoq «bugun tugaydi»ga o'xshardi (2026-12-24).
  const year = (x: Date) =>
    new Date(x.getTime() + 5 * 3600_000).getUTCFullYear();
  const y = year(d) === year(new Date()) ? null : year(d);
  return lang === 'uz'
    ? `${y ? `${y}-yil ` : ''}${day} gacha`
    : `до ${day}${y ? ` ${y} года` : ''}`;
};

/** Keyingi buyurtmaga chegirma yoki shaxsiy promokod berildi. */
export function giftDiscountNotice(input: {
  companyName: string | null;
  customer: NoticeCustomer;
  gift: {
    id: string;
    reason: GiftReason;
    rewardType: 'percent' | 'amount';
    rewardValue: number;
    /** Shaxsiy promokod — chegirma o'zi qo'llanmaydi. */
    code: string | null;
    expiresAt: Date | null;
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
      const L = (uz: string, ru: string) => (lang === 'uz' ? uz : ru);
      if (g.code) {
        return {
          title: giftHeadline(g.reason, lang),
          facts: [
            [L('Promokodingiz', 'Ваш промокод'), g.code],
            [L('Chegirma', 'Скидка'), value],
            [L('Amal qiladi', 'Действует'), until(g.expiresAt, lang)],
          ],
          note: L(
            'Xohlagan buyurtmangizda kodni yozing yoki operatorga ayting. Faqat siz uchun, bir marta.',
            'Введите код в любом заказе или назовите оператору. Только для вас, один раз.',
          ),
        };
      }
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

export type BonusNoticeKind = 'gift' | 'birthday' | 'kabinet';

/**
 * Bonus tushdi (xodim sovg'asi, tug'ilgan kun yoki Kabinetda ro'yxatdan
 * o'tgani). Ochiq buyurtmasi bor mijozda bonus DARHOL o'shanga ketadi (`applyBonusToOpenOrders`) — xabar
 * shuni aytadi. Ilgari «Balans: 0 so'm, keyingi buyurtmada ishlatiladi»
 * derdi: mijoz bonusini yo'q deb o'ylardi. Chegara (`maxPayPercent`) ham
 * aytiladi: 20 000 so'm bonusdan 50 000 so'mlik buyurtmaga 15 000 ketadi.
 */
export function bonusArrivedNotice(input: {
  companyName: string | null;
  customer: NoticeCustomer;
  lotId: string;
  kind: BonusNoticeKind;
  reason?: GiftReason;
  amount: number;
  balance: number;
  /** Shu bonusdan ochiq buyurtmalarga ketgani. */
  usedIn: LotUse[];
  /** Buyurtmaning ko'pi bilan shuncha foizi bonusdan to'lanadi. */
  maxPayPercent: number;
  expiresAt: Date;
}): RoutedOutbound {
  const { usedIn } = input;
  // Hammasi buyurtmaga ketgan bo'lsa balans va muddat aytilmaydi — yonadigan narsa yo'q.
  const left = input.balance > 0 || !usedIn.length;
  return outbound(
    input.companyName,
    input.customer,
    input.kind === 'birthday' ? '🎂' : '🎁',
    (lang) => {
      const L = (uz: string, ru: string) => (lang === 'uz' ? uz : ru);
      const facts: [string, string][] = [
        [L('Sizga bonus', 'Вам бонус'), formatSom(input.amount)],
        ...usedIn.map((u): [string, string] => [
          L(
            `№\u00a0${u.orderNumber} buyurtmangizga ishlatildi`,
            `Списано на заказ №\u00a0${u.orderNumber}`,
          ),
          formatSom(u.amount),
        ]),
      ];
      if (left) {
        facts.push(
          [L('Balans', 'Баланс'), formatSom(input.balance)],
          [L('Amal qiladi', 'Действует'), until(input.expiresAt, lang)],
        );
      }
      return {
        title:
          input.kind === 'birthday'
            ? L('Tug‘ilgan kuningiz bilan!', 'С днём рождения!')
            : input.kind === 'kabinet'
              ? L(
                  'Ro‘yxatdan o‘tganingiz uchun sovg‘a',
                  'Подарок за регистрацию',
                )
              : giftHeadline(input.reason ?? 'other', lang),
        facts,
        note: !usedIn.length
          ? L(
              `Keyingi buyurtmada o‘zi ishlatiladi, summaning ${input.maxPayPercent}% igacha.`,
              `Спишется автоматически при следующем заказе, до ${input.maxPayPercent}% суммы.`,
            )
          : left
            ? L(
                `Qolgani keyingi buyurtmada o‘zi ishlatiladi, summaning ${input.maxPayPercent}% igacha.`,
                `Остаток спишется автоматически при следующем заказе, до ${input.maxPayPercent}% суммы.`,
              )
            : L(
                'Buyurtma uchun shuncha kam to‘laysiz.',
                'За заказ вы заплатите на эту сумму меньше.',
              ),
      };
    },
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
