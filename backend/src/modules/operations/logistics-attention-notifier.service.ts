import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, Repository } from 'typeorm';
import { TenantContext } from '../../common/context/tenant.context';
import { NotificationReminder } from '../../entities/notification-reminder.entity';
import { NotificationsService } from '../notifications/notifications.service';
import { NotificationRecipientsService } from '../notifications/notification-recipients.service';
import { OperationsService } from './operations.service';
import {
  LOGISTICS_NOTIFY_MAX,
  buildDriverOwnNotification,
  buildDriverShortageNotification,
  buildLogisticsAttentionNotification,
  driverShortageClaimKey,
  logisticsAttentionClaimKey,
} from './logistics-attention-notify';
import type { AttentionItem, DriverDemand } from './logistics-rules';

interface UnsentAttention {
  item: AttentionItem;
  key: string;
  routed: NonNullable<ReturnType<typeof buildLogisticsAttentionNotification>>;
}

/**
 * Logistika taxtasidagi «Diqqat» — operator/menejer/rahbarga push.
 * Qoidalar `logisticsAttention` bilan BIR XIL (taxta va xabar zid
 * gapirmasin). Takror — `notification_reminders` kaliti.
 */
@Injectable()
export class LogisticsAttentionNotifier {
  private readonly logger = new Logger(LogisticsAttentionNotifier.name);

  constructor(
    @InjectDataSource() private readonly db: DataSource,
    @InjectRepository(NotificationReminder)
    private readonly reminderRepo: Repository<NotificationReminder>,
    private readonly operations: OperationsService,
    private readonly notifications: NotificationsService,
    private readonly recipients: NotificationRecipientsService,
  ) {}

  @Cron(CronExpression.EVERY_5_MINUTES)
  async tick(): Promise<void> {
    const companies: Array<{ id: string }> = await this.db.query(
      `SELECT c.id FROM companies c
        WHERE c.is_active = true
          AND NOT EXISTS (
            SELECT 1 FROM users u
             WHERE u.company_id = c.id AND u.role = 'super_admin'
          )`,
    );
    for (const { id } of companies) {
      try {
        await this.scanCompany(id);
      } catch (err) {
        this.logger.error(
          `Logistika diqqat xabari yuborilmadi (${id})`,
          err as Error,
        );
      }
    }
  }

  /** Test / qo‘lda chaqirish uchun. */
  async scanCompany(companyId: string): Promise<number> {
    const board = await TenantContext.run(
      { companyId, userId: 'system', role: 'company_admin' },
      () => this.operations.getLogistics(),
    );
    const items = await this.unsent(companyId, board.attention as AttentionItem[]);
    const demand = board.demand as DriverDemand;
    const shortageKey = driverShortageClaimKey(demand);
    if (items.length === 0 && !shortageKey) return 0;

    const watchers = await this.recipients.operatorsAndAdmins(companyId);
    if (watchers.length === 0) return 0;

    let sent = 0;
    // Haydovchi yetmayapti — qaror (chaqirish) kerak, kuzatuvchi nusxasi emas.
    const shortage = buildDriverShortageNotification(demand);
    if (shortageKey && shortage && (await this.claim(companyId, shortageKey))) {
      try {
        await this.notifications.deliver(
          companyId,
          watchers.map((recipientId) => ({ recipientId, ...shortage })),
          [],
          null,
        );
        sent += 1;
      } catch (err) {
        this.logger.error('Haydovchi yetishmasligi xabari yetkazilmadi', err as Error);
      }
    }
    for (const { item, key, routed } of items) {
      if (!(await this.claim(companyId, key))) continue;
      const own = buildDriverOwnNotification(item);
      try {
        await this.notifications.deliver(
          companyId,
          [
            ...watchers.map((recipientId) => ({ recipientId, ...routed })),
            ...(own && item.driverId ? [{ recipientId: item.driverId, ...own }] : []),
          ],
          [],
          null,
        );
        sent += 1;
      } catch (err) {
        this.logger.error(
          `Logistika xabari yetkazilmadi (${routed.type})`,
          err as Error,
        );
      }
    }
    return sent;
  }

  /**
   * Hali aytilmagan muammolar, ko'pi bilan `LOGISTICS_NOTIFY_MAX` ta. Avval
   * yuborilganlar CHIQARIB tashlanadi, keyin kesiladi. Ilgari teskari edi:
   * har skanda o'sha birinchi 12 tasi olinar va ular hal bo'lmaguncha
   * qolganlari haqida hech qachon xabar ketmasdi (2026-12-27).
   */
  private async unsent(
    companyId: string,
    attention: AttentionItem[],
  ): Promise<UnsentAttention[]> {
    const keyed = attention.flatMap((item) => {
      const key = logisticsAttentionClaimKey(item);
      const routed = buildLogisticsAttentionNotification(item);
      return key && routed ? [{ item, key, routed }] : [];
    });
    if (keyed.length === 0) return [];
    const sent = await this.reminderRepo.find({
      where: { companyId, reminderKey: In(keyed.map((k) => k.key)) },
      select: ['reminderKey'],
    });
    const done = new Set(sent.map((r) => r.reminderKey));
    return keyed.filter((k) => !done.has(k.key)).slice(0, LOGISTICS_NOTIFY_MAX);
  }

  private async claim(
    companyId: string,
    reminderKey: string,
  ): Promise<boolean> {
    try {
      await this.reminderRepo.insert({ companyId, reminderKey });
      return true;
    } catch {
      return false;
    }
  }
}
