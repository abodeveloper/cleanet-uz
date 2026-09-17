import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Not, Repository } from 'typeorm';
import {
  NotificationCategory,
  SubscriptionState,
  SubscriptionStatus,
  UserRole,
} from '../../common/enums';
import { CompanyAccessService } from '../../common/services/company-access.service';
import { PlatformTenantService } from '../../common/services/platform-tenant.service';
import {
  businessDateLabel,
  businessHour,
} from '../../common/utils/business-time.util';
import { Company } from '../../entities/company.entity';
import { NotificationReminder } from '../../entities/notification-reminder.entity';
import { User } from '../../entities/user.entity';
import { NotificationRecipientsService } from '../notifications/notification-recipients.service';
import { NotificationsService } from '../notifications/notifications.service';
import { CompaniesService } from '../companies/companies.service';
import type { AuthUser } from '../../common/interfaces/auth.interface';
import { RoutedNotification } from '../notifications/notification.types';
import { SubscriptionsService } from './subscriptions.service';

/** Qaysi nuqtalarda ogohlantiriladi (kun). Ro'yxat kamayish tartibida. */
const NOTICE_THRESHOLDS = [7, 3, 1, 0];

/** Ish kuni ichida — tunda xabar yuborilmasin. */
const WORK_HOURS = { from: 9, to: 20 };

/**
 * Obuna muddati bo'yicha ogohlantirishlar.
 *
 * Takrorlanmaslik `notification_reminders` jadvalidagi unikal kalit orqali
 * hal qilinadi (mavjud mexanizm) — kalitga tugash sanasi kiritilgani uchun
 * obuna uzaytirilsa hisob avtomatik noldan boshlanadi.
 */
@Injectable()
export class SubscriptionSchedulerService {
  private readonly logger = new Logger(SubscriptionSchedulerService.name);

  constructor(
    @InjectRepository(Company)
    private readonly companyRepo: Repository<Company>,
    @InjectRepository(NotificationReminder)
    private readonly reminderRepo: Repository<NotificationReminder>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    private readonly notifications: NotificationsService,
    private readonly recipients: NotificationRecipientsService,
    private readonly companyAccess: CompanyAccessService,
    private readonly platformTenant: PlatformTenantService,
    private readonly companies: CompaniesService,
    private readonly subscriptions: SubscriptionsService,
  ) {}

  /** To‘lanmagan Click urinishlari — ish soatidan mustaqil tozalanadi. */
  @Cron(CronExpression.EVERY_HOUR)
  async expireClickDrafts(): Promise<void> {
    try {
      const { cancelled, unresolved } =
        await this.subscriptions.expireStaleClickCheckouts();
      if (cancelled > 0) {
        this.logger.log(`Click PENDING bekor qilindi: ${cancelled}`);
      }
      // Prepare bo'lgan-u Complete kelmagan: pul olingan bo'lishi mumkin.
      // Bekor QILINMAYDI — super admin Click kabineti bilan solishtiradi.
      if (unresolved > 0) {
        this.logger.warn(
          `Click tranzaksiyasi yakunlanmagan: ${unresolved} ta — ` +
            'GET /platform/click/unresolved orqali tekshiring',
        );
      }
    } catch (err) {
      this.logger.error(`Click PENDING tozalash xatoligi: ${String(err)}`);
    }
  }

  // Soatiga bir marta uriladi, lekin ish soatida va har bosqichda bir marta
  // ishlaydi — server qayta ishga tushsa ham xabar yo'qolmaydi/takrorlanmaydi.
  @Cron(CronExpression.EVERY_HOUR)
  async scan(): Promise<void> {
    const now = new Date();
    const hour = businessHour(now);
    if (hour < WORK_HOURS.from || hour > WORK_HOURS.to) return;

    try {
      await this.notifyCompanies();
    } catch (err) {
      this.logger.error(`Obuna ogohlantirishlari xatoligi: ${String(err)}`);
    }

    try {
      await this.autoArchiveExpired(now);
    } catch (err) {
      this.logger.error(`Avtomatik arxivlash xatoligi: ${String(err)}`);
    }

    try {
      await this.notifyPlatform(now);
    } catch (err) {
      this.logger.error(`Platforma xulosasi xatoligi: ${String(err)}`);
    }
  }

  /**
   * Uzoq vaqt to'lanmagan korxonani avtomatik arxivlaydi.
   *
   * Aks holda muddati tugagan korxona abadiy «faqat ko'rish» holatida qolib,
   * platformada to'planib boraveradi. Arxivlash — QAYTARILADIGAN amal:
   * ma'lumot saqlanadi, super admin bir bosishda tiklaydi. Avtomatik
   * O'CHIRISH esa hech qachon qilinmaydi — u odam qaroriga qoldiriladi.
   */
  private async autoArchiveExpired(now: Date): Promise<void> {
    // Kuniga bir marta yetarli — bu tezkor emas, tozalash ishi.
    if (businessHour(now) !== WORK_HOURS.from) return;

    const { autoArchiveDays } = await this.companyAccess.getRetention();
    if (autoArchiveDays <= 0) return;

    const threshold = new Date(
      now.getTime() - autoArchiveDays * 24 * 60 * 60 * 1000,
    );

    const qb = this.companyRepo
      .createQueryBuilder('c')
      .where('c.isActive = true')
      .andWhere('c.isUnlimited = false')
      .andWhere('c.subscriptionExpiresAt < :threshold', { threshold });
    // Platformaning o'z korxonasi hech qachon avtomatik arxivlanmaydi.
    await this.platformTenant.applyCustomerScope(qb, 'c');
    const candidates = await qb.getMany();

    for (const company of candidates) {
      // To'xtatilgan korxonada soat muzlagan — muddat o'tgan deb hisoblanmaydi.
      if (company.subscriptionStatus === SubscriptionStatus.SUSPENDED) continue;

      await this.companies.archive(company.id, this.systemActor(), true);
      this.logger.log(
        `Avtomatik arxivlandi: ${company.name} (${autoArchiveDays}+ kun to'lanmagan)`,
      );
    }
  }

  /** Cron amali — jurnalda «tizim» sifatida ko'rinadi. */
  private systemActor(): AuthUser {
    return {
      sub: 'system',
      userId: null as unknown as string,
      role: UserRole.SUPER_ADMIN,
      companyId: null,
      fullName: 'Tizim',
    };
  }

  /** Korxona rahbariga: muddat yaqinlashdi / tugadi. */
  private async notifyCompanies(): Promise<void> {
    const companies = await this.companyRepo.find({
      where: {
        isActive: true,
        // Cheksiz rejimdagilarda ogohlantiradigan muddat yo'q.
        isUnlimited: false,
        subscriptionExpiresAt: Not(IsNull()),
        subscriptionStatus: Not(SubscriptionStatus.CANCELLED),
      },
    });

    for (const company of companies) {
      const snapshot = await this.companyAccess.getSnapshot(company.id);
      const expiresAt = snapshot.expiresAt;
      if (!expiresAt || snapshot.daysLeft === null) continue;

      const key = expiresAt.toISOString();

      // Muddat va muhlat tugadi — bir marta yakuniy xabar.
      if (snapshot.state === SubscriptionState.EXPIRED) {
        if (await this.claim(company.id, `subExpired:${company.id}:${key}`)) {
          await this.send(
            company,
            'subscription_expired',
            'Obuna muddati tugadi',
            `${businessDateLabel(expiresAt)} kuni tugagan. Tizim faqat ko'rish rejimida — yangi buyurtma va to'lov qabul qilinmaydi.`,
          );
        }
        continue;
      }

      // Tugashiga qolgan kun ogohlantirish nuqtasiga tushdimi.
      const threshold = NOTICE_THRESHOLDS.find(
        (value) => snapshot.daysLeft === value,
      );
      if (threshold === undefined) continue;

      if (
        await this.claim(
          company.id,
          `subExpiry:${company.id}:${key}:${threshold}`,
        )
      ) {
        const remaining =
          threshold === 0
            ? 'bugun tugaydi'
            : `${threshold} kundan keyin tugaydi`;
        await this.send(
          company,
          'subscription_expiring',
          `Obuna muddati ${remaining}`,
          `Tugash sanasi: ${businessDateLabel(expiresAt)}. To'lov qilinmasa tizim faqat ko'rish rejimiga o'tadi.`,
        );
      }
    }
  }

  /** Super adminga kunlik xulosa: kimning muddati tugayapti, kimniki o'tgan. */
  private async notifyPlatform(now: Date): Promise<void> {
    if (businessHour(now) !== WORK_HOURS.from) return;

    const superAdmins = await this.userRepo.find({
      where: { role: UserRole.SUPER_ADMIN, isActive: true },
      select: ['id', 'companyId'],
    });
    if (superAdmins.length === 0) return;

    const warnDays = await this.companyAccess.getWarnDays();
    const warnUntil = new Date(now.getTime() + warnDays * 24 * 60 * 60 * 1000);

    const countCompanies = async (before: Date): Promise<number> => {
      const qb = this.companyRepo
        .createQueryBuilder('c')
        .where('c.isActive = true')
        .andWhere('c.isUnlimited = false')
        .andWhere('c.subscriptionExpiresAt < :before', { before });
      // Xulosa mijozlar haqida — platformaning o'zi hisobga kirmaydi.
      await this.platformTenant.applyCustomerScope(qb, 'c');
      return qb.getCount();
    };

    const [expiringSoon, expired] = await Promise.all([
      countCompanies(warnUntil),
      countCompanies(now),
    ]);

    const expiringOnly = Math.max(0, expiringSoon - expired);
    if (expiringOnly === 0 && expired === 0) return;

    const dateKey = businessDateLabel(now);
    const platformCompanyId = superAdmins[0].companyId;
    if (!platformCompanyId) return;

    if (!(await this.claim(platformCompanyId, `subDigest:${dateKey}`))) return;

    const inApp: RoutedNotification[] = superAdmins
      .filter((admin) => admin.companyId === platformCompanyId)
      .map((admin) => ({
        recipientId: admin.id,
        category: NotificationCategory.SYSTEM,
        type: 'subscription_expiring',
        title: 'Obunalar bo‘yicha kunlik xulosa',
        body: `Muddati tugayotgan korxonalar: ${expiringOnly} · Muddati o‘tganlar: ${expired}`,
        // Havola darhol kerakli ro'yxatni ochadi — super admin qidirmasin.
        data: {
          url:
            expired > 0
              ? '/companies?expiry=expired'
              : '/companies?expiry=expiring',
        },
      }));

    await this.notifications.deliver(platformCompanyId, inApp, []);
  }

  private async send(
    company: Company,
    type: string,
    title: string,
    body: string,
  ): Promise<void> {
    const admins = await this.recipients.byRole(
      company.id,
      UserRole.COMPANY_ADMIN,
    );
    if (admins.length === 0) return;

    const inApp: RoutedNotification[] = admins.map((recipientId) => ({
      recipientId,
      category: NotificationCategory.SYSTEM,
      type,
      title,
      body,
      data: { url: '/settings', tab: 'subscription' },
    }));

    await this.notifications.deliver(company.id, inApp, []);
  }

  private async claim(companyId: string, key: string): Promise<boolean> {
    try {
      await this.reminderRepo.insert({ companyId, reminderKey: key });
      return true;
    } catch {
      // Unikal kalit buzilishi = allaqachon yuborilgan.
      return false;
    }
  }
}
