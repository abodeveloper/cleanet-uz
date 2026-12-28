import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { TenantContext } from '../../common/context/tenant.context';
import { NotificationsService } from '../notifications/notifications.service';
import { NotificationRecipientsService } from '../notifications/notification-recipients.service';
import { OperationsService } from './operations.service';
import { withTold } from './logistics-attention-notify';
import { claimAges, openersOf } from './logistics-claims.query';
import { dueStage } from './logistics-escalation';
import {
  problemsOf,
  stageKeys,
  toldAboutEarlierOne,
  toldAges,
  withStages,
} from './logistics-problems';
import { batchStaffNotifications } from '../notifications/reminder-batch';
import type { RoutedNotification } from '../notifications/notification.types';

/**
 * Logistika muammolarini javobgarga aytadi, hal bo'lmasa yuqoriga chiqaradi
 * (`logistics-escalation.ts`). Muammolar taxtaniki bilan BIR XIL
 * (`logisticsAttention`) — taxta va xabar zid gapirmasin. Qaysi bosqich qachon
 * ketgani `notification_reminders` da: kalit = hodisa + bosqich.
 */
@Injectable()
export class LogisticsAttentionNotifier {
  private readonly logger = new Logger(LogisticsAttentionNotifier.name);

  constructor(
    @InjectDataSource() private readonly db: DataSource,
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

  /** Bitta korxona; necha muammo bo'yicha xabar ketganini qaytaradi. */
  async scanCompany(companyId: string, now: Date = new Date()): Promise<number> {
    const board = await TenantContext.run(
      { companyId, userId: 'system', role: 'company_admin' },
      () => this.operations.getLogistics(),
    );
    const problems = problemsOf(board, now);
    if (problems.length === 0) return 0;

    const chain = await this.recipients.logisticsChain(companyId);
    const tracked = withStages(problems, chain);
    const ages = await claimAges(this.db, companyId, stageKeys(tracked));

    const due = tracked.flatMap((p) => {
      const told = toldAges(p, ages);
      const index = dueStage(p.stages, told, now);
      if (index == null) return [];
      const age = index > 0 ? told[index - 1]! : 0;
      if (index > 0 && toldAboutEarlierOne(p, age)) return [];
      const stage = p.stages[index];
      const text =
        index === 0
          ? stage.party === 'office'
            ? p.office
            : (p.own ?? p.office)
          : withTold(p.office, p.stages[index - 1].party, age);
      return [{ key: `${p.key}:${stage.party}`, text, recipients: stage.recipients }];
    });

    const claimed = await this.claim(
      companyId,
      due.map((d) => d.key),
    );
    const send = due.filter((d) => claimed.has(d.key));
    const openers = await openersOf(
      this.db,
      companyId,
      send.map((d) => d.text.data?.orderId),
    );
    const operators = new Set(chain.operators);
    await this.deliver(
      companyId,
      send.flatMap((d) =>
        d.recipients.map((recipientId) => {
          const orderId = d.text.data?.orderId;
          if (!operators.has(recipientId) || typeof orderId !== 'string') {
            return { recipientId, ...d.text };
          }
          const opener = openers.get(orderId);
          return { recipientId, ...d.text, mine: !opener || opener === recipientId };
        }),
      ),
    );
    return send.length;
  }

  /** Faqat birinchi bo'lib yozganimiz — ikki jarayon bir xabarni ikki marta yubormasin. */
  private async claim(companyId: string, keys: string[]): Promise<Set<string>> {
    if (keys.length === 0) return new Set();
    const rows: { reminder_key: string }[] = await this.db.query(
      `INSERT INTO notification_reminders (company_id, reminder_key)
       SELECT $1, k FROM unnest($2::text[]) AS k
       ON CONFLICT DO NOTHING RETURNING reminder_key`,
      [companyId, keys],
    );
    return new Set(rows.map((r) => r.reminder_key));
  }

  /**
   * Bir turdagi muammolar bir odamga BITTA ro'yxat bo'lib boradi: katta
   * korxonada o'nta kechikish o'nta xabar emas. Shu sabab bir skanda nechta
   * xabar ketishiga chegara ham kerak emas. Bittaning xatosi qolganini to'smaydi.
   */
  private async deliver(companyId: string, items: RoutedNotification[]): Promise<void> {
    const byPerson = new Map<string, RoutedNotification[]>();
    for (const n of batchStaffNotifications(items)) {
      byPerson.set(n.recipientId, [...(byPerson.get(n.recipientId) ?? []), n]);
    }
    for (const list of byPerson.values()) {
      try {
        await this.notifications.deliver(companyId, list, [], null);
      } catch (err) {
        this.logger.error('Logistika xabari yetkazilmadi', err as Error);
      }
    }
  }
}
