import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { NotificationCategory } from '../../common/enums';
import { CompanyTimingsService } from '../../common/services/company-timings.service';
import { COMPANY_TIMINGS } from '../../common/settings/timing-rules';
import {
  isWorkingDate,
  workCalendarOf,
} from '../../common/settings/work-calendar';
import {
  businessDateKey,
  businessDayEndUtc,
  businessHour,
} from '../../common/utils/business-time.util';
import { ownOrdersAttentionCounts } from '../../common/utils/own-orders-attention';
import { NotificationReminder } from '../../entities/notification-reminder.entity';
import type { RoutedNotification } from '../notifications/notification.types';
import { NotificationsService } from '../notifications/notifications.service';
import { OPEN_LEADS_SQL, type OpenLeadRow } from './lead-overview';

/** Server ertalab o'chib turgan bo'lsa ham kelsin, lekin tushda emas. */
const WINDOW_HOURS = 2;

export type OperatorDay = { waiting: number; calls: number; orders: number };

/** Kimda qancha ish: javob kutayotgan mijoz, bugungi qo'ng'iroq, buyurtma. */
export function operatorDays(
  operatorIds: string[],
  leads: OpenLeadRow[],
  orders: Map<string, number>,
  now: Date,
): Map<string, OperatorDay> {
  const dayEnd = businessDayEndUtc(now).getTime();
  const out = new Map<string, OperatorDay>(
    operatorIds.map((id) => [
      id,
      { waiting: 0, calls: 0, orders: orders.get(id) ?? 0 },
    ]),
  );
  for (const lead of leads) {
    const day = lead.owner_id ? out.get(lead.owner_id) : undefined;
    if (!day) continue;
    if (lead.grp === 'waiting') day.waiting += 1;
    else if (lead.callback_at && new Date(lead.callback_at).getTime() <= dayEnd)
      day.calls += 1;
  }
  for (const [id, d] of out)
    if (d.waiting + d.calls + d.orders === 0) out.delete(id);
  return out;
}

/**
 * Operatorning ertalabki xulosasi — faqat O'Z ishi (egasi, 2026-12-27). Rahbar va
 * menejerda «Ertalabki tahlil» bor edi, ishni qiladigan odamda esa yo'q.
 * Ishi bo'lmasa xabar ketmaydi.
 */
@Injectable()
export class OperatorDayService {
  private readonly logger = new Logger(OperatorDayService.name);

  constructor(
    @InjectRepository(NotificationReminder)
    private readonly reminderRepo: Repository<NotificationReminder>,
    private readonly timings: CompanyTimingsService,
    private readonly notifications: NotificationsService,
  ) {}

  @Cron(CronExpression.EVERY_5_MINUTES)
  async tick(): Promise<void> {
    if (process.env.NODE_ENV === 'test') return;
    await this.run(new Date()).catch((err) =>
      this.logger.warn(`Operator xulosasi: ${String(err)}`),
    );
  }

  /** Bir yurish — test uchun ochiq. Qaytaradi: nechta odamga ketdi. */
  async run(now: Date): Promise<number> {
    const db = this.reminderRepo.manager;
    const hour = businessHour(now);
    const today = businessDateKey(now);
    const companies: { id: string; attendance_rules: unknown }[] =
      await db.query(
        `SELECT c.id, c.attendance_rules FROM companies c
          WHERE c.is_active = true
            AND EXISTS (SELECT 1 FROM users u WHERE u.company_id = c.id
                         AND u.role = 'operator' AND u.is_active = true)`,
      );
    if (!companies.length) return 0;
    const rules = await this.timings.forCompanies(companies.map((c) => c.id));
    let sent = 0;
    for (const c of companies) {
      const start = rules.get(c.id)?.[COMPANY_TIMINGS.DAY_REMINDER_HOUR] ?? 9;
      if (hour < start || hour >= start + WINDOW_HOURS) continue;
      if (!isWorkingDate(workCalendarOf(c.attendance_rules), today)) continue;
      if (!(await this.claim(c.id, `operatorDay:${c.id}:${today}`))) continue;
      try {
        sent += await this.sendFor(c.id, now);
      } catch (err) {
        // Bittasi yiqilsa qolgan korxonalar xulosasiz qolmasin.
        this.logger.warn(`Operator xulosasi (${c.id}): ${String(err)}`);
      }
    }
    return sent;
  }

  private async sendFor(companyId: string, now: Date): Promise<number> {
    const db = this.reminderRepo.manager;
    const users: { id: string }[] = await db.query(
      `SELECT id FROM users WHERE company_id = $1 AND role = 'operator' AND is_active = true`,
      [companyId],
    );
    const leads: OpenLeadRow[] = await db.query(OPEN_LEADS_SQL, [companyId]);
    const orders = await ownOrdersAttentionCounts(db, companyId, now);
    const days = operatorDays(
      users.map((u) => u.id),
      leads,
      orders,
      now,
    );
    const inApp = [...days].map(([recipientId, d]): RoutedNotification => {
      const count = d.waiting + d.calls + d.orders;
      return {
        recipientId,
        category: NotificationCategory.TASK,
        type: 'operator_day_start',
        title: `Bugun sizda ${count} ta ish bor`,
        body: [
          d.waiting ? `Javob kutayotgan mijoz: ${d.waiting} ta` : null,
          d.calls ? `Va'da qilingan qo'ng'iroq: ${d.calls} ta` : null,
          d.orders
            ? `E'tibor kerak bo'lgan buyurtmangiz: ${d.orders} ta`
            : null,
        ]
          .filter(Boolean)
          .join(' · '),
        data: {
          msg: 'operator_day_start',
          url: '/',
          count,
          ...(d.waiting ? { waiting: d.waiting } : {}),
          ...(d.calls ? { calls: d.calls } : {}),
          ...(d.orders ? { attention: d.orders } : {}),
        },
      };
    });
    if (inApp.length)
      await this.notifications.deliver(companyId, inApp, [], null);
    return inApp.length;
  }

  private async claim(companyId: string, reminderKey: string) {
    try {
      await this.reminderRepo.insert({ companyId, reminderKey });
      return true;
    } catch {
      return false;
    }
  }
}
