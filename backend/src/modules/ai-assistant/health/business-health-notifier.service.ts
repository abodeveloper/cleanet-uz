import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, Repository } from 'typeorm';
import { NotificationCategory, UserRole } from '../../../common/enums';
import { CompanyTimingsService } from '../../../common/services/company-timings.service';
import { COMPANY_TIMINGS } from '../../../common/settings/timing-rules';
import {
  businessDateKey,
  businessHour,
} from '../../../common/utils/business-time.util';
import { NotificationReminder } from '../../../entities/notification-reminder.entity';
import { NotificationsService } from '../../notifications/notifications.service';
import type { RoutedNotification } from '../../notifications/notification.types';
import { BusinessFindingsService } from './business-findings.service';
import { needsAttention } from './business-findings-rules';
import {
  HEALTH_AREAS_BY_ROLE,
  sortFindings,
  type HealthArea,
  type HealthFinding,
  type HealthSeverity,
} from './business-health-rules';

/** Xabardagi muammolar ro'yxati — qolgani AI yordamchida. */
export const DAILY_FINDINGS_MAX = 5;

/** Soat o'tib ketgan bo'lsa ham (server qayta ishga tushdi) shu oynada yuboriladi. */
const SEND_WINDOW_HOURS = 3;

/**
 * Ertalabki biznes tahlili — rahbar va menejerga, korxona `day_reminder_hour`
 * soatida, kuniga BIR marta (`notification_reminders` kaliti).
 *
 * Faqat muammo bo'lsa yuboriladi: har kuni «hammasi joyida» xabari tez
 * orada o'qilmay qoladi va haqiqiy signalni ham ko'mib yuboradi.
 * Topilmalar `BusinessHealthService` dan — AI chatdagi tahlil bilan AYNAN
 * bir qoidalar, ya'ni xabar va chat bir-biriga zid gapirmaydi. Model
 * chaqirilmaydi: xabar aniq raqamlardan, bepul va har doim ishlaydi.
 *
 * Kuzatuvchi nusxasi (`watch: true`, «muammo» darajasi): har kim o'zi
 * «Bildirishnomalarim» da o'chira oladi, korxona esa mavzuni.
 */
@Injectable()
export class BusinessHealthNotifier {
  private readonly logger = new Logger(BusinessHealthNotifier.name);

  constructor(
    @InjectDataSource() private readonly db: DataSource,
    @InjectRepository(NotificationReminder)
    private readonly reminderRepo: Repository<NotificationReminder>,
    private readonly timings: CompanyTimingsService,
    private readonly findings: BusinessFindingsService,
    private readonly notifications: NotificationsService,
  ) {}

  @Cron(CronExpression.EVERY_10_MINUTES)
  async tick(): Promise<void> {
    const now = new Date();
    const hour = businessHour(now);
    const today = businessDateKey(now);
    // Platformaning o'z korxonasi (super admin turgan) mijoz emas.
    const companies: Array<{ id: string }> = await this.db.query(
      `SELECT c.id FROM companies c
        WHERE c.is_active = true
          AND NOT EXISTS (SELECT 1 FROM users u WHERE u.company_id = c.id AND u.role = 'super_admin')`,
    );
    if (companies.length === 0) return;
    const timings = await this.timings.forCompanies(companies.map((c) => c.id));

    for (const { id } of companies) {
      const start = timings.get(id)?.[COMPANY_TIMINGS.DAY_REMINDER_HOUR] ?? 9;
      if (hour < start || hour >= start + SEND_WINDOW_HOURS) continue;
      // `reminder_key` butun jadval bo'yicha unikal — korxona kalitda bo'lishi shart.
      if (!(await this.claim(id, `healthDaily:${id}:${today}`))) continue;
      try {
        await this.sendFor(id);
      } catch (err) {
        // Bitta korxonaning xatosi boshqalarnikini to'xtatmasin.
        this.logger.error(`Ertalabki tahlil yuborilmadi (${id})`, err as Error);
      }
    }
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

  /**
   * Rahbar va menejerga — har biriga O'Z rolining sohalari (menejerda pul
   * yo'q). Tahlil bir marta, topilmalar jadvali orqali: «Ko'rdim» deyilgan
   * muammo har kuni qaytmaydi (`needsAttention`), daraja oshsa qaytadi.
   */
  async sendFor(companyId: string): Promise<void> {
    const users: Array<{ id: string; role: UserRole }> = await this.db.query(
      `SELECT id, role FROM users
        WHERE company_id = $1 AND is_active = true AND role IN ('company_admin','manager')`,
      [companyId],
    );
    if (users.length === 0) return;
    const open = await this.findings.sync(companyId);
    for (const role of [UserRole.COMPANY_ADMIN, UserRole.MANAGER]) {
      const recipients = users.filter((u) => u.role === role).map((u) => u.id);
      if (recipients.length === 0) continue;
      const areas = HEALTH_AREAS_BY_ROLE[role] ?? [];
      const pending: HealthFinding[] = open
        .filter((o) => areas.includes(o.area as HealthArea))
        .map((o) => ({
          finding: {
            id: o.checkId,
            area: o.area as HealthArea,
            severity: o.severity as HealthSeverity,
            title: o.title,
            facts: o.facts ?? [],
            action: o.action,
            href: o.href ?? undefined,
          },
          acknowledged: Boolean(o.acknowledgedAt),
        }))
        .filter((x) => needsAttention(x.finding, x.acknowledged))
        .map((x) => x.finding);
      const routed = buildDailyHealthNotification(sortFindings(pending));
      if (!routed) continue;
      await this.notifications.deliver(
        companyId,
        recipients.map((recipientId) => ({ recipientId, ...routed })),
        [],
        null,
      );
    }
  }
}

/**
 * Xabarning o'zi — sof funksiya (test qilinadi). Ma'lumot (`info`) xabarga
 * kirmaydi: ertalabki xabar faqat ish talab qiladigan narsa haqida.
 * Ilovada matn foydalanuvchi tilida chiziladi (`msg` + `findings` kodlari),
 * `title`/`body` — Telegram va push uchun o'zbekcha.
 */
export function buildDailyHealthNotification(
  findings: HealthFinding[],
): Omit<RoutedNotification, 'recipientId'> | null {
  const actionable = findings.filter((f) => f.severity !== 'info');
  if (actionable.length === 0) return null;
  const critical = actionable.filter((f) => f.severity === 'critical').length;
  const warning = actionable.length - critical;
  const shown = actionable.slice(0, DAILY_FINDINGS_MAX);
  const counts = [
    critical > 0 ? `${critical} ta jiddiy` : null,
    warning > 0 ? `${warning} ta e’tibor talab qiladigan` : null,
  ]
    .filter(Boolean)
    .join(', ');
  return {
    category: NotificationCategory.SYSTEM,
    type: 'business_health_daily',
    watch: true,
    title: `Biznes tahlili: ${counts} muammo`,
    body: [
      ...shown.map((f) => `• ${f.title}`),
      'Batafsil — AI yordamchida',
    ].join('\n'),
    data: {
      msg: 'business_health_daily',
      url: '/',
      // Bosilganda AI yordamchi shu tahlil savoli bilan ochiladi.
      ask: 'health',
      count: actionable.length,
      // Son 0 bo'lsa parametr yuborilmaydi — «0 ta jiddiy» chiqmasin.
      ...(critical > 0 ? { critical } : {}),
      ...(warning > 0 ? { warning } : {}),
      findings: shown.map((f) => f.id),
    },
  };
}
