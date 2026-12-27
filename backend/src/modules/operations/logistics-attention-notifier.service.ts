import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { TenantContext } from '../../common/context/tenant.context';
import { NotificationsService } from '../notifications/notifications.service';
import { NotificationRecipientsService } from '../notifications/notification-recipients.service';
import { OperationsService } from './operations.service';
import {
  buildDriverOwnNotification,
  buildDriverShortageNotification,
  buildIntakeOwnNotification,
  buildLogisticsAttentionNotification,
  buildReturnRequestNotification,
  driverShortageClaimKey,
  logisticsAttentionClaimKey,
  withTold,
  type Built,
} from './logistics-attention-notify';
import { dueStage, escalationStages, type LogisticsProblemKind } from './logistics-escalation';
import { batchStaffNotifications } from '../notifications/reminder-batch';
import type { RoutedNotification } from '../notifications/notification.types';
import { buildVisitFailedNotification } from '../notifications/visit-failed-notification';
import type { AttentionItem, DriverDemand } from './logistics-rules';

/** Taxtadagi bitta muammo: kimga nima deb aytiladi. */
interface Problem {
  kind: LogisticsProblemKind;
  key: string;
  driverId?: string;
  /** Ofis va rahbar nusxasi. */
  office: Built;
  /** Birinchi javobgarning o'z nusxasi («siz» deb yozilgan). */
  own?: Built | null;
  /** Birinchi xabar hodisaning o'zida ketgan — shundan beri necha daqiqa. */
  toldMinutesAgo?: number;
  /** Uzilish shuncha daqiqa oldin boshlangan (`signal_lost`). */
  lastsMinutes?: number;
}

interface FailedVisitRow {
  order: { id: string; orderNumber: number; customerName: string };
  reason: string;
  failedAt: string;
  driverName: string | null;
  note: string | null;
}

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
    const problems = this.problemsOf(board, now);
    if (problems.length === 0) return 0;

    const chain = await this.recipients.logisticsChain(companyId);
    const planned = problems.map((p) => ({
      ...p,
      stages: escalationStages(p.kind, p.driverId, chain),
    }));
    const ages = await this.claimAges(
      companyId,
      planned.flatMap((p) => p.stages.map((s) => `${p.key}:${s.party}`)),
    );

    const due = planned.flatMap((p) => {
      const told = p.stages.map(
        (s, i) => ages.get(`${p.key}:${s.party}`) ?? (i === 0 ? (p.toldMinutesAgo ?? null) : null),
      );
      const index = dueStage(p.stages, told, now);
      if (index == null) return [];
      const age = index > 0 ? told[index - 1]! : 0;
      // Joy kun ichida uzilib-ulanadi, kaliti esa kunlik: avval aytilgani
      // boshqa uzilish bo'lsa, bu hali hech kim ulgurmagan yangi hodisa.
      if (index > 0 && p.lastsMinutes != null && p.lastsMinutes < age) return [];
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
    const openers = await this.openersOf(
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

  private problemsOf(
    board: { attention: unknown; failedVisits?: unknown; demand?: unknown },
    now: Date,
  ): Problem[] {
    const minutesSince = (iso: string) => (now.getTime() - new Date(iso).getTime()) / 60_000;
    const out: Problem[] = [];

    const demand = board.demand as DriverDemand;
    const shortageKey = driverShortageClaimKey(demand, now);
    const shortage = buildDriverShortageNotification(demand);
    if (shortageKey && shortage) {
      out.push({ kind: 'driver_shortage', key: shortageKey, office: shortage });
    }

    for (const v of (board.failedVisits ?? []) as FailedVisitRow[]) {
      out.push({
        kind: 'visit_failed',
        key: `logistics:visit_failed:${v.order.id}:${Math.floor(new Date(v.failedAt).getTime() / 60_000).toString(36)}`,
        office: buildVisitFailedNotification({
          orderId: v.order.id,
          orderNumber: v.order.orderNumber,
          customerName: v.order.customerName,
          driverName: v.driverName,
          reason: v.reason,
          note: v.note,
        }),
        toldMinutesAgo: minutesSince(v.failedAt),
      });
    }

    for (const item of board.attention as AttentionItem[]) {
      if (item.kind === 'return_request') {
        const office = buildReturnRequestNotification(item);
        if (!office || !item.requestId) continue;
        out.push({
          kind: item.kind,
          key: `logistics:return_request:${item.requestId}`,
          office,
          toldMinutesAgo: item.minutes ?? 0,
        });
        continue;
      }
      const key = logisticsAttentionClaimKey(item, now);
      const office = buildLogisticsAttentionNotification(item);
      if (!key || !office) continue;
      out.push({
        kind: item.kind,
        key,
        driverId: item.driverId,
        office,
        own: buildDriverOwnNotification(item) ?? buildIntakeOwnNotification(item),
        ...(item.kind === 'signal_lost' ? { lastsMinutes: item.minutes ?? 0 } : {}),
      });
    }
    return out;
  }

  /**
   * Bosqich xabari necha daqiqa oldin ketgan. Farq BAZADA hisoblanadi:
   * `created_at` mintaqasiz ustun, JS'da o'qilsa server mintaqasiga qarab
   * soatlab siljib ketardi.
   */
  private async claimAges(companyId: string, keys: string[]): Promise<Map<string, number>> {
    if (keys.length === 0) return new Map();
    const rows: { reminder_key: string; minutes: string }[] = await this.db.query(
      `SELECT reminder_key,
              EXTRACT(EPOCH FROM (now() - created_at::timestamptz)) / 60 AS minutes
         FROM notification_reminders
        WHERE company_id = $1 AND reminder_key = ANY($2)`,
      [companyId, keys],
    );
    return new Map(rows.map((r) => [r.reminder_key, Number(r.minutes)]));
  }

  /** Buyurtmani ochgan faol operator (`operatorTabs` bilan bir qoida). */
  private async openersOf(companyId: string, ids: unknown[]): Promise<Map<string, string>> {
    const orderIds = [...new Set(ids.filter((id) => typeof id === 'string'))];
    if (orderIds.length === 0) return new Map();
    const rows: { id: string; opener: string }[] = await this.db.query(
      `SELECT o.id, u.id AS opener FROM orders o
         JOIN users u ON u.id = o.operator_id AND u.is_active = true AND u.role = 'operator'
        WHERE o.company_id = $1 AND o.id = ANY($2)`,
      [companyId, orderIds],
    );
    return new Map(rows.map((r) => [r.id, r.opener]));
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
