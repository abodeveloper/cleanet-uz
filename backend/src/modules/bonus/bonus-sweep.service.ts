import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { DataSource } from 'typeorm';
import { normalizeBonusProgram } from '../../common/settings/bonus-program';
import { bonusExpiresAt } from './bonus-rules';

/**
 * Davriy bonus ishlari. Hammasi IDEMPOTENT (`dedupe_key`), shuning uchun
 * ikki marta ishlasa ham bonus bir marta tushadi. Hodisa ilmog'i emas —
 * buyurtma yakunlanadigan yo'l ko'p (`ReferralRewardsService` bilan bir sabab).
 *
 * - Keshbek: yakunlangan buyurtmaning PUL bilan to'langan qismidan
 *   (`total_amount` — aksiya va bonus allaqachon ayrilgan). Faqat dastur
 *   yoqilgandan keyin yakunlanganlarga.
 * - Tug'ilgan kun: Toshkent sanasi bo'yicha, yiliga bir marta. Sana kamida
 *   30 kun oldin kiritilgan bo'lishi shart — «bugun tug'ilganman» deb yozib
 *   darhol sovg'a olinmasin.
 * - Bekor qilingan buyurtma ushlab turgan bonus mijozga qaytadi (bekor
 *   qilishning har yo'li `releaseOrderBonus` ni chaqirmasa ham).
 */
@Injectable()
export class BonusSweepService {
  private readonly logger = new Logger(BonusSweepService.name);

  constructor(private readonly dataSource: DataSource) {}

  @Cron(CronExpression.EVERY_10_MINUTES)
  async sweepCron(): Promise<void> {
    await this.sweep().catch((err) =>
      this.logger.warn(`Bonus tekshiruvi: ${String(err)}`),
    );
  }

  async sweep(
    now = new Date(),
  ): Promise<{ cashback: number; birthday: number }> {
    const q = this.dataSource.manager;
    await q.query(`
      UPDATE bonus_lots l SET remaining = l.remaining + r.amount, updated_at = now()
        FROM bonus_redemptions r JOIN orders o ON o.id = r.order_id
       WHERE o.status = 'cancelled' AND l.id = r.lot_id`);
    await q.query(`
      DELETE FROM bonus_redemptions r USING orders o
       WHERE o.id = r.order_id AND o.status = 'cancelled'`);

    const companies: { id: string; bonus_program: unknown }[] = await q.query(
      `SELECT id, bonus_program FROM companies
        WHERE (bonus_program->>'enabled')::boolean IS TRUE`,
    );
    let cashback = 0;
    let birthday = 0;
    for (const c of companies) {
      const p = normalizeBonusProgram(c.bonus_program);
      if (!p.enabled) continue;
      if (p.cashbackPercent > 0 && p.enabledAt) {
        const rows: unknown[] = await q.query(
          `INSERT INTO bonus_lots
             (company_id, customer_id, kind, amount, remaining, expires_at, dedupe_key, order_id)
           SELECT o.company_id, o.customer_id, 'cashback', x.amt, x.amt,
                  o.completed_at + make_interval(months => $3::int),
                  'cashback:' || o.id, o.id
             FROM orders o
             CROSS JOIN LATERAL (
               SELECT FLOOR(GREATEST(o.total_amount - o.waived_amount, 0) * $2::numeric / 100) AS amt
             ) x
            WHERE o.company_id = $1 AND o.status = 'completed'
              AND o.customer_id IS NOT NULL
              AND o.completed_at >= $4 AND x.amt >= 1
           ON CONFLICT (company_id, customer_id, dedupe_key)
             WHERE dedupe_key IS NOT NULL DO NOTHING
           RETURNING id`,
          [c.id, p.cashbackPercent, p.validMonths, p.enabledAt],
        );
        cashback += rows.length;
      }
      if (p.birthdayGift > 0) {
        const year = new Date(now.getTime() + 5 * 3600_000).getUTCFullYear();
        const rows: unknown[] = await q.query(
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
           RETURNING id`,
          [
            c.id,
            p.birthdayGift,
            bonusExpiresAt(now, p.validMonths),
            `birthday:${year}`,
            now,
          ],
        );
        birthday += rows.length;
      }
    }
    return { cashback, birthday };
  }
}
