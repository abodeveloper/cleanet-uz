import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { DataSource } from 'typeorm';
import { NotificationChannel } from '../../common/enums';
import type { CustomerFeedDraft } from '../notifications/customer-feed.service';
import { NotificationsService } from '../notifications/notifications.service';
import { card, COPY, esc, fact } from '../telegram-bot/telegram-copy';
import { formatSom } from '../telegram-bot/telegram-order-format';
import { withBotLocale } from '../telegram-bot/telegram-locale';
import { until } from '../bonus/bonus-notices';
import { firstName } from './referral-rule';

type Rewarded = {
  id: string;
  company_id: string;
  referrer_id: string;
  friend_customer_id: string | null;
  reward_amount: string;
  expires_at: Date;
};

/**
 * Do'stning birinchi buyurtmasi YAKUNLANGANDA taklif qilganga mukofot
 * (qaror 2). Buyurtma yakunlanadigan yo'l ko'p (yetkazish, yopish, to'lov,
 * uyda yuvish) — har biriga ilmoq qo'yish o'rniga davriy tekshiruv: bittasi
 * unutilsa mukofot hech qachon berilmasdi. Rad etilgan variant: navbat
 * hodisasi (`ORDER_CLOSED` / `DELIVERY_COMPLETED`) — sifat qo'ng'irog'i
 * shunga ikkita trigger bilan bog'langan, bu yerda esa holatning o'zi kerak.
 *
 * IDEMPOTENT: shartli `UPDATE … WHERE status = 'ordered' RETURNING` —
 * ikki marta ishlasa ham mukofot va xabar bir marta.
 */
@Injectable()
export class ReferralRewardsService {
  private readonly logger = new Logger(ReferralRewardsService.name);

  constructor(
    private readonly dataSource: DataSource,
    private readonly notifications: NotificationsService,
  ) {}

  @Cron(CronExpression.EVERY_5_MINUTES)
  async sweepCron(): Promise<void> {
    await this.sweep().catch((err) =>
      this.logger.warn(`Do'st tavsiyasi tekshiruvi: ${String(err)}`),
    );
  }

  async sweep(): Promise<number> {
    const q = this.dataSource.manager;
    // Do'st buyurtmasi bekor qilindi yoki do'st chegirmasi olib tashlandi —
    // taklif qaytadan kutadi (keyingi birinchi buyurtmasi hisoblanadi).
    // O'chirilgan buyurtma ham shu yerga kiradi: uning qatori umuman yo'q.
    await q.query(`
      UPDATE referrals r SET status = 'visited', friend_order_id = NULL, updated_at = now()
       WHERE r.status = 'ordered' AND NOT EXISTS (
               SELECT 1 FROM orders o JOIN order_promotions op ON op.order_id = o.id
                WHERE o.id = r.friend_order_id AND o.status <> 'cancelled'
                  AND op.referral_id = r.id
                  AND op.referral_role = 'friend' AND op.removed_at IS NULL)`);
    const [rows] = await q.query<[Rewarded[], number]>(`
      UPDATE referrals r
         SET status = 'rewarded',
             reward_amount = p.referrer_reward_amount,
             rewarded_at = now(),
             expires_at = now() + make_interval(days => COALESCE(p.referrer_valid_days, 90)),
             updated_at = now()
        FROM orders o, promotions p
       WHERE r.status = 'ordered' AND o.id = r.friend_order_id
         AND o.status = 'completed' AND p.id = r.promotion_id
         AND p.referrer_reward_amount > 0
      RETURNING r.id, r.company_id, r.referrer_id, r.friend_customer_id,
                r.reward_amount, r.expires_at`);
    for (const r of rows ?? []) {
      await this.notify(r).catch((err) =>
        this.logger.warn(`Mukofot xabari (${r.id}): ${String(err)}`),
      );
    }
    return rows?.length ?? 0;
  }

  /** Taklif qilganga: kim, qancha, qachongacha — va keyingi qadam. */
  private async notify(r: Rewarded): Promise<void> {
    const [people, [company]] = await Promise.all([
      this.dataSource.query<
        { id: string; full_name: string; telegram_chat_id: string | null }[]
      >(
        `SELECT id, full_name, telegram_chat_id FROM customers WHERE id = ANY($1)`,
        [[r.referrer_id, r.friend_customer_id].filter(Boolean)],
      ),
      this.dataSource.query<{ name: string }[]>(
        `SELECT name FROM companies WHERE id = $1`,
        [r.company_id],
      ),
    ]);
    const referrer = people.find((p) => p.id === r.referrer_id);
    if (!referrer) return;
    const friend = firstName(
      people.find((p) => p.id === r.friend_customer_id)?.full_name,
    );
    const build = (lang: 'uz' | 'ru') =>
      withBotLocale(lang, () => {
        const amount = formatSom(r.reward_amount);
        const title =
          lang === 'uz'
            ? friend
              ? `Do‘stingiz ${friend} birinchi buyurtmasini oldi`
              : 'Do‘stingiz birinchi buyurtmasini oldi'
            : friend
              ? `Ваш друг ${friend} получил первый заказ`
              : 'Ваш друг получил первый заказ';
        const labels =
          lang === 'uz'
            ? [
                'Sizga chegirma',
                'Amal qiladi',
                'Keyingi buyurtmangizda o‘zi qo‘llanadi. Rahmat!',
              ]
            : [
                'Ваша скидка',
                'Действует',
                'Применится к следующему заказу автоматически. Спасибо!',
              ];
        const facts: [string, string][] = [
          [labels[0], amount],
          // Yili bilan (boshqa yilga o'tsa) — bonus xabarlari bilan bir qoida.
          [labels[1], until(new Date(r.expires_at), lang)],
        ];
        return {
          title,
          facts,
          note: labels[2],
          text: [
            COPY.notify(company?.name ?? null, title, null, '🎁'),
            card(facts.map(([k, v]) => fact(k, v))),
            esc(labels[2]),
          ].join('\n\n'),
        };
      });
    const uz = build('uz');
    const ru = build('ru');
    const feed: CustomerFeedDraft = {
      customerId: referrer.id,
      kind: 'other',
      title: { uz: uz.title, ru: ru.title },
      facts: { uz: uz.facts, ru: ru.facts },
      note: { uz: uz.note, ru: ru.note },
      dedupeKey: `referral:${r.id}:rewarded`,
    };
    // Telegram'siz mijozga ham yuboriladi (`to` bo'sh): xabar Kabinet
    // «Xabarlar»iga yoziladi — `bonus-notices.ts` bilan bir qoida.
    await this.notifications.deliver(
      r.company_id,
      [],
      [
        {
          channel: NotificationChannel.TELEGRAM,
          topic: 'customer_status',
          to: referrer.telegram_chat_id ?? '',
          text: uz.text,
          meta: { audience: 'customer', textRu: ru.text, feed },
        },
      ],
    );
  }
}
