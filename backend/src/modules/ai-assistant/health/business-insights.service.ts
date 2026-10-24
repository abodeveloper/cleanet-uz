import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { TenantContext } from '../../../common/context/tenant.context';
import { formatSom } from '../../../common/utils/money.util';
import { sanitizePromptText } from '../tools/assistant-message.util';
import { OrderQueryService } from '../../orders/order-query.service';
import { HEALTH_WINDOW_DAYS, hoursText, pct } from './business-health-rules';
import { ORDER_STAGE_LABEL_UZ as STAGE_LABEL } from './stage-labels';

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
      `SELECT o.id, o.order_number, o.status::text AS status, o.is_urgent,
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
        `- #${r.order_number}: ${STAGE_LABEL[r.status] ?? r.status}, ${hoursText(this.n(r.late_h))} kechikkan` +
        `${tags.length ? ` (${tags.join(', ')})` : ''} · Mijoz: ${this.name(r.customer)}` +
        `${r.staff ? ` · Xodim: ${this.name(r.staff)}` : ''}` +
        ` · Oxirgi o‘zgarish: ${hoursText(this.n(r.idle_h))} oldin`
      );
    });
    return {
      summary: [
        `Muddati o‘tgan ochiq buyurtmalar (eng eskisi birinchi, ko‘pi bilan 10 ta):`,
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
   * Qaytmay qo‘ygan doimiy mijozlar — kamida 2 marta buyurtma bergan,
   * oxirgisi 60–365 kun oldin. Eng ko‘p pul keltirganlari tepada.
   */
  async lapsedCustomers(): Promise<InsightResult> {
    const c = this.company();
    const rows = await this.rows(
      `SELECT cu.id, cu.full_name AS name, COUNT(o.id) AS orders,
              SUM(o.total_amount) AS spent,
              EXTRACT(DAY FROM now() - MAX(o.created_at)) AS days
         FROM customers cu JOIN orders o ON o.customer_id = cu.id AND o.status = 'completed'
        WHERE cu.company_id = $1
        GROUP BY cu.id, cu.full_name
       HAVING COUNT(o.id) >= 2
          AND MAX(o.created_at) < now() - interval '60 days'
          AND MAX(o.created_at) >= now() - interval '365 days'
        ORDER BY spent DESC`,
      [c],
    );
    const active = await this.rows(
      `SELECT COUNT(DISTINCT customer_id) AS n FROM orders
        WHERE company_id = $1 AND created_at >= now() - interval '60 days'`,
      [c],
    );
    if (rows.length === 0) {
      return {
        summary:
          'Qaytmay qo‘ygan doimiy mijoz yo‘q (2+ buyurtma, oxirgisi 60 kundan eski).',
      };
    }
    const lost = rows.reduce((s, r) => s + this.n(r.spent), 0);
    const top = rows.slice(0, 5);
    return {
      summary: [
        `Qaytmay qo‘ygan doimiy mijozlar: ${rows.length} ta (oxirgi 60 kunda faol mijozlar: ${this.n(active[0]?.n)} ta).`,
        `Ular ilgari jami ${formatSom(lost)} buyurtma bergan.`,
        ...top.map(
          (r) =>
            `- ${this.name(r.name)}: ${this.n(r.orders)} ta buyurtma, ${formatSom(r.spent)}, oxirgisi ${this.n(r.days)} kun oldin`,
        ),
      ].join('\n'),
      customers: top.map((r) => ({ id: r.id, name: r.name })),
    };
  }
}
