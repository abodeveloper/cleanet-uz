import { Injectable, Logger } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { ORDER_ACTIVITY_EVENT } from '../events/order-activity.event';
import type { OrderActivityEvent } from '../events/order-activity.event';
import { OutboxService } from './outbox.service';

/**
 * Buyurtma faoliyati hodisalarining TEZ YO'LI.
 *
 * Ish o'zi bu yerda bajarilmaydi: hodisa faqat «shu jurnal yozuvining navbat
 * qatorlarini hoziroq ishla» degan turtki. Sababi — ilgari butun ish
 * tinglovchilarda bo'lgan va ularning har biri o'z xatosini yutib yuborardi:
 * bildirishnoma ham, sifat qo'ng'irog'i ham izsiz yo'qolardi, jarayon commit
 * bilan bajarish orasida o'lsa ham xuddi shunday.
 *
 * Endi navbat qatorlari jurnal bilan bir tranzaksiyada yozilgan, shuning
 * uchun bu yerdagi xato — kechikish, yo'qotish emas: cron o'sha qatorlarni
 * oladi.
 */
@Injectable()
export class OutboxEventsListener {
  private readonly logger = new Logger(OutboxEventsListener.name);

  constructor(private readonly outbox: OutboxService) {}

  @OnEvent(ORDER_ACTIVITY_EVENT, { async: true })
  async handleOrderActivity(event: OrderActivityEvent): Promise<void> {
    // Navbatdan oldingi (eski) hodisada ID bo'lmasligi mumkin.
    if (!event.activityLogId) return;
    try {
      await this.outbox.processByActivityId(event.activityLogId);
    } catch (err) {
      // Yo'qotish emas — kechikish: qator navbatda qoladi va cron uni oladi.
      this.logger.warn(
        `Tez yo'l ishlamadi (${event.activityType}), navbatga qoldi: ${String(err)}`,
      );
    }
  }
}
