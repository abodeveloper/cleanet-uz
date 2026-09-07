import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { EventOutbox } from '../../entities/event-outbox.entity';
import { OrderActivityLog } from '../../entities/order-activity-log.entity';
import { FollowUpsModule } from '../../modules/follow-ups/follow-ups.module';
import { NotificationsModule } from '../../modules/notifications/notifications.module';
import { QualityFollowUpHandler } from '../../modules/follow-ups/quality-follow-up.handler';
import { SalesFollowUpConversionHandler } from '../../modules/follow-ups/sales-follow-up-conversion.handler';
import { NotificationOutboxHandler } from '../../modules/notifications/notification-outbox.handler';
import { OUTBOX_HANDLERS } from './outbox-consumer';
import { OutboxEventsListener } from './outbox-events.listener';
import { OutboxService } from './outbox.service';

/**
 * Hodisa navbati va uni ishlaydigan handler'lar.
 *
 * Bog'lanish yo'nalishi ATAYLAB shunday: navbat moduli iste'molchi
 * modullarni biladi, ular navbatni bilmaydi. Teskarisi bo'lsa aylanma
 * bog'lanish chiqardi (bildirishnoma → navbat → bildirishnoma).
 *
 * Yangi iste'molchi qo'shish:
 *  1. `outbox-consumer.ts` da `OutboxConsumer` ga kalit va
 *     `OUTBOX_CONSUMER_TRIGGERS` ga qaysi hodisalarda uyg'onishi;
 *  2. o'z modulida `OutboxHandler` ni amalga oshirib, eksport qilish;
 *  3. shu yerda `OUTBOX_HANDLERS` ro'yxatiga qo'shish;
 *  4. migratsiyada `event_outbox_consumer_enum` ga qiymat qo'shish.
 * Handler IDEMPOTENT bo'lishi SHART — navbat kamida bir marta yetkazadi.
 */
@Module({
  imports: [
    TypeOrmModule.forFeature([EventOutbox, OrderActivityLog]),
    NotificationsModule,
    FollowUpsModule,
  ],
  providers: [
    OutboxService,
    OutboxEventsListener,
    {
      // Kanal ro'yxatiga o'xshash naqsh: handler'lar bitta massiv bo'lib
      // servisga beriladi (`EXTERNAL_CHANNELS` bilan bir xil uslub).
      provide: OUTBOX_HANDLERS,
      useFactory: (
        notifications: NotificationOutboxHandler,
        quality: QualityFollowUpHandler,
        sales: SalesFollowUpConversionHandler,
      ) => [notifications, quality, sales],
      inject: [
        NotificationOutboxHandler,
        QualityFollowUpHandler,
        SalesFollowUpConversionHandler,
      ],
    },
  ],
  exports: [OutboxService],
})
export class OutboxModule {}
