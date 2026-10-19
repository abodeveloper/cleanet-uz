import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Repository } from 'typeorm';
import { TenantContext } from '../../common/context/tenant.context';
import { OrderActivityType, OrderLifecycleStatus } from '../../common/enums';
import { OrderActivityLogService } from '../../common/services/order-activity-log.service';
import { LOW_RATING_MAX } from '../../common/settings/customer-bot';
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

  /** Past bahoning izohi (`null` — mijoz o'tkazib yubordi). */
  async comment(
    customerId: string,
    orderId: string,
    text: string | null,
  ): Promise<boolean> {
    const order = await this.orderRepo.findOne({
      where: { id: orderId, customerId },
      select: ['id', 'companyId', 'customerRating', 'customerRatingComment'],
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
    if (order.customerRating <= LOW_RATING_MAX) {
      await this.logRated(
        order.companyId,
        order.id,
        order.customerRating,
        clean,
      );
    }
    return true;
  }

  private logRated(
    companyId: string,
    orderId: string,
    rating: number,
    comment: string | null,
  ) {
    // Bot so'rovida tenant konteksti yo'q — jurnal uni talab qiladi.
    return TenantContext.run({ companyId, userId: '', role: 'customer' }, () =>
      this.activityLog.log({
        orderId,
        activityType: OrderActivityType.CUSTOMER_RATED,
        performedById: null,
        performedByRole: 'customer',
        metadata: { rating, ...(comment ? { comment } : {}) },
      }),
    );
  }
}
