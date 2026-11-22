import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Repository } from 'typeorm';
import { TenantContext } from '../../common/context/tenant.context';
import { OrderActivityType, OrderLifecycleStatus } from '../../common/enums';
import { OrderActivityLogService } from '../../common/services/order-activity-log.service';
import {
  LOW_RATING_MAX,
  type RatingReason,
} from '../../common/settings/customer-bot';
import { Order } from '../../entities/order.entity';

export type RateResult =
  | 'thanks'
  /** Past baho — izoh so'raladi, hodisa izohdan keyin yoziladi. */
  | 'ask_comment'
  | 'already'
  | 'not_found';

/**
 * Mijozning botdagi bahosi.
 *
 * Baho buyurtmaga BIR MARTA yoziladi (`customer_rating`), hodisa esa
 * jurnalga (`CUSTOMER_RATED`) — rahbar xabari shu hodisadan routerda
 * chiqadi. Past bahoda hodisa izoh kelgach (yoki o'tkazib yuborilgach)
 * yoziladi: aks holda rahbar sababsiz «2 baho» xabarini, keyin alohida
 * izohni olib, ikki xabarni o'zi bog'lashi kerak bo'lardi.
 */
@Injectable()
export class CustomerRatingService {
  private readonly logger = new Logger(CustomerRatingService.name);

  constructor(
    @InjectRepository(Order)
    private readonly orderRepo: Repository<Order>,
    private readonly activityLog: OrderActivityLogService,
  ) {}

  async rate(
    customerId: string,
    orderId: string,
    stars: number,
  ): Promise<RateResult> {
    if (!Number.isInteger(stars) || stars < 1 || stars > 5) return 'not_found';
    const order = await this.orderRepo.findOne({
      where: {
        id: orderId,
        customerId,
        status: OrderLifecycleStatus.COMPLETED,
      },
      select: ['id', 'companyId', 'customerRating'],
    });
    if (!order) return 'not_found';
    if (order.customerRating != null) return 'already';

    // Faqat hali baholanmagan qatorga — ikki marta bosilgan tugma bahoni
    // almashtirmasin.
    const res = await this.orderRepo.update(
      { id: order.id, customerRating: IsNull() },
      { customerRating: stars, customerRatedAt: new Date() },
    );
    if (!res.affected) return 'already';

    if (stars <= LOW_RATING_MAX) return 'ask_comment';
    await this.logRated(order.companyId, order.id, stars, null);
    return 'thanks';
  }

  /**
   * Past baho SABABI (tugmadan). Bir marta, faqat past bahoga va hali
   * izoh/hodisa yozilmagan buyurtmaga — hodisa izohdan keyin yoziladi.
   */
  async setReason(
    customerId: string,
    orderId: string,
    reason: RatingReason,
  ): Promise<boolean> {
    const res = await this.orderRepo
      .createQueryBuilder()
      .update(Order)
      .set({ customerRatingReason: reason })
      .where('id = :orderId AND customer_id = :customerId', {
        orderId,
        customerId,
      })
      .andWhere('customer_rating <= :low', { low: LOW_RATING_MAX })
      .andWhere(
        'customer_rating_reason IS NULL AND customer_rating_comment IS NULL',
      )
      .execute();
    return !!res.affected;
  }

  /**
   * «Shikoyat qilish» (bot) — baho qo'ygandan keyin ham. Mijozning oxirgi
   * so'zi «Shikoyatim bor» = 1: baho 1 ga, sabab/izoh/buyum tozalanadi,
   * keyin oddiy past baho yo'li (sabab → buyum → izoh). Hodisa YANGIDAN
   * yoziladi — `isLogged` faqat shu bahodan keyingisini sanaydi.
   */
  async startComplaint(customerId: string, orderId: string): Promise<boolean> {
    const res = await this.orderRepo
      .createQueryBuilder()
      .update(Order)
      .set({
        customerRating: 1,
        customerRatedAt: () => 'now()',
        customerRatingReason: null,
        customerRatingComment: null,
        customerRatingItemIds: null,
      })
      .where('id = :orderId AND customer_id = :customerId AND status = :done', {
        orderId,
        customerId,
        done: OrderLifecycleStatus.COMPLETED,
      })
      .execute();
    return !!res.affected;
  }

  /** «Shikoyat qilish» mumkinmi — mijozning yakunlangan buyurtmasi. */
  async canComplain(customerId: string, orderId: string): Promise<boolean> {
    return this.orderRepo.exist({
      where: { id: orderId, customerId, status: OrderLifecycleStatus.COMPLETED },
    });
  }

  /** Muammoli buyum(lar) — past bahoda, hodisadan OLDIN (shikoyat shundan oladi). */
  async setItems(customerId: string, orderId: string, itemIds: string[]): Promise<void> {
    await this.orderRepo
      .createQueryBuilder()
      .update(Order)
      .set({ customerRatingItemIds: itemIds.length ? itemIds : null })
      .where('id = :orderId AND customer_id = :customerId', { orderId, customerId })
      .andWhere('customer_rating <= :low', { low: LOW_RATING_MAX })
      .execute();
  }

  /** Past bahoning izohi (`null` — mijoz o'tkazib yubordi). */
  async comment(
    customerId: string,
    orderId: string,
    text: string | null,
  ): Promise<boolean> {
    const order = await this.orderRepo.findOne({
      where: { id: orderId, customerId },
      select: [
        'id',
        'companyId',
        'customerRating',
        'customerRatingComment',
        'customerRatingReason',
      ],
    });
    if (!order?.customerRating || order.customerRatingComment) return false;
    const clean = text?.trim().slice(0, 1000) || null;
    if (clean) {
      await this.orderRepo.update(
        { id: order.id },
        { customerRatingComment: clean },
      );
    }
    // Yuqori baho hodisasi `rate()` da allaqachon yozilgan — ixtiyoriy izoh
    // uni takrorlamaydi (jurnalda ikki marta «baholadi» turardi). Izoh
    // buyurtma tafsilotida ko'rinadi.
    // Izoh kech kelgan bo'lsa (hodisa jim baho sifatida yozilgan) — faqat
    // izoh saqlanadi, ikkinchi «baholadi» va ikkinchi xabar yo'q.
    if (order.customerRating <= LOW_RATING_MAX && !(await this.isLogged(order.id))) {
      await this.logRated(
        order.companyId,
        order.id,
        order.customerRating,
        clean,
        order.customerRatingReason,
      );
    }
    return true;
  }

  /**
   * 1–3 ⭐ qo'yib izoh ham yozmagan, «O'tkazish» ham bosmagan mijoz —
   * 30 daqiqadan keyin hodisa izohsiz yoziladi: aks holda rahbar past baho
   * haqida umuman bilmasdi va shikoyat ochilmasdi.
   */
  @Cron(CronExpression.EVERY_10_MINUTES)
  async finalizeSilentLowRatings(): Promise<void> {
    if (process.env.NODE_ENV === 'test') return;
    try {
      const rows: {
        id: string;
        company_id: string;
        customer_rating: number;
        customer_rating_reason: string | null;
      }[] = await this.orderRepo.query(
        `SELECT o.id, o.company_id, o.customer_rating, o.customer_rating_reason
           FROM orders o
          WHERE o.customer_rating <= $1
            AND o.customer_rating_comment IS NULL
            AND o.customer_rated_at BETWEEN now() - interval '2 days' AND now() - interval '30 minutes'
            AND NOT EXISTS (SELECT 1 FROM order_activity_logs l
                             WHERE l.order_id = o.id AND l.activity_type = 'customer_rated'
                               AND l.created_at >= o.customer_rated_at)
          LIMIT 200`,
        [LOW_RATING_MAX],
      );
      for (const r of rows) {
        await this.logRated(
          r.company_id,
          r.id,
          r.customer_rating,
          null,
          r.customer_rating_reason,
        );
      }
    } catch (err) {
      this.logger.warn(`Jim past baho: ${String(err)}`);
    }
  }

  private async isLogged(orderId: string): Promise<boolean> {
    // Faqat SHU bahodan keyingi hodisa: «Shikoyat qilish» bahoni yangilaydi.
    const rows: unknown[] = await this.orderRepo.query(
      `SELECT 1 FROM order_activity_logs l JOIN orders o ON o.id = l.order_id
        WHERE l.order_id = $1 AND l.activity_type = 'customer_rated'
          AND l.created_at >= o.customer_rated_at LIMIT 1`,
      [orderId],
    );
    return rows.length > 0;
  }

  private logRated(
    companyId: string,
    orderId: string,
    rating: number,
    comment: string | null,
    reason: string | null = null,
  ) {
    // Bot so'rovida tenant konteksti yo'q — jurnal uni talab qiladi.
    return TenantContext.run({ companyId, userId: '', role: 'customer' }, () =>
      this.activityLog.log({
        orderId,
        activityType: OrderActivityType.CUSTOMER_RATED,
        performedById: null,
        performedByRole: 'customer',
        metadata: {
          rating,
          ...(comment ? { comment } : {}),
          ...(reason ? { reason } : {}),
        },
      }),
    );
  }
}
