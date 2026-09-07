import { Inject, Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { LessThanOrEqual, Repository } from 'typeorm';
import { OutboxStatus } from '../enums';
import type { OrderActivityEvent } from '../events/order-activity.event';
import { EventOutbox } from '../../entities/event-outbox.entity';
import { OrderActivityLog } from '../../entities/order-activity-log.entity';
import {
  OUTBOX_HANDLERS,
  OutboxConsumer,
  type OutboxHandler,
} from './outbox-consumer';

/**
 * Urinishlar orasidagi kutish. Oxirgi qiymatdan keyin qator `failed` ga
 * o'tadi va qo'lda ko'rib chiqish uchun qoladi — jimgina yo'qolmaydi.
 *
 * Oraliqlar ATAYLAB o'sib boradi: xato vaqtinchalik bo'lsa (ulanish uzilishi)
 * birinchi urinishdayoq tuzaladi; doimiy bo'lsa (kod xatosi) bazani va
 * tashqi kanalni har daqiqada urib turishning ma'nosi yo'q.
 */
const BACKOFF_MINUTES = [1, 5, 15, 60, 360];

/**
 * `processing` da qotib qolgan qator shu muddatdan keyin qayta olinadi.
 * Jarayon ish o'rtasida o'lsa, qator abadiy band bo'lib qolmasin.
 */
const STUCK_MINUTES = 10;

/** Bitta cron aylanishida ko'pi bilan shuncha qator — tik uzoq cho'zilmasin. */
const BATCH_SIZE = 50;

/** Egallash so'rovidan qaytadigan xom qator. */
interface ClaimedRow {
  id: string;
  activity_log_id: string;
  consumer: OutboxConsumer;
  attempts: number;
}

/**
 * Hodisa navbatini ishlaydi (transactional outbox iste'molchisi).
 *
 * Ikki yo'l bir xil qatorni ishlaydi va ikkalasi ham `claim` orqali o'tadi,
 * shuning uchun bir ish ikki marta bajarilmaydi:
 *  - TEZ YO'L — `OutboxEventsListener` commitdan darhol keyin;
 *  - ZAXIRA YO'L — cron, tez yo'l ishlamagan qatorlar uchun (handler xato
 *    berdi, jarayon o'ldi, boshqa nusxa yozgan edi).
 */
@Injectable()
export class OutboxService {
  private readonly logger = new Logger(OutboxService.name);
  private readonly handlerByConsumer: Map<OutboxConsumer, OutboxHandler>;

  constructor(
    @InjectRepository(EventOutbox)
    private readonly outboxRepo: Repository<EventOutbox>,
    @InjectRepository(OrderActivityLog)
    private readonly logRepo: Repository<OrderActivityLog>,
    @Inject(OUTBOX_HANDLERS)
    handlers: OutboxHandler[],
  ) {
    this.handlerByConsumer = new Map(handlers.map((h) => [h.consumer, h]));
  }

  /**
   * Tez yo'l: hodisa kelgan zahoti shu jurnal yozuvining barcha navbat
   * qatorlarini ishlaydi. Qator topilmasa — jim chiqib ketadi.
   */
  async processByActivityId(activityLogId: string): Promise<void> {
    const rows = await this.outboxRepo.find({
      where: { activityLogId },
      select: { id: true },
    });
    for (const row of rows) {
      await this.processRow(row.id);
    }
  }

  /**
   * Zaxira yo'l. Har daqiqada muddati kelgan qatorlarni oladi:
   *  - `pending` — hali bajarilmagan (tez yo'l ishlamadi yoki xato berdi);
   *  - `processing` — kimdir egallab, tugatmagan (jarayon o'lgan).
   */
  @Cron(CronExpression.EVERY_MINUTE)
  async drainDue(): Promise<void> {
    try {
      const now = new Date();
      const due = await this.outboxRepo.find({
        where: [
          { status: OutboxStatus.PENDING, nextAttemptAt: LessThanOrEqual(now) },
          {
            status: OutboxStatus.PROCESSING,
            nextAttemptAt: LessThanOrEqual(now),
          },
        ],
        order: { nextAttemptAt: 'ASC' },
        take: BATCH_SIZE,
        select: { id: true },
      });
      for (const row of due) {
        await this.processRow(row.id);
      }
    } catch (err) {
      this.logger.error(`Navbatni ishlashda xatolik: ${String(err)}`);
    }
  }

  /**
   * Qatorni ATOMAR egallaydi va ishlaydi.
   *
   * Egallash — bitta `UPDATE ... WHERE status IN (...)`: ikki yo'l bir vaqtda
   * kelsa faqat bittasi yutadi (`affected === 1`), qolgani hech narsa
   * qilmaydi. Qulf (`SELECT ... FOR UPDATE`) shart emas va u tez yo'lni
   * cronning uzoq tikini kutishga majburlardi.
   */
  private async processRow(outboxId: string): Promise<void> {
    const attemptAt = new Date();
    const claimed = await this.outboxRepo
      .createQueryBuilder()
      .update(EventOutbox)
      .set({
        status: OutboxStatus.PROCESSING,
        attempts: () => '"attempts" + 1',
        // Ish cho'zilib ketsa yoki jarayon o'lsa — shu vaqtdan keyin zaxira
        // yo'l qatorni qayta oladi.
        nextAttemptAt: new Date(attemptAt.getTime() + STUCK_MINUTES * 60_000),
      })
      .where('id = :id', { id: outboxId })
      .andWhere('status IN (:...open)', {
        open: [OutboxStatus.PENDING, OutboxStatus.PROCESSING],
      })
      .andWhere('next_attempt_at <= :now', { now: attemptAt })
      .returning('*')
      .execute();

    // `returning('*')` xom (raw) qatorlarni beradi — ustun nomlari bazadagi
    // ko'rinishda (`activity_log_id`), entity maydonlari emas.
    const row = ((claimed.raw ?? []) as ClaimedRow[])[0];
    // Poyga: boshqa yo'l allaqachon egallagan yoki bajargan.
    if (!row) return;

    try {
      await this.runHandler(row.consumer, row.activity_log_id);
      await this.outboxRepo.update(
        { id: outboxId },
        {
          status: OutboxStatus.DELIVERED,
          deliveredAt: new Date(),
          lastError: null,
        },
      );
    } catch (err) {
      await this.recordFailure(outboxId, row.consumer, row.attempts, err);
    }
  }

  /** Xatoni yozadi va keyingi urinishni rejalashtiradi (yoki taslim bo'ladi). */
  private async recordFailure(
    outboxId: string,
    consumer: OutboxConsumer,
    attempts: number,
    err: unknown,
  ): Promise<void> {
    const message = err instanceof Error ? err.message : String(err);
    const exhausted = attempts >= BACKOFF_MINUTES.length;

    if (exhausted) {
      // Jimgina yo'qotmaymiz: qator `failed` bo'lib qoladi va uni ko'rish
      // mumkin. Ilgari xato faqat logga yozilib, ish izsiz ketardi.
      this.logger.error(
        `Navbat bajarilmadi [${consumer}] (${attempts} urinish), ko'rib chiqish uchun qoldi: ${message}`,
      );
      await this.outboxRepo.update(
        { id: outboxId },
        { status: OutboxStatus.FAILED, lastError: message },
      );
      return;
    }

    const waitMinutes = BACKOFF_MINUTES[attempts - 1] ?? 1;
    this.logger.warn(
      `Navbat bajarilmadi [${consumer}] (${attempts}-urinish), ${waitMinutes} daqiqadan keyin qayta: ${message}`,
    );
    await this.outboxRepo.update(
      { id: outboxId },
      {
        status: OutboxStatus.PENDING,
        nextAttemptAt: new Date(Date.now() + waitMinutes * 60_000),
        lastError: message,
      },
    );
  }

  /**
   * Jurnal yozuvidan hodisani tiklaydi va tegishli handler'ga beradi.
   *
   * Mazmun navbatda saqlanmaydi — u `order_activity_logs` da turibdi va shu
   * yagona manba. Nusxa ko'chirilsa ikkisi vaqt o'tib ajralib qolardi.
   */
  private async runHandler(
    consumer: OutboxConsumer,
    activityLogId: string,
  ): Promise<void> {
    const handler = this.handlerByConsumer.get(consumer);
    if (!handler) {
      // Handler ulanmagan (modul o'chirilgan) — qayta urinishning ma'nosi yo'q.
      this.logger.warn(`Navbat uchun handler topilmadi: ${consumer}`);
      return;
    }

    const log = await this.logRepo.findOne({ where: { id: activityLogId } });
    // Jurnal yozuvi o'chirilgan (saqlash muddati) — bajaradigan ish yo'q.
    if (!log) return;

    const event: OrderActivityEvent = {
      activityLogId: log.id,
      companyId: log.companyId,
      orderId: log.orderId,
      activityType: log.activityType,
      orderItemId: log.orderItemId,
      shortId: log.shortId,
      fromStatus: log.fromStatus,
      toStatus: log.toStatus,
      performedById: log.performedById,
      performedByRole: log.performedByRole,
      metadata: log.metadata,
    };
    await handler.handle(event);
  }

  /**
   * Bajarilgan qatorlarni tozalaydi.
   *
   * Ular faqat takrorlanmaslik uchun kerak edi va bu vazifani handler'larning
   * o'z idempotentligi (bildirishnomada — `source_activity_id` unikal
   * indeksi) o'z zimmasiga oladi. `failed` qatorlar TEGILMAYDI — ular ko'rib
   * chiqilishi kerak bo'lgan dalil.
   */
  @Cron(CronExpression.EVERY_DAY_AT_4AM)
  async pruneDelivered(): Promise<void> {
    const cutoff = new Date(Date.now() - 7 * 24 * 3600_000);
    try {
      const res = await this.outboxRepo
        .createQueryBuilder()
        .delete()
        .from(EventOutbox)
        .where('status = :status', { status: OutboxStatus.DELIVERED })
        .andWhere('delivered_at < :cutoff', { cutoff })
        .execute();
      if (res.affected) {
        this.logger.log(`Navbat tozalandi: ${res.affected} ta qator`);
      }
    } catch (err) {
      this.logger.error(`Navbatni tozalashda xatolik: ${String(err)}`);
    }
  }
}
