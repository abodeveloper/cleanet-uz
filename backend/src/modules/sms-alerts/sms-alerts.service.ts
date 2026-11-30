import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { NotificationCategory, UserRole } from '../../common/enums';
import { businessDateLabel } from '../../common/utils/business-time.util';
import { NotificationReminder } from '../../entities/notification-reminder.entity';
import { User } from '../../entities/user.entity';
import { NotificationRecipientsService } from '../notifications/notification-recipients.service';
import type { RoutedNotification } from '../notifications/notification.types';
import { NotificationsService } from '../notifications/notifications.service';
import { PlatformSettingsService } from '../platform-settings/platform-settings.service';
import {
  companyBalanceAlert,
  eskizShortfall,
  money,
  parseSmsPrice,
  SMS_BALANCE_LOW,
} from '../sms-balance/sms-balance-rules';
import { EskizSmsService } from '../sms/eskiz-sms.service';

const fmt = (n: number) =>
  `${Math.round(n).toLocaleString('ru-RU').replace(/,/g, ' ')} so‘m`;

/**
 * Tannarx rejimi (`sms_billing = at_cost`) ogohlantirishlari (2026-11-30):
 * - korxona rahbariga: balans kam (`sms_balance_low`) yoki tugab SMS ketmayapti
 *   (`sms_balance_empty`) — kuniga bittadan;
 * - super adminga: Eskiz hisobi korxonalar oldindan to'lagan pul + kirish kodlari
 *   zaxirasidan kam (`eskiz_balance_low`) — kuniga bitta.
 * Rejected: har `no_balance` SMS'da xabar — balans tugagan kuni yuzlab xabar.
 */
@Injectable()
export class SmsAlertsService {
  private readonly logger = new Logger(SmsAlertsService.name);

  constructor(
    private readonly db: DataSource,
    @InjectRepository(NotificationReminder)
    private readonly reminders: Repository<NotificationReminder>,
    @InjectRepository(User)
    private readonly users: Repository<User>,
    private readonly notifications: NotificationsService,
    private readonly recipients: NotificationRecipientsService,
    private readonly platform: PlatformSettingsService,
    private readonly eskiz: EskizSmsService,
  ) {}

  @Cron('7,37 * * * *')
  async tick() {
    try {
      await this.checkCompanies();
    } catch (err) {
      this.logger.warn(`SMS balansi ogohlantirishi: ${String(err)}`);
    }
    try {
      await this.checkEskiz();
    } catch (err) {
      this.logger.warn(`Eskiz balansi tekshiruvi: ${String(err)}`);
    }
  }

  /** Tannarx rejimidagi korxonalar: balans va bugun ketmaganlar. */
  async checkCompanies(now = new Date()): Promise<number> {
    const rows = (await this.db.query(
      `SELECT c.id,
              COALESCE((SELECT SUM(e.amount) FROM sms_balance_entries e WHERE e.company_id = c.id), 0) AS balance,
              (SELECT COUNT(*)::int FROM sms_messages s
                WHERE s.company_id = c.id AND s.status = 'no_balance'
                  AND s.created_at >= date_trunc('day', now() AT TIME ZONE 'Asia/Tashkent') AT TIME ZONE 'Asia/Tashkent') AS no_balance
         FROM companies c
        WHERE c.sms_billing = 'at_cost' AND c.sms_allowed AND c.customer_sms_enabled AND c.is_active`,
    )) as { id: string; balance: string; no_balance: number }[];
    const day = businessDateLabel(now);
    let sent = 0;
    for (const r of rows) {
      const balance = money(r.balance);
      const alert = companyBalanceAlert({
        balance,
        noBalanceToday: r.no_balance,
      });
      if (!alert) continue;
      if (!(await this.claim(r.id, `smsBalance:${alert}:${r.id}:${day}`)))
        continue;
      const [title, body] =
        alert === 'empty'
          ? [
              'SMS balansi tugadi — SMS’lar ketmayapti',
              `Bugun ${r.no_balance} ta SMS balans yetmagani uchun ketmadi, Kabinetga kirish kodlari ham. Telegram xabarlari ketyapti. Balansni to‘ldiring.`,
            ]
          : [
              `SMS balansida ${fmt(balance)} qoldi`,
              `Tugasa SMS’lar, Kabinetga kirish kodlari ham, ketmaydi. Balansni to‘ldiring.`,
            ];
      const admins = await this.recipients.byRole(r.id, UserRole.COMPANY_ADMIN);
      if (!admins.length) continue;
      const inApp: RoutedNotification[] = admins.map((recipientId) => ({
        recipientId,
        category: NotificationCategory.SYSTEM,
        type: alert === 'empty' ? 'sms_balance_empty' : 'sms_balance_low',
        title,
        body,
        data: { url: '/settings?tab=sms' },
      }));
      await this.notifications.deliver(r.id, inApp, []);
      sent++;
    }
    return sent;
  }

  /** Eskiz hisobi va korxonalar oldindan to'lagan pul — super admin uchun. */
  async eskizHealth() {
    const [eskiz, cfg, [row]] = await Promise.all([
      this.eskiz.getLimit(),
      this.platform.getSmsBalanceConfig(),
      this.db.query(
        `SELECT COUNT(*)::int AS n, COALESCE(SUM(b.balance), 0) AS total
           FROM companies c
           CROSS JOIN LATERAL (SELECT COALESCE(SUM(e.amount), 0) AS balance
                                 FROM sms_balance_entries e WHERE e.company_id = c.id) b
          WHERE c.sms_billing = 'at_cost'`,
      ) as Promise<{ n: number; total: string }[]>,
    ]);
    const atCostTotal = money(row?.total);
    return {
      eskiz,
      reserve: cfg.serviceReserve,
      atCostCompanies: row?.n ?? 0,
      atCostTotal,
      shortfall:
        eskiz == null
          ? null
          : eskizShortfall({ eskiz, reserve: cfg.serviceReserve, atCostTotal }),
      companyLow: SMS_BALANCE_LOW,
    };
  }

  async checkEskiz(now = new Date()): Promise<boolean> {
    const h = await this.eskizHealth();
    if (!h.shortfall) return false;
    const admins = await this.users.find({
      where: { role: UserRole.SUPER_ADMIN, isActive: true },
      select: ['id', 'companyId'],
    });
    const platformCompanyId = admins[0]?.companyId;
    if (!platformCompanyId) return false;
    if (
      !(await this.claim(
        platformCompanyId,
        `eskizLow:${businessDateLabel(now)}`,
      ))
    )
      return false;
    const inApp: RoutedNotification[] = admins
      .filter((a) => a.companyId === platformCompanyId)
      .map((a) => ({
        recipientId: a.id,
        category: NotificationCategory.SYSTEM,
        type: 'eskiz_balance_low',
        title: `Eskiz balansi kam: ${fmt(h.eskiz ?? 0)}`,
        body: `Tannarxdagi korxonalar balansi jami ${fmt(h.atCostTotal)}, kirish kodlari zaxirasi ${fmt(h.reserve)}. Eskiz hisobini kamida ${fmt(h.shortfall ?? 0)} ga to‘ldiring.`,
        data: { url: '/settings?tab=platform-sms' },
      }));
    await this.notifications.deliver(platformCompanyId, inApp, []);
    return true;
  }

  /**
   * Narx shaklini OLDINDAN tekshirish: oxirgi ketgan SMS uchun `status_by_id`
   * va uni `parseSmsPrice` taniydimi. Javobdan faqat narx maydonlari qaytadi —
   * telefon va matn (shaxsiy ma'lumot) chiqmaydi.
   */
  async priceCheck() {
    const [last] = (await this.db.query(
      `SELECT provider_id, created_at FROM sms_messages
        WHERE status = 'sent' AND provider_id IS NOT NULL
          AND created_at > now() - interval '25 days'
        ORDER BY created_at DESC LIMIT 1`,
    )) as { provider_id: string; created_at: Date }[];
    if (!last) return { found: false as const };
    const raw = await this.eskiz.statusById(last.provider_id);
    const data =
      (raw as { data?: Record<string, unknown> } | null)?.data ?? null;
    const pick = (k: string) => (data && k in data ? data[k] : undefined);
    return {
      found: true as const,
      sentAt: last.created_at,
      answered: raw != null,
      status: pick('status') ?? null,
      price: pick('price') ?? null,
      totalPrice: pick('total_price') ?? null,
      parts: pick('parts_count') ?? null,
      recognized: parseSmsPrice(raw),
    };
  }

  private async claim(companyId: string, key: string): Promise<boolean> {
    try {
      await this.reminders.insert({ companyId, reminderKey: key });
      return true;
    } catch {
      return false;
    }
  }
}
