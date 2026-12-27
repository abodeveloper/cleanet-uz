import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { DataSource } from 'typeorm';
import {
  cashbackOn,
  normalizeBonusProgram,
} from '../../common/settings/bonus-program';
import type { RoutedOutbound } from '../notifications/notification.types';
import { NotificationsService } from '../notifications/notifications.service';
import { bonusArrivedNotice, bonusExpiringNotice } from './bonus-notices';
import { bonusExpiresAt } from './bonus-rules';
import { ordersToReclaim, reclaimCashback } from './cashback-reclaim';
import { applyBonusToOpenOrders, lotUses } from './order-bonus';

/** Yonishidan necha kun oldin eslatiladi. */
const EXPIRY_NOTICE_DAYS = 7;

/** Toshkent soati — xabar kechasi ketmasin (sovg'a ham, eslatma ham 9:00–20:59). */
const tashkentHour = (d: Date) => (d.getUTCHours() + 5) % 24;

/**
 * Davriy bonus ishlari. Hammasi IDEMPOTENT (`dedupe_key`), shuning uchun
 * ikki marta ishlasa ham bonus bir marta tushadi. Hodisa ilmog'i emas —
 * buyurtma yakunlanadigan yo'l ko'p (`ReferralRewardsService` bilan bir sabab).
 *
 * - Keshbek: yakunlangan buyurtmaning haqiqatan TO'LANGAN qismidan
 *   (`paid_amount`, kechilgani va ortiqchasi kirmaydi). Qarz keyin to'lansa
 *   — farqidan yana (`base_amount`: qaysi summadan yozib bo'lingan). Faqat
 *   keshbek ishlay boshlagandan (`cashbackSince`) keyin yakunlanganlarga.
 * - Tug'ilgan kun: Toshkent sanasi bo'yicha, yiliga bir marta. Sana kamida
 *   30 kun oldin kiritilgan bo'lishi shart — «bugun tug'ilganman» deb yozib
 *   darhol sovg'a olinmasin.
 * - Bekor qilingan yoki O'CHIRILGAN buyurtma ushlab turgan bonus mijozga
 *   qaytadi (har yo'l `releaseOrderBonus` ni chaqirmasa ham).
 * - Mijozga xabar (bot + Kabinet): tug'ilgan kun bonusi tushdi; bonus
 *   7 kunda yonadi (lotga bir marta — `expiry_notified_at`). Ikkalasi faqat
 *   kunduzi: tug'ilgan kun sovg'asi ham 9:00 dan keyin beriladi. Keshbekka
 *   alohida xabar YO'Q (har buyurtmada — ko'p bo'lardi); u Kabinet tarixida.
 */
@Injectable()
export class BonusSweepService {
  private readonly logger = new Logger(BonusSweepService.name);

  constructor(
    private readonly dataSource: DataSource,
    private readonly notifications: NotificationsService,
  ) {}

  @Cron(CronExpression.EVERY_10_MINUTES)
  async sweepCron(): Promise<void> {
    await this.sweep().catch((err) =>
      this.logger.warn(`Bonus tekshiruvi: ${String(err)}`),
    );
  }

  async sweep(
    now = new Date(),
  ): Promise<{ cashback: number; birthday: number; expiring: number }> {
    const q = this.dataSource.manager;
    // Bitta so'rovda: o'chirish va qaytarish orasida uzilsa bonus yo'qolmasin.
    // Lot bo'yicha YIG'INDI — bir lotdan ikki buyurtma olgan bo'lishi mumkin,
    // `UPDATE … FROM` esa bir lotga faqat bitta qatorni qo'shadi.
    await q.query(`
      WITH freed AS (
        DELETE FROM bonus_redemptions r
         WHERE NOT EXISTS (SELECT 1 FROM orders o
                            WHERE o.id = r.order_id AND o.status <> 'cancelled')
        RETURNING r.lot_id, r.amount
      ), back AS (
        SELECT lot_id, SUM(amount) AS amount FROM freed GROUP BY lot_id
      )
      UPDATE bonus_lots l
         SET remaining = LEAST(l.amount - l.reclaimed, l.remaining + back.amount), updated_at = now()
        FROM back WHERE back.lot_id = l.id`);

    // Puli qaytarilgan buyurtma keshbeki: kassir qaytarganda darhol olinadi,
    // bu — to'lov boshqa yo'l bilan kamaygani (chek rad etildi) va bonusi
    // ochiq buyurtmadan keyin bo'shagani uchun. Dastur o'chiq bo'lsa ham.
    for (const orderId of await ordersToReclaim(q, now)) {
      await this.dataSource
        .transaction((m) => reclaimCashback(m, orderId, { now }))
        .catch((err) =>
          this.logger.warn(`Keshbekni qaytarish: ${String(err)}`),
        );
    }

    const companies: { id: string; bonus_program: unknown }[] = await q.query(
      `SELECT id, bonus_program FROM companies
        WHERE (bonus_program->>'enabled')::boolean IS TRUE`,
    );
    let cashback = 0;
    let birthday = 0;
    let expiring = 0;
    const daytime = tashkentHour(now) >= 9 && tashkentHour(now) < 21;
    for (const c of companies) {
      const p = normalizeBonusProgram(c.bonus_program);
      if (!p.enabled) continue;
      if (cashbackOn(p) && p.cashbackSince) {
        const rows: { customer_id: string }[] = await q.query(
          `INSERT INTO bonus_lots
             (company_id, customer_id, kind, amount, remaining, expires_at,
              dedupe_key, order_id, base_amount)
           SELECT o.company_id, o.customer_id, 'cashback', x.amt, x.amt, $3,
                  -- Birinchisi — buyurtma kaliti; qarz to'langach qo'shimchasi
                  -- to'langan summa bilan: ikki sweep bir vaqtda yozmaydi.
                  'cashback:' || o.id ||
                    CASE WHEN g.lots > 0 THEN ':' || ROUND(p.paid) ELSE '' END,
                  o.id, p.paid - g.base
             FROM orders o
             CROSS JOIN LATERAL (
               SELECT LEAST(o.paid_amount, GREATEST(o.total_amount - o.waived_amount, 0)) AS paid
             ) p
             CROSS JOIN LATERAL (
               SELECT COUNT(*) AS lots, COALESCE(SUM(l.base_amount), 0) AS base,
                      COALESCE(BOOL_OR(l.base_amount IS NULL), false) AS whole
                 FROM bonus_lots l
                WHERE l.order_id = o.id AND l.kind = 'cashback'
             ) g
             CROSS JOIN LATERAL (
               SELECT FLOOR((p.paid - g.base) * $2::numeric / 100) AS amt
             ) x
            WHERE o.company_id = $1 AND o.status = 'completed'
              AND o.customer_id IS NOT NULL AND NOT g.whole
              AND o.completed_at >= $4 AND x.amt >= 1
           ON CONFLICT (company_id, customer_id, dedupe_key)
             WHERE dedupe_key IS NOT NULL DO NOTHING
           RETURNING id, customer_id`,
          [
            c.id,
            p.cashbackPercent,
            bonusExpiresAt(now, p.validMonths),
            p.cashbackSince,
          ],
        );
        cashback += rows.length;
        await this.applyToOpenOrders(c.id, rows, now);
      }
      if (p.birthdayGift > 0 && daytime) {
        const year = new Date(now.getTime() + 5 * 3600_000).getUTCFullYear();
        const rows: {
          id: string;
          customer_id: string;
          amount: string;
          expires_at: Date;
        }[] = await q.query(
          `INSERT INTO bonus_lots
             (company_id, customer_id, kind, amount, remaining, expires_at, dedupe_key)
           SELECT cu.company_id, cu.id, 'birthday', $2, $2, $3, $4
             FROM customers cu,
                  LATERAL (SELECT ($5::timestamptz AT TIME ZONE 'Asia/Tashkent')::date AS today) t
            WHERE cu.company_id = $1 AND cu.birth_date IS NOT NULL
              AND cu.birth_date_set_at <= $5::timestamptz - interval '30 days'
              AND (
                to_char(cu.birth_date, 'MM-DD') = to_char(t.today, 'MM-DD')
                -- 29-fevralda tug'ilgan — kabisa bo'lmagan yili 28-fevralda.
                OR (to_char(cu.birth_date, 'MM-DD') = '02-29'
                    AND to_char(t.today, 'MM-DD') = '02-28'
                    AND to_char(t.today + 1, 'MM-DD') = '03-01')
              )
           ON CONFLICT (company_id, customer_id, dedupe_key)
             WHERE dedupe_key IS NOT NULL DO NOTHING
           RETURNING id, customer_id, amount, expires_at`,
          [
            c.id,
            p.birthdayGift,
            bonusExpiresAt(now, p.validMonths),
            `birthday:${year}`,
            now,
          ],
        );
        birthday += rows.length;
        await this.applyToOpenOrders(c.id, rows, now);
        await this.notifyBirthday(c.id, rows, p.maxPayPercent).catch((err) =>
          this.logger.warn(`Tug'ilgan kun xabari: ${String(err)}`),
        );
      }
      if (daytime) {
        expiring += await this.notifyExpiring(c.id, now).catch((err) => {
          this.logger.warn(`Bonus yonishi xabari: ${String(err)}`);
          return 0;
        });
      }
    }
    return { cashback, birthday, expiring };
  }

  /**
   * Keshbek va tug'ilgan kun bonusi ham mijozning ochiq buyurtmasiga darhol
   * tushadi (`applyBonusToOpenOrders`). Bitta mijozdagi xato boshqalarni
   * to'xtatmasin — bonus baribir keyingi qayta hisoblashda tushadi.
   */
  private async applyToOpenOrders(
    companyId: string,
    rows: { customer_id: string }[],
    now: Date,
  ) {
    for (const customerId of new Set(rows.map((r) => r.customer_id))) {
      await this.dataSource
        .transaction((m) =>
          applyBonusToOpenOrders(m, companyId, customerId, now),
        )
        .catch((err) =>
          this.logger.warn(`Bonus ochiq buyurtmaga: ${String(err)}`),
        );
    }
  }

  private async recipients(companyId: string, customerIds: string[]) {
    const [company] = await this.dataSource.query<{ name: string }[]>(
      `SELECT name FROM companies WHERE id = $1`,
      [companyId],
    );
    const people = await this.dataSource.query<
      { id: string; telegram_chat_id: string | null }[]
    >(`SELECT id, telegram_chat_id FROM customers WHERE id = ANY($1)`, [
      customerIds,
    ]);
    return {
      companyName: company?.name ?? null,
      people: new Map(people.map((p) => [p.id, p])),
    };
  }

  private async balanceOf(customerId: string, now: Date): Promise<number> {
    const [row] = await this.dataSource.query<{ sum: string | null }[]>(
      `SELECT SUM(remaining) AS sum FROM bonus_lots
        WHERE customer_id = $1 AND expires_at > $2`,
      [customerId, now],
    );
    return Number(row?.sum ?? 0);
  }

  private async notifyBirthday(
    companyId: string,
    lots: {
      id: string;
      customer_id: string;
      amount: string;
      expires_at: Date;
    }[],
    maxPayPercent: number,
  ): Promise<void> {
    if (!lots.length) return;
    const now = new Date();
    const { companyName, people } = await this.recipients(
      companyId,
      lots.map((l) => l.customer_id),
    );
    const outbound: RoutedOutbound[] = [];
    for (const l of lots) {
      const p = people.get(l.customer_id);
      if (!p) continue;
      outbound.push(
        bonusArrivedNotice({
          companyName,
          customer: { id: p.id, telegramChatId: p.telegram_chat_id },
          lotId: l.id,
          kind: 'birthday',
          amount: Number(l.amount),
          balance: await this.balanceOf(p.id, now),
          usedIn: await lotUses(this.dataSource.manager, l.id),
          maxPayPercent,
          expiresAt: new Date(l.expires_at),
        }),
      );
      await this.dataSource.query(
        `UPDATE bonus_lots SET notified = $2 WHERE id = $1`,
        [
          l.id,
          JSON.stringify({ telegram: Boolean(p.telegram_chat_id), app: true }),
        ],
      );
    }
    if (outbound.length) {
      await this.notifications.deliver(companyId, [], outbound);
    }
  }

  /**
   * 7 kun ichida yonadigan, hali eslatilmagan lotlar — mijozga BITTA xabar
   * (yig'indi, eng yaqin sana). Lotlar shartli UPDATE bilan belgilanadi:
   * ikki sweep bir vaqtda ishlasa ham xabar bir marta.
   */
  private async notifyExpiring(companyId: string, now: Date): Promise<number> {
    const [marked]: [
      {
        id: string;
        customer_id: string;
        remaining: string;
        expires_at: Date;
      }[],
      number,
    ] = await this.dataSource.query(
      `UPDATE bonus_lots SET expiry_notified_at = $2
        WHERE company_id = $1 AND expiry_notified_at IS NULL
          AND remaining > 0 AND expires_at > $2
          AND expires_at <= $2::timestamptz + make_interval(days => $3::int)
        RETURNING id, customer_id, remaining, expires_at`,
      [companyId, now, EXPIRY_NOTICE_DAYS],
    );
    if (!marked?.length) return 0;
    const byCustomer = new Map<
      string,
      { amount: number; at: Date; ids: string[] }
    >();
    for (const l of marked) {
      const cur = byCustomer.get(l.customer_id) ?? {
        amount: 0,
        at: new Date(l.expires_at),
        ids: [],
      };
      cur.amount += Number(l.remaining);
      if (new Date(l.expires_at) < cur.at) cur.at = new Date(l.expires_at);
      cur.ids.push(l.id);
      byCustomer.set(l.customer_id, cur);
    }
    const { companyName, people } = await this.recipients(companyId, [
      ...byCustomer.keys(),
    ]);
    const outbound: RoutedOutbound[] = [];
    for (const [customerId, v] of byCustomer) {
      const p = people.get(customerId);
      if (!p) continue;
      outbound.push(
        bonusExpiringNotice({
          companyName,
          customer: { id: p.id, telegramChatId: p.telegram_chat_id },
          amount: Math.floor(v.amount),
          expiresAt: v.at,
          dedupeKey: `bonus-expiry:${v.ids.sort()[0]}`,
        }),
      );
    }
    if (outbound.length) {
      await this.notifications.deliver(companyId, [], outbound);
    }
    return outbound.length;
  }
}
