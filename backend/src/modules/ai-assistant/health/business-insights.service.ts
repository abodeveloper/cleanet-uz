import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { TenantContext } from '../../../common/context/tenant.context';
import { formatSom } from '../../../common/utils/money.util';
import { sanitizePromptText } from '../tools/assistant-message.util';
import { ROLE_LABELS } from '../tools/role-labels';
import { OrderQueryService } from '../../orders/order-query.service';
import { HEALTH_WINDOW_DAYS, hoursText, pct } from './business-health-rules';
import { ORDER_STAGE_LABEL_UZ as STAGE_LABEL } from './stage-labels';
import { agoText, lapsedByRhythm, rhythmText } from './customer-health-rules';
import { loadCustomerHistories } from './customer-history.query';

/**
 * Chuqurlashtiruvchi ma'lumot — salomatlik tekshiruvi topgan muammoning
 * SABABINI aniqlash uchun: aynan qaysi buyurtma, qaysi xodim, qaysi kun.
 *
 * Jamlanma «qayta yuvish 8%» deydi, bu yerdagi so‘rov esa «asosan
 * dog‘ sababli, gilam xizmatida, Bekzodda». Faqat O‘QISH, joriy korxona.
 * Mijoz/xodim nomi promptga tushadi — `sanitizePromptText` bilan.
 */
export type InsightResult = {
  summary: string;
  orders?: Array<{ id: string; orderNumber: number }>;
  customers?: Array<{ id: string; name: string }>;
};

const REWASH_LABEL: Record<string, string> = {
  stain: 'dog‘',
  dust: 'chang / qum',
  odor: 'hid',
  residue: 'shampun qoldig‘i',
  color: 'rang yuqqan',
  other: 'boshqa',
  incomplete: 'to‘liq tozalanmagan',
  damage: 'shikast',
  measure: 'o‘lcham xatosi',
  packaging: 'qadoq',
};

const PLACE_LABEL: Record<string, string> = {
  cash_drawer: 'Asosiy kassa',
  owner_cash: 'Rahbar kassasi',
  bank: 'Bank',
  click: 'Click',
  card: 'Karta',
};

@Injectable()
export class BusinessInsightsService {
  constructor(
    @InjectDataSource() private readonly db: DataSource,
    private readonly orderQuery: OrderQueryService,
  ) {}

  private company(): string {
    const id = TenantContext.getCompanyId();
    if (!id) throw new Error('Korxona konteksti yo‘q');
    return id;
  }

  /** Xom so‘rov — qatorlar matn/son qiymatli obyekt (pg decimal’ni matn qaytaradi). */
  private async rows(
    sql: string,
    params: unknown[],
  ): Promise<Array<Record<string, string>>> {
    const result: unknown = await this.db.query(sql, params);
    return result as Array<Record<string, string>>;
  }

  private n(v: unknown): number {
    const x = Number(v);
    return Number.isFinite(x) ? x : 0;
  }

  private name(v: unknown): string {
    return sanitizePromptText(v, 60) || '—';
  }

  /** Kechikkan va bosqichda qotgan buyurtmalar — raqami bilan, eng eskisi tepada. */
  async problemOrders(): Promise<InsightResult> {
    const c = this.company();
    const deadline = this.orderQuery.effectiveDeadlineSql('o');
    const rows = await this.rows(
      // Jami son alohida: ro'yxat 10 tada kesiladi, model esa «10 ta» derdi.
      `SELECT o.id, o.order_number, o.status::text AS status, o.is_urgent,
              COUNT(*) OVER() AS total,
              o.order_type::text AS order_type,
              cu.full_name AS customer,
              EXTRACT(EPOCH FROM (now() - (${deadline}))) / 3600 AS late_h,
              EXTRACT(EPOCH FROM (now() - o.updated_at)) / 3600 AS idle_h,
              (SELECT string_agg(DISTINCT u.full_name, ', ')
                 FROM order_items i JOIN users u ON u.id = COALESCE(i.packager_id, i.worker_id)
                WHERE i.order_id = o.id AND i.item_status NOT IN ('cancelled','lost')) AS staff
         FROM orders o JOIN customers cu ON cu.id = o.customer_id
        WHERE o.company_id = $1 AND o.status NOT IN ('completed','cancelled')
          AND (${deadline}) < now()
        ORDER BY (${deadline}) ASC
        LIMIT 10`,
      [c],
    );
    if (rows.length === 0) {
      return { summary: 'Muddati o‘tgan ochiq buyurtma yo‘q.' };
    }
    const lines = rows.map((r) => {
      const tags = [
        r.is_urgent ? 'shoshilinch' : '',
        r.order_type === 'express' ? 'tezkor' : '',
      ].filter(Boolean);
      return (
        `- № ${r.order_number}: ${STAGE_LABEL[r.status] ?? r.status}, ${hoursText(this.n(r.late_h))} kechikkan` +
        `${tags.length ? ` (${tags.join(', ')})` : ''} · Mijoz: ${this.name(r.customer)}` +
        `${r.staff ? ` · Xodim: ${this.name(r.staff)}` : ''}` +
        ` · Oxirgi o‘zgarish: ${hoursText(this.n(r.idle_h))} oldin`
      );
    });
    return {
      summary: [
        `Muddati o‘tgan ochiq buyurtmalar: JAMI ${this.n(rows[0].total)} ta${this.n(rows[0].total) > rows.length ? `, quyida eng eski ${rows.length} tasi` : ''}:`,
        ...lines,
      ].join('\n'),
      orders: rows.map((r) => ({
        id: r.id,
        orderNumber: this.n(r.order_number),
      })),
    };
  }

  /** Qayta yuvish: sabab, xizmat va xodim kesimida. */
  async rewashBreakdown(): Promise<InsightResult> {
    const c = this.company();
    const where = `i.company_id = $1 AND i.washed_at >= now() - make_interval(days => ${HEALTH_WINDOW_DAYS})
      AND i.item_status NOT IN ('cancelled','lost')`;
    const [byReason, byService, byWorker] = await Promise.all([
      this.rows(
        `SELECT COALESCE(i.rewash_category, 'other') AS k, COUNT(*) AS n
           FROM order_items i WHERE ${where} AND i.is_rewash
          GROUP BY 1 ORDER BY n DESC`,
        [c],
      ),
      this.rows(
        `SELECT s.name AS k, COUNT(*) AS total, COUNT(*) FILTER (WHERE i.is_rewash) AS n
           FROM order_items i JOIN services s ON s.id = i.service_id WHERE ${where}
          GROUP BY s.id, s.name HAVING COUNT(*) FILTER (WHERE i.is_rewash) > 0
          ORDER BY n DESC LIMIT 5`,
        [c],
      ),
      this.rows(
        `SELECT u.full_name AS k, COUNT(*) AS total, COUNT(*) FILTER (WHERE i.is_rewash) AS n
           FROM order_items i JOIN users u ON u.id = i.worker_id WHERE ${where}
          GROUP BY u.id, u.full_name ORDER BY n DESC, total DESC LIMIT 8`,
        [c],
      ),
    ]);
    const total = byReason.reduce((s, r) => s + this.n(r.n), 0);
    if (total === 0) {
      return {
        summary: `Oxirgi ${HEALTH_WINDOW_DAYS} kunda qayta yuvilgan buyum yo‘q.`,
      };
    }
    const rate = (r: Record<string, string>) =>
      `${this.n(r.n)} / ${this.n(r.total)} (${pct(this.n(r.n), this.n(r.total))}%)`;
    return {
      summary: [
        `Qayta yuvish, oxirgi ${HEALTH_WINDOW_DAYS} kun — jami ${total} ta buyum.`,
        `Sabab bo‘yicha: ${byReason.map((r) => `${REWASH_LABEL[r.k] ?? r.k} ${this.n(r.n)}`).join(', ')}`,
        `Xizmat bo‘yicha: ${byService.map((r) => `${this.name(r.k)} ${rate(r)}`).join(', ')}`,
        `Yuvuvchi bo‘yicha (qayta yuvilgan / yuvgan): ${byWorker.map((r) => `${this.name(r.k)} ${rate(r)}`).join(', ')}`,
      ].join('\n'),
    };
  }

  /** Kassa yopish farqlari — kun, kassa, kim yopdi, sabab. */
  /**
   * Davrda BERILGAN maosh (`employee_payments`, «Maosh berish» bilan bir
   * manba): xodim bo'yicha jami, turi va qaysi kassadan. Qoldiq (to'lanishi
   * kerak) — boshqa tool (`payroll_balances`).
   */
  async salaryPaid(
    range: { from: Date; to: Date },
    label: string,
  ): Promise<InsightResult> {
    const c = this.company();
    const rows = await this.rows(
      `SELECT u.full_name AS worker, u.role::text AS role,
              SUM(p.amount) AS total, COUNT(*) AS cnt,
              string_agg(DISTINCT p.type::text, ',') AS types,
              to_char(MAX(p.paid_at) AT TIME ZONE 'Asia/Tashkent', 'DD.MM') AS last_day
         FROM employee_payments p
         JOIN users u ON u.id = p.worker_id
        WHERE p.company_id = $1 AND p.paid_at >= $2 AND p.paid_at < $3
        GROUP BY u.full_name, u.role
        ORDER BY total DESC LIMIT 20`,
      [c, range.from, range.to],
    );
    if (rows.length === 0) {
      return {
        summary: `${label}: xodimlarga maosh berilmagan (to'lov yozuvi yo'q).`,
      };
    }
    const total = rows.reduce((s, r) => s + this.n(r.total), 0);
    const TYPE: Record<string, string> = {
      advance: 'avans',
      settlement: 'hisob-kitob',
      reimbursement: 'xarajat qoplash',
    };
    return {
      summary: [
        `${label}: ${rows.length} xodimga jami ${formatSom(total)} berildi.`,
        ...rows.map(
          (r) =>
            `- ${this.name(r.worker)} (${(ROLE_LABELS as Record<string, string>)[r.role] ?? r.role}): ${formatSom(this.n(r.total))}, ${this.n(r.cnt)} marta (${(
              r.types ?? ''
            )
              .split(',')
              .map((t) => TYPE[t] ?? t)
              .join(', ')}), oxirgisi ${r.last_day}`,
        ),
      ].join('\n'),
    };
  }

  /**
   * Davrdagi pul TOPSHIRISHLARI: kassalar orasidagi o'tkazmalar
   * (`money_transfers` — kim, qayerdan qayerga, holati) va xodim yig'ib kassir
   * qabul qilgan to'lovlar (`isCollectedByStaff` qoidasi — yig'uvchi ≠
   * tasdiqlovchi). «Kassalar» va «Kunlik yopish» bilan bir manba.
   */
  async cashHandovers(
    range: { from: Date; to: Date },
    label: string,
  ): Promise<InsightResult> {
    const c = this.company();
    const place = (alias: string) =>
      `COALESCE(NULLIF(${alias}.name, ''), CASE ${alias}.kind::text WHEN 'cash_drawer' THEN 'Asosiy kassa' WHEN 'owner_cash' THEN 'Rahbar kassasi' WHEN 'bank' THEN 'Bank' WHEN 'click' THEN 'Click' ELSE 'Karta' END)`;
    const [transfers, collected] = await Promise.all([
      this.rows(
        `SELECT to_char(t.created_at AT TIME ZONE 'Asia/Tashkent', 'DD.MM HH24:MI') AS at,
                t.amount, t.status::text AS status,
                ${place('fp')} AS from_place, ${place('tp')} AS to_place,
                cu.full_name AS by_name, ru.full_name AS resolver
           FROM money_transfers t
           JOIN money_places fp ON fp.id = t.from_place_id
           JOIN money_places tp ON tp.id = t.to_place_id
           LEFT JOIN users cu ON cu.id = t.created_by_id
           LEFT JOIN users ru ON ru.id = t.resolved_by_id
          WHERE t.company_id = $1 AND t.created_at >= $2 AND t.created_at < $3
            AND t.status::text <> 'cancelled'
          ORDER BY t.created_at DESC LIMIT 15`,
        [c, range.from, range.to],
      ),
      this.rows(
        `SELECT cu.full_name AS collector, ku.full_name AS cashier,
                SUM(p.amount) AS total, COUNT(*) AS cnt
           FROM payments p
           JOIN users cu ON cu.id = p.collected_by_id
           JOIN users ku ON ku.id = p.confirmed_by_id
          WHERE p.company_id = $1 AND p.confirmed_at >= $2 AND p.confirmed_at < $3
            AND p.collected_by_id <> p.confirmed_by_id
            AND p.status::text = 'completed'
          GROUP BY cu.full_name, ku.full_name
          ORDER BY total DESC LIMIT 15`,
        [c, range.from, range.to],
      ),
    ]);
    if (!transfers.length && !collected.length) {
      return {
        summary: `${label}: kassaga hech kim pul topshirmagan (kassalar orasida o'tkazma ham, xodimdan qabul qilingan to'lov ham yo'q).`,
      };
    }
    const STATUS: Record<string, string> = {
      pending: 'qabul kutilmoqda',
      confirmed: 'qabul qilindi',
      rejected: 'rad etildi',
    };
    const lines = [`${label}: pul topshirishlari.`];
    if (collected.length) {
      lines.push("Xodim yig'ib, kassada qabul qilingan to'lovlar:");
      for (const r of collected) {
        lines.push(
          `- ${this.name(r.collector)} → ${this.name(r.cashier)}: ${formatSom(this.n(r.total))} (${this.n(r.cnt)} ta to'lov)`,
        );
      }
    }
    if (transfers.length) {
      lines.push("Kassalar orasidagi o'tkazmalar:");
      for (const r of transfers) {
        lines.push(
          `- ${r.at}: ${this.name(r.by_name)} ${this.name(r.from_place)} → ${this.name(r.to_place)} ${formatSom(this.n(r.amount))} — ${STATUS[r.status] ?? r.status}${r.resolver && r.status !== 'pending' ? ` (${this.name(r.resolver)})` : ''}`,
        );
      }
    }
    return { summary: lines.join('\n') };
  }

  async cashCloseHistory(): Promise<InsightResult> {
    const c = this.company();
    const rows = await this.rows(
      `SELECT to_char(r.business_date, 'DD.MM') AS day, r.difference, r.note,
              COALESCE(p.name, p.kind::text) AS place, p.kind::text AS kind,
              u.full_name AS closer
         FROM cash_close_records r
         LEFT JOIN money_places p ON p.id = r.place_id
         LEFT JOIN users u ON u.id = r.closed_by_id
        WHERE r.company_id = $1 AND r.closed_at IS NOT NULL AND r.difference <> 0
          AND r.business_date >= (now() AT TIME ZONE 'Asia/Tashkent')::date - ${HEALTH_WINDOW_DAYS}
        ORDER BY r.business_date DESC LIMIT 15`,
      [c],
    );
    if (rows.length === 0) {
      return {
        summary: `Oxirgi ${HEALTH_WINDOW_DAYS} kunda kassa farqsiz yopilgan (yoki yopilmagan).`,
      };
    }
    return {
      summary: [
        `Farq bilan yopilgan kunlar (oxirgi ${HEALTH_WINDOW_DAYS} kun):`,
        ...rows.map((r) => {
          const d = this.n(r.difference);
          const place =
            r.place === r.kind
              ? (PLACE_LABEL[r.kind] ?? r.place)
              : this.name(r.place);
          return (
            `- ${r.day} · ${place} · ${d < 0 ? `${formatSom(-d)} kam` : `${formatSom(d)} ortiqcha`}` +
            ` · Yopdi: ${this.name(r.closer)}${r.note ? ` · Sabab: ${sanitizePromptText(r.note, 120)}` : ''}`
          );
        }),
      ].join('\n'),
    };
  }

  /**
   * Qaytmay qo‘ygan doimiy mijozlar — mijozning O‘Z ritmi bo‘yicha
   * («Tahlil» dagi `lapsed_customers` topilmasi bilan BIR qoida va so‘rov).
   * Ilgari «2+ buyurtma, oxirgisi 60 kundan eski» edi — gilamni yilda bir-ikki
   * marta yuvadigan mijoz ham «yo‘qotilgan» bo‘lib chiqardi.
   */
  async lapsedCustomers(): Promise<InsightResult> {
    const histories = await loadCustomerHistories(this.db, this.company());
    const rows = lapsedByRhythm(histories, new Date());
    if (rows.length === 0) {
      return {
        summary: `Odatdagi vaqtida qaytmagan doimiy mijoz yo‘q (doimiy — 3+ buyurtma; jami ${histories.length} ta).`,
      };
    }
    const lost = rows.reduce((s, r) => s + r.spent, 0);
    const top = rows.slice(0, 5);
    return {
      summary: [
        `Odatdagi vaqtida qaytmagan doimiy mijozlar: ${rows.length} ta (doimiy mijozlar — 3+ buyurtma: ${histories.length} ta).`,
        `Ular ilgari jami ${formatSom(lost)} to‘lagan.`,
        ...top.map(
          (r) =>
            `- ${this.name(r.name)}: odatda ${rhythmText(r.typicalGapDays)} kelardi, oxirgi buyurtma ${agoText(r.silentDays)} oldin, ${r.orders} ta buyurtma, ${formatSom(r.spent)}`,
        ),
      ].join('\n'),
      customers: top.map((r) => ({ id: r.id, name: r.name })),
    };
  }
}
