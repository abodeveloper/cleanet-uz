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
  quotaAlert,
  SMS_BALANCE_LOW,
} from '../sms-balance/sms-balance-rules';
import { CustomerSmsService } from '../sms/customer-sms.service';
import { EskizSmsService } from '../sms/eskiz-sms.service';

const fmt = (n: number) =>
  `${Math.round(n).toLocaleString('ru-RU').replace(/,/g, ' ')} so‘m`;

/**
 * SMS balansi ogohlantirishlari (2026-11-30; 2026-12-05 dan tekin qismi tugagan
 * korxonalarga ham — xizmat SMS'i endi balansdan davom etadi):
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
    private readonly customerSms: CustomerSmsService,
  ) {}

  @Cron('7,37 * * * *')
  async tick() {
    try {
      await this.checkCompanies();
    } catch (err) {
      this.logger.warn(`SMS balansi ogohlantirishi: ${String(err)}`);
    }
    try {
      await this.checkQuota();
    } catch (err) {
      this.logger.warn(`Tekin SMS ogohlantirishi: ${String(err)}`);
    }
    try {
      await this.checkEskiz();
    } catch (err) {
      this.logger.warn(`Eskiz balansi tekshiruvi: ${String(err)}`);
    }
  }

  /**
   * Xizmat SMS'i balansdan to'lanayotgan korxonalar: tannarx rejimi yoki shu oy
   * balansdan SMS ketgan / balans yetmay ketmagan (tekin qism tugagan).
   * Tekin qismi hali bor korxonaga «balans kam» bormaydi — u balansni
   * xabarnoma uchun ataylab kichik saqlashi mumkin.
   */
  async checkCompanies(now = new Date()): Promise<number> {
    const rows = (await this.db.query(
      `SELECT c.id,
              COALESCE((SELECT SUM(e.amount) FROM sms_balance_entries e WHERE e.company_id = c.id), 0) AS balance,
              (SELECT COUNT(*)::int FROM sms_messages s
                WHERE s.company_id = c.id AND s.status = 'no_balance'
                  AND s.created_at >= date_trunc('day', now() AT TIME ZONE 'Asia/Tashkent') AT TIME ZONE 'Asia/Tashkent') AS no_balance
         FROM companies c
        WHERE c.sms_allowed AND c.customer_sms_enabled AND c.is_active
          AND (c.sms_billing = 'at_cost' OR EXISTS (
                SELECT 1 FROM sms_messages m
                 WHERE m.company_id = c.id
                   AND (m.billed = 'balance' OR m.status = 'no_balance')
                   AND m.created_at >= date_trunc('month', now() AT TIME ZONE 'Asia/Tashkent') AT TIME ZONE 'Asia/Tashkent'))`,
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
              `Bugun ${r.no_balance} ta SMS balans yetmagani uchun ketmadi. Telegram xabarlari va Kabinetga kirish kodlari ketyapti. Balansni to‘ldiring.`,
            ]
          : [
              `SMS balansida ${fmt(balance)} qoldi`,
              `Tarifdagi tekin SMS’lar shu oy tugagan, SMS’lar balansdan ketyapti. Tugasa ular to‘xtaydi — balansni to‘ldiring.`,
            ];
      const admins = await this.recipients.byRole(r.id, UserRole.COMPANY_ADMIN);
      if (!admins.length) continue;
      const inApp: RoutedNotification[] = admins.map((recipientId) => ({
        recipientId,
        category: NotificationCategory.SYSTEM,
        type: alert === 'empty' ? 'sms_balance_empty' : 'sms_balance_low',
        title,
        body,
        // Balans va to'ldirish — «Sozlamalar → Obuna» (to'lovlar bir joyda).
        data: { url: '/settings?tab=subscription&topup=1' },
      }));
      await this.notifications.deliver(r.id, inApp, []);
      sent++;
    }
    return sent;
  }

  /**
   * Tarifdagi tekin SMS (egasi 2026-12-05): 80 % ishlatilganda va tugaganda
   * rahbarga oyiga bittadan — tugagach SMS balansdan ketadi, rahbar buni
   * oldindan bilsin va balansni to'ldirib qo'ysin. Chegara qoidasi BITTA
   * joydan (`CustomerSmsService.policy`). Rejected: har SMS'da yoki har kuni
   * — 80 % dan keyin har kuni bir xil xabar shovqin bo'lardi.
   */
  async checkQuota(now = new Date()): Promise<number> {
    const rows = (await this.db.query(
      `SELECT c.id,
              COALESCE(SUM(s.segments), 0)::int AS used,
              COALESCE((SELECT SUM(e.amount) FROM sms_balance_entries e WHERE e.company_id = c.id), 0) AS balance
         FROM companies c
         JOIN sms_messages s ON s.company_id = c.id
          AND s.status IN ('pending', 'sent')
          AND s.created_at >= date_trunc('month', now() AT TIME ZONE 'Asia/Tashkent') AT TIME ZONE 'Asia/Tashkent'
        WHERE c.sms_billing = 'included' AND c.sms_allowed AND c.customer_sms_enabled AND c.is_active
        GROUP BY c.id`,
    )) as { id: string; used: number; balance: string }[];
    // Toshkent oyi (UTC+5, yozgi vaqt yo'q) — kalit oyiga bitta xabar uchun.
    const month = new Date(now.getTime() + 5 * 3_600_000)
      .toISOString()
      .slice(0, 7);
    let sent = 0;
    for (const r of rows) {
      const policy = await this.customerSms.policy(r.id);
      if (policy.off || policy.billing !== 'included') continue;
      const alert = quotaAlert(r.used, policy.limit);
      if (!alert) continue;
      if (!(await this.claim(r.id, `smsQuota:${alert}:${r.id}:${month}`)))
        continue;
      const balance = money(r.balance);
      const pct = Math.min(100, Math.round((r.used / policy.limit) * 100));
      const [title, body] =
        alert === 'used'
          ? [
              'Tarifdagi tekin SMS’lar tugadi',
              balance > 0
                ? `Shu oy ${policy.limit} qism ishlatildi. Endi SMS’lar SMS balansidan ketyapti — balansda ${fmt(balance)}. Tekin SMS keyingi oyning 1-kuni yangilanadi.`
                : `Shu oy ${policy.limit} qism ishlatildi, SMS balansi esa bo‘sh — SMS’lar ketmayapti (Telegram xabarlari va Kabinetga kirish kodlari ketyapti). Balansni to‘ldiring.`,
            ]
          : [
              `Tarifdagi tekin SMS’ning ${pct}% ishlatildi`,
              `Shu oy ${r.used} / ${policy.limit} qism. Tekin SMS tugagach SMS’lar SMS balansidan ketadi — balansda ${fmt(balance)}.${balance < SMS_BALANCE_LOW ? ' Balans bo‘sh bo‘lsa SMS’lar to‘xtaydi — oldindan to‘ldirib qo‘ying.' : ''}`,
            ];
      const admins = await this.recipients.byRole(r.id, UserRole.COMPANY_ADMIN);
      if (!admins.length) continue;
      const inApp: RoutedNotification[] = admins.map((recipientId) => ({
        recipientId,
        category: NotificationCategory.SYSTEM,
        type: alert === 'used' ? 'sms_quota_used' : 'sms_quota_near',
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
      // Har korxona balansi: xizmat SMS'i ham (tekin qismdan keyin), aksiya
      // ham shundan — hammasi Eskiz hisobida turishi kerak.
      this.db.query(
        `SELECT COUNT(*) FILTER (WHERE b.balance > 0)::int AS n,
                COALESCE(SUM(GREATEST(b.balance, 0)), 0) AS total
           FROM companies c
           CROSS JOIN LATERAL (SELECT COALESCE(SUM(e.amount), 0) AS balance
                                 FROM sms_balance_entries e WHERE e.company_id = c.id) b`,
      ) as Promise<{ n: number; total: string }[]>,
    ]);
    const prepaidTotal = money(row?.total);
    return {
      eskiz,
      reserve: cfg.serviceReserve,
      prepaidCompanies: row?.n ?? 0,
      prepaidTotal,
      shortfall:
        eskiz == null
          ? null
          : eskizShortfall({
              eskiz,
              reserve: cfg.serviceReserve,
              prepaidTotal,
            }),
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
        body: `Korxonalar SMS balansi jami ${fmt(h.prepaidTotal)}, kirish kodlari zaxirasi ${fmt(h.reserve)}. Eskiz hisobini kamida ${fmt(h.shortfall ?? 0)} ga to‘ldiring.`,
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
