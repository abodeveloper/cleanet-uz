import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { Between, Repository } from 'typeorm';
import { businessDateKey } from '../../../common/utils/business-time.util';
import { businessDayEdge } from '../../../common/utils/date-range.util';
import {
  DUE_AT_SQL,
  DUE_ORDER_SQL,
  DUE_READY_SQL,
} from '../../../common/utils/due-orders.util';
import { FIRST_ORDER_SQL } from '../../../common/utils/customer-stage.util';
import { BusinessDayStat } from '../../../entities/business-day-stat.entity';
import {
  type BusinessDay,
  enumerateDays,
  mergeDays,
  shiftDay,
} from './business-stats-rules';

/** Hisobotlar bilan BIR XIL kun ifodasi (`reports.service.ts` → BUSINESS_DAY). */
const DAY = (col: string) =>
  `to_char(${col} + interval '5 hours', 'YYYY-MM-DD')`;

/** Yetishmagan kunlarni to'ldirishda eng uzoq orqaga. */
const MAX_BACKFILL_DAYS = 400;
/**
 * Har kecha qayta hisoblanadigan kunlar. O'tgan kun keyin ham o'zgaradi:
 * chiqim `spent_at` kuniga, lekin TASDIQDAN keyin tushadi; bekor qilish —
 * buyurtma ochilgan kunga; to'lov qaytarilishi. Ilgari 2 kun edi va «Tahlil»
 * ko'rsatkichi «Hisobotlar» dan ajrab qolardi (2026-12-07). 40 — 30 kunlik
 * ko'rinish va bir oylik kechikkan tasdiqni qoplaydi.
 */
export const RECOMPUTE_DAYS = 40;

/** Kun oxiri; `until` berilsa — shu paytgacha. */
const dayEnd = (day: string, until?: Date): Date =>
  until ?? (businessDayEdge(shiftDay(day, 1), 'start') as Date);

type Part = Array<Partial<BusinessDay> & { day: string }>;

/**
 * Kunlik biznes ko'rsatkichlari (`business_day_stats`).
 *
 * Raqamlar «Hisobotlar» bilan AYNAN bir qoidada — ikki ekranda ikki xil
 * tushum chiqmasin:
 * - tushum — `payments.status = completed`, kuni `COALESCE(confirmed_at,
 *   created_at)` (`sumPayments`);
 * - chiqim — `expenses.status = approved`, `spent_at` (`sumExpenses`);
 * - yopilgan / o'rtacha chek — `orders.completed_at` (`getOverview`);
 * - qaytgan mijoz — oldin bekor qilinmagan buyurtmasi borlar (`repeatQb`);
 * - m² — o'lchov birligi `sq_meter` bo'lgan xizmatlar maydoni.
 * - vaqtida tayyor — muddati shu kuni kelgan buyurtmalar (`due-orders.util`),
 *   «Tsex → Tahlil» bilan bir qoida.
 * Bajarilish vaqti joyida yuvishsiz: u yerda muddat — tashrif.
 */
@Injectable()
export class BusinessStatsService {
  private readonly logger = new Logger(BusinessStatsService.name);

  constructor(
    @InjectRepository(BusinessDayStat)
    private readonly repo: Repository<BusinessDayStat>,
  ) {}

  /**
   * `from` … `to` kunlari. O'tgan kunlar jadvaldan (yetishmagani shu yerda
   * hisoblanib yoziladi), bugun — jonli, saqlanmaydi.
   *
   * PUL (tushum, chiqim) esa har kunga JONLI: o'tgan kunning puli keyin
   * yoziladi. Haftalik ish haqi varaqasi dushanba ertalab yoziladi-yu, sanasi
   * yakshanba — jadval tundagi nusxani berar va AI bir savolda 1 985 000,
   * boshqasida (`pnl_report`) 4 862 280 so'm chiqim derdi (2026-12-22).
   * MUDDAT ham jonli: kechikkan buyurtma keyin tayyor bo'ladi, qayta yuvishga
   * qaytgani esa yana kechikadi, «Tsex» sahifasi esa hozirgi holatni aytadi.
   *
   * `until` — oxirgi kunning faqat shu paytgacha bo'lgan qismi.
   */
  async range(
    companyId: string,
    from: string,
    to: string,
    until?: Date,
  ): Promise<BusinessDay[]> {
    const today = businessDateKey(new Date());
    const oldest = shiftDay(today, -MAX_BACKFILL_DAYS);
    const start = from < oldest ? oldest : from;
    const end = to > today ? today : to;
    if (start > end) return [];

    const pastEnd = end < today ? end : shiftDay(today, -1);
    const stored =
      start <= pastEnd
        ? await this.ensureStored(companyId, start, pastEnd)
        : [];
    const [live, money, due] = await Promise.all([
      until || end === today
        ? this.compute(companyId, end, end, until)
        : Promise.resolve([]),
      this.moneyByDay(companyId, start, end, until),
      this.dueByDay(companyId, start, end, until),
    ]);
    return [...stored.filter((d) => d.day !== live[0]?.day), ...live].map(
      (d) => ({
        ...d,
        // Yozuv o'chirilgan yoki bekor qilingan kun jonli ro'yxatda yo'q — nol.
        revenue: money.revenue.get(d.day) ?? 0,
        expenses: money.expenses.get(d.day) ?? 0,
        promisedCompleted: due.get(d.day)?.due ?? 0,
        onTimeCompleted: due.get(d.day)?.onTime ?? 0,
      }),
    );
  }

  /**
   * Davr va undan OLDINGI teng davr — sahifa ham, chat ham shundan.
   *
   * Davr hali tugamagan bo'lsa oldingisidan ham faqat shu paytgacha o'tgan
   * qismi solishtiriladi (`previousDateRange` bilan bir qoida): ertalab bugun
   * bo'sh, o'sha to'liq 7 kun bilan solishtirilib, o'sayotgan korxonaga qizil
   * «−9%» chiqardi (2026-12-23). `previous.days` — grafikdagi punktir uchun
   * to'liq davr, foiz `previous.compared` dan.
   */
  async period(companyId: string, from: string, to: string) {
    const now = new Date();
    const today = businessDateKey(now);
    const length = enumerateDays(from, to).length;
    const prevFrom = shiftDay(from, -length);
    const prevTo = shiftDay(from, -1);
    const running = from <= today && today <= to;
    const sameDay = shiftDay(today, -length);
    const [days, prevDays, compared] = await Promise.all([
      this.range(companyId, from, to),
      this.range(companyId, prevFrom, prevTo),
      running
        ? this.range(
            companyId,
            prevFrom,
            sameDay,
            new Date(now.getTime() - length * 86_400_000),
          )
        : null,
    ]);
    return {
      days,
      previous: {
        from: prevFrom,
        to: running ? sameDay : prevTo,
        days: prevDays,
        compared: compared ?? prevDays,
      },
    };
  }

  /** Muddati shu kuni kelgan (hozirgacha) buyurtmalar va vaqtida bo'lgani. */
  private async dueByDay(
    companyId: string,
    from: string,
    to: string,
    until?: Date,
  ): Promise<Map<string, { due: number; onTime: number }>> {
    const now = new Date();
    const end = dayEnd(to, until);
    const rows = await this.repo.query<
      Array<{ day: string; due: string; on_time: string }>
    >(
      `SELECT ${DAY(DUE_AT_SQL)} AS day, COUNT(*) AS due,
              COUNT(*) FILTER (WHERE ${DUE_READY_SQL} <= ${DUE_AT_SQL}) AS on_time
         FROM orders o
        WHERE o.company_id = $1 AND ${DUE_ORDER_SQL}
          AND ${DUE_AT_SQL} >= $2 AND ${DUE_AT_SQL} < $3
        GROUP BY 1`,
      [companyId, businessDayEdge(from, 'start'), end < now ? end : now],
    );
    return new Map(
      rows.map((r) => [
        r.day,
        { due: Number(r.due) || 0, onTime: Number(r.on_time) || 0 },
      ]),
    );
  }

  /** Har kecha 01:00 (Toshkent): oxirgi `RECOMPUTE_DAYS` kun qayta. */
  @Cron('0 1 * * *', { timeZone: 'Asia/Tashkent' })
  async nightly(): Promise<void> {
    await this.recompute(RECOMPUTE_DAYS);
  }

  /**
   * Yakshanba 02:00: butun saqlanadigan tarix (`MAX_BACKFILL_DAYS`) — 90
   * kunlik ko'rinish, o'tgan davr bilan solishtirish va prognoz ham eski
   * kunlarga tayanadi; ularga kechikib tushgan tuzatish ham bir haftada
   * yetib boradi. Rad etilgan: har kecha 400 kun — keraksiz yuk.
   */
  @Cron('0 2 * * 0', { timeZone: 'Asia/Tashkent' })
  async weekly(): Promise<void> {
    await this.recompute(MAX_BACKFILL_DAYS);
  }

  async recompute(days: number): Promise<void> {
    const today = businessDateKey(new Date());
    const from = shiftDay(today, -days);
    const to = shiftDay(today, -1);
    const companies = await this.repo.query<Array<{ id: string }>>(
      `SELECT id FROM companies WHERE is_active = true AND archived_at IS NULL`,
    );
    for (const c of companies) {
      try {
        await this.store(c.id, await this.compute(c.id, from, to));
      } catch (err) {
        this.logger.warn(
          `Kunlik ko'rsatkich yozilmadi (${c.id}): ${String(err)}`,
        );
      }
    }
  }

  private async ensureStored(
    companyId: string,
    from: string,
    to: string,
  ): Promise<BusinessDay[]> {
    const rows = await this.repo.find({
      where: { companyId, day: Between(from, to) },
      order: { day: 'ASC' },
    });
    const have = new Set(rows.map((r) => r.day));
    const missing = enumerateDays(from, to).filter((d) => !have.has(d));
    if (missing.length === 0) return rows.map(toBusinessDay);

    // Bitta so'rov to'plami bilan butun bo'shliq (kun bo'yicha guruhlangan).
    const computed = await this.compute(
      companyId,
      missing[0],
      missing[missing.length - 1],
    );
    const fresh = computed.filter((d) => !have.has(d.day));
    await this.store(companyId, fresh);
    const all = [...rows.map(toBusinessDay), ...fresh];
    return all.sort((a, b) => a.day.localeCompare(b.day));
  }

  private async store(companyId: string, days: BusinessDay[]): Promise<void> {
    if (days.length === 0) return;
    await this.repo.upsert(
      days.map((d) => ({ ...d, companyId, computedAt: new Date() })),
      { conflictPaths: ['companyId', 'day'] },
    );
  }

  /** Tushum va chiqim kun bo'yicha, xom jadvallardan (`getPnl` qoidasi). */
  private async moneyByDay(
    companyId: string,
    from: string,
    to: string,
    until?: Date,
  ): Promise<{ revenue: Map<string, number>; expenses: Map<string, number> }> {
    const p = [
      companyId,
      businessDayEdge(from, 'start') as Date,
      dayEnd(to, until),
    ];
    type Row = { day: string; v: string };
    const [revenue, expenses] = await Promise.all([
      this.repo.query<Row[]>(
        `SELECT ${DAY('COALESCE(p.confirmed_at, p.created_at)')} AS day,
                SUM(p.amount) AS v
           FROM payments p
          WHERE p.company_id = $1 AND p.status = 'completed'
            AND COALESCE(p.confirmed_at, p.created_at) >= $2
            AND COALESCE(p.confirmed_at, p.created_at) < $3
          GROUP BY 1`,
        p,
      ),
      this.repo.query<Row[]>(
        `SELECT ${DAY('e.spent_at')} AS day, SUM(e.amount) AS v
           FROM expenses e
          WHERE e.company_id = $1 AND e.status = 'approved'
            AND e.spent_at >= $2 AND e.spent_at < $3
          GROUP BY 1`,
        p,
      ),
    ]);
    const byDay = (rows: Row[]) =>
      new Map(rows.map((r) => [r.day, Number(r.v) || 0]));
    return { revenue: byDay(revenue), expenses: byDay(expenses) };
  }

  /** Xom jadvallardan kun bo'yicha hisob (saqlamaydi). */
  async compute(
    companyId: string,
    from: string,
    to: string,
    until?: Date,
  ): Promise<BusinessDay[]> {
    const fromAt = businessDayEdge(from, 'start') as Date;
    const toAt = dayEnd(to, until);
    const p = [companyId, fromAt, toAt];
    const q = <T>(sql: string) => this.repo.query<T>(sql, p);

    const [money, due, created, completed, washed, customers] =
      await Promise.all([
        this.moneyByDay(companyId, from, to, until),
        this.dueByDay(companyId, from, to, until),
        q<
          Array<{
            day: string;
            n: string;
            cancelled: string;
            returning: string;
          }>
        >(
          `SELECT ${DAY('o.created_at')} AS day,
                  COUNT(*) AS n,
                  COUNT(*) FILTER (WHERE o.status = 'cancelled') AS cancelled,
                  COUNT(*) FILTER (WHERE o.status <> 'cancelled' AND EXISTS (
                    SELECT 1 FROM orders prev
                     WHERE prev.customer_id = o.customer_id
                       AND prev.company_id = o.company_id
                       AND prev.id <> o.id
                       AND prev.status <> 'cancelled'
                       AND prev.created_at < o.created_at)) AS returning
             FROM orders o
            WHERE o.company_id = $1 AND o.created_at >= $2 AND o.created_at < $3
            GROUP BY 1`,
        ),
        q<
          Array<{
            day: string;
            n: string;
            amount: string;
            lead_sum: string | null;
            lead_n: string;
            lead_median: string | null;
          }>
        >(
          `WITH c AS (
             SELECT ${DAY('o.completed_at')} AS day, o.total_amount,
                    CASE WHEN o.fulfillment_mode <> 'on_site' AND o.picked_up_at IS NOT NULL
                         THEN EXTRACT(EPOCH FROM (o.completed_at - o.picked_up_at)) / 3600 END AS lead_h
               FROM orders o
              WHERE o.company_id = $1 AND o.status = 'completed'
                AND o.completed_at >= $2 AND o.completed_at < $3)
           SELECT day, COUNT(*) AS n, SUM(total_amount) AS amount,
                  SUM(lead_h) AS lead_sum,
                  COUNT(lead_h) AS lead_n,
                  percentile_cont(0.5) WITHIN GROUP (ORDER BY lead_h) AS lead_median
             FROM c GROUP BY day`,
        ),
        q<
          Array<{ day: string; n: string; rewash: string; area: string | null }>
        >(
          `SELECT ${DAY('i.washed_at')} AS day,
                  COUNT(*) AS n,
                  COUNT(*) FILTER (WHERE i.is_rewash) AS rewash,
                  SUM(CASE WHEN s.unit_type = 'sq_meter' THEN COALESCE(i.area, 0) ELSE 0 END) AS area
             FROM order_items i
             JOIN services s ON s.id = i.service_id
            WHERE i.company_id = $1 AND i.washed_at >= $2 AND i.washed_at < $3
            GROUP BY 1`,
        ),
        q<Array<{ day: string; n: string }>>(
          // Yangi mijoz = BIRINCHI buyurtmasi shu kunda (bazaga yozilgan kun
          // emas — qiziqqan odam ham bazada saqlanadi, `customer-stage.util`).
          `SELECT ${DAY('f.first_at')} AS day, COUNT(*) AS n
             FROM (${FIRST_ORDER_SQL}) f
            WHERE f.first_at >= $2 AND f.first_at < $3
            GROUP BY 1`,
        ),
      ]);

    const n = (v: string | number | null | undefined) => Number(v ?? 0) || 0;
    const parts: Part[] = [
      [...money.revenue].map(([day, revenue]) => ({ day, revenue })),
      [...money.expenses].map(([day, expenses]) => ({ day, expenses })),
      [...due].map(([day, d]) => ({
        day,
        promisedCompleted: d.due,
        onTimeCompleted: d.onTime,
      })),
      created.map((r) => ({
        day: r.day,
        ordersCreated: n(r.n),
        ordersCancelled: n(r.cancelled),
        ordersReturning: n(r.returning),
      })),
      completed.map((r) => ({
        day: r.day,
        ordersCompleted: n(r.n),
        completedAmount: n(r.amount),
        leadHoursSum: Math.round(n(r.lead_sum) * 100) / 100,
        leadCount: n(r.lead_n),
        leadHoursMedian:
          r.lead_median == null
            ? null
            : Math.round(n(r.lead_median) * 100) / 100,
      })),
      washed.map((r) => ({
        day: r.day,
        itemsWashed: n(r.n),
        rewashItems: n(r.rewash),
        areaWashed: Math.round(n(r.area) * 100) / 100,
      })),
      customers.map((r) => ({ day: r.day, newCustomers: n(r.n) })),
    ];
    return mergeDays(enumerateDays(from, to), parts);
  }
}

function toBusinessDay(row: BusinessDayStat): BusinessDay {
  const { id: _id, companyId: _c, computedAt: _t, ...rest } = row;
  return rest;
}
