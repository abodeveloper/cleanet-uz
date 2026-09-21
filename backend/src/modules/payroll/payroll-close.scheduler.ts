import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { LessThanOrEqual, MoreThanOrEqual, Repository } from 'typeorm';
import { Company } from '../../entities/company.entity';
import { NotificationReminder } from '../../entities/notification-reminder.entity';
import {
  PayGroup,
  Payroll,
  PayrollScope,
  PayrollStatus,
} from '../../entities/payroll.entity';
import { PayrollSettings } from '../../entities/payroll-settings.entity';
import { User } from '../../entities/user.entity';
import { TenantContext } from '../../common/context/tenant.context';
import { CompanyTimingsService } from '../../common/services/company-timings.service';
import { COMPANY_TIMINGS } from '../../common/settings/timing-rules';
import {
  businessDateKey,
  businessHour,
} from '../../common/utils/business-time.util';
import { NotificationCategory, UserRole } from '../../common/enums';
import { COMPANY_ACTIONS } from '../../common/permissions/action-permissions';
import type { AuthUser } from '../../common/interfaces/auth.interface';
import { NotificationsService } from '../notifications/notifications.service';
import { NotificationRecipientsService } from '../notifications/notification-recipients.service';
import type { RoutedNotification } from '../notifications/notification.types';
import { PayrollService } from './payroll.service';

/**
 * O'tgan oy yopilmagan bo'lsa eslatadi — yoki sozlama yoqilgan bo'lsa
 * tizim O'ZI yopadi.
 *
 * Nega kerak: ilgari yopish vaqti kelganini tizimda HECH KIM aytmasdi.
 * Kassir/rahbar sanani o'zi eslab, o'zi tanlab, o'zi bosishi kerak edi va
 * aynan shu «hammasini qo'lda qilamiz» hissini tug'dirardi.
 *
 * Nega DRAFT payroll saqlanmaydi: yopish snapshoti saqlab qo'yilsa u
 * darhol ESKIRADI — o'sha oyga tegishli, hali to'lanmagan ish keyinroq
 * ham tushishi mumkin (`includePaid = false` da pastki chegara ataylab
 * yo'q). Tasdiqlash paytida baribir yangi hisob kerak bo'lardi, ya'ni
 * draft ikkinchi, ishonib bo'lmaydigan haqiqat manbai bo'lib qolardi.
 * `preview()` o'sha raqamni har doim YANGI hisoblab beradi.
 *
 * Nega alohida fayl va payroll modulida: `NotificationSchedulerService`
 * bildirishnoma modulida turadi va u yerdan `PayrollService` ni chaqirish
 * aylanma bog'lanish bo'lardi (`PayrollModule` allaqachon
 * `NotificationsModule` ni import qiladi).
 */
@Injectable()
export class PayrollCloseScheduler {
  private readonly logger = new Logger(PayrollCloseScheduler.name);

  constructor(
    @InjectRepository(Company)
    private readonly companyRepo: Repository<Company>,
    @InjectRepository(Payroll)
    private readonly payrollRepo: Repository<Payroll>,
    @InjectRepository(PayrollSettings)
    private readonly settingsRepo: Repository<PayrollSettings>,
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @InjectRepository(NotificationReminder)
    private readonly reminderRepo: Repository<NotificationReminder>,
    private readonly payrollService: PayrollService,
    private readonly notifications: NotificationsService,
    private readonly recipients: NotificationRecipientsService,
    private readonly timings: CompanyTimingsService,
  ) {}

  @Cron(CronExpression.EVERY_HOUR)
  async scan(): Promise<void> {
    try {
      await this.run();
    } catch (err) {
      this.logger.error(`Oylik yopish skaneri xatoligi: ${String(err)}`);
    }
  }

  private async run(): Promise<void> {
    const now = new Date();
    const todayKey = businessDateKey(now);
    const nowHour = businessHour(now);
    const period = previousMonthOf(todayKey);

    const companies = await this.companyRepo.find({ select: ['id'] });
    if (!companies.length) return;

    const companyIds = companies.map((c) => c.id);
    const timings = await this.timings.forCompanies(companyIds);
    const settingsRows = await this.settingsRepo.find();
    const settingsByCompany = new Map(
      settingsRows.map((row) => [row.companyId, row]),
    );

    for (const companyId of companyIds) {
      const settings = settingsByCompany.get(companyId);
      // Sozlama qatori yo'q korxona — entity defaultlari (ikkalasi yoqilgan).
      const remind = settings?.closeReminderEnabled ?? true;
      const autoClose = settings?.autoCloseEnabled ?? true;
      if (!remind && !autoClose) continue;

      const reminderHour =
        timings.get(companyId)?.[COMPANY_TIMINGS.DAY_REMINDER_HOUR] ?? 9;
      if (nowHour < reminderHour) continue;

      if (await this.isMonthClosed(companyId, period)) continue;

      // Kalit sozlamaga bog'liq EMAS — sozlama o'zgarganda eslatma
      // qaytadan yuborilmasin.
      const claimed = await this.claim(
        companyId,
        `payrollClose:${period.monthKey}:${todayKey}`,
      );
      if (!claimed) continue;

      const actor = await this.systemActor(companyId);
      if (!actor) continue;

      // Yopadigan narsa yo'q oy — jim. Aks holda ish haqi yuritilmaydigan
      // korxonaga har kuni «oy yopilmagan» degan ma'nosiz xabar borardi.
      if (!(await this.hasSomethingToClose(companyId, period, actor))) {
        continue;
      }

      if (autoClose) {
        const closed = await this.closeAutomatically(companyId, period, actor);
        if (closed) {
          await this.notifyClosed(companyId, period);
          continue;
        }
        // Avtomatik yopish o'tmadi (masalan kun kassa yopishida qulflangan)
        // — jim qolish oy yopilmay qolib ketishiga olib kelardi, shuning
        // uchun odamga eslatamiz. Keyingi kuni yana urinib ko'riladi.
      }
      if (remind) await this.notifyCloseDue(companyId, period);
    }
  }

  /**
   * O'tgan oy yopilganmi.
   *
   * Qoida ATAYLAB keng: davrga TEGADIGAN biror yopish bo'lsa yetarli,
   * to'lov guruhlari bo'yicha to'liqlik tekshirilmaydi. Korxona oyni
   * bo'lib-bo'lib yopishi mumkin (oklad alohida, kunlik alohida, hatto
   * haftalab) va har bo'lakni sanash «yopmadingiz» degan YOLG'ON
   * eslatmani keltirib chiqarardi. Umuman tegilmagan oy — aniq signal.
   */
  private async isMonthClosed(
    companyId: string,
    period: { from: string; to: string },
  ): Promise<boolean> {
    const found = await this.payrollRepo.findOne({
      where: {
        companyId,
        status: PayrollStatus.FINALIZED,
        scope: PayrollScope.PERIOD,
        periodFrom: LessThanOrEqual(new Date(`${period.to}T23:59:59.999Z`)),
        periodTo: MoreThanOrEqual(new Date(`${period.from}T00:00:00.000Z`)),
      },
      select: ['id'],
    });
    return !!found;
  }

  private async notifyCloseDue(
    companyId: string,
    period: { from: string; to: string; monthKey: string },
  ): Promise<void> {
    const closers = await this.recipients.byAction(
      companyId,
      COMPANY_ACTIONS.PAYROLL_CLOSE,
    );
    if (!closers.length) return;

    const inApp: RoutedNotification[] = closers.map((recipientId) => ({
      recipientId,
      category: NotificationCategory.TASK,
      type: 'payroll_close_due',
      title: "O'tgan oy hali yopilmagan",
      body: `Davr: ${period.from} — ${period.to} · Ish haqini yoping`,
      data: {
        url: '/payroll',
        msg: 'payroll_close_due',
        periodFrom: period.from,
        periodTo: period.to,
      },
    }));
    await this.notifications.deliver(companyId, inApp, [], null);
  }

  /**
   * Tizim o'zi yopadi; biror guruh yopilgan bo'lsa `true`. HAR BIR to'lov
   * guruhi alohida yopiladi — oklad
   * guruhi faqat oy chegarasida yopiladi va uni kunlik xodimlar bilan
   * bitta hujjatga qo'shib bo'lmaydi.
   *
   * Xato YUTILADI va faqat logga yoziladi: bir guruhda to'lanadigan haq
   * topilmasligi ODATIY hol (`BadRequest`), va u qolgan guruhlarni
   * to'xtatmasligi kerak.
   */
  private async closeAutomatically(
    companyId: string,
    period: { from: string; to: string },
    actor: AuthUser,
  ): Promise<boolean> {
    const closed: string[] = [];
    for (const payGroup of AUTO_CLOSE_GROUPS) {
      try {
        await TenantContext.run(
          {
            companyId,
            userId: actor.userId,
            role: actor.role,
            ipAddress: null,
            userAgent: null,
          },
          () =>
            this.payrollService.finalize(
              period.from,
              period.to,
              actor,
              undefined,
              payGroup,
              true,
            ),
        );
        closed.push(payGroup);
      } catch (err) {
        this.logger.log(
          `Avtomatik yopish o'tkazib yuborildi (${companyId}, ${payGroup}): ${String(err)}`,
        );
      }
    }
    return closed.length > 0;
  }

  /**
   * «Oylik varaqa tayyor — tekshiring». Gusto AutoPilot'dagi kabi: tizim
   * o'zi yopadi, rahbar esa xabardor bo'ladi va xato bo'lsa bekor qiladi.
   */
  private async notifyClosed(
    companyId: string,
    period: { from: string; to: string },
  ): Promise<void> {
    const closers = await this.recipients.byAction(
      companyId,
      COMPANY_ACTIONS.PAYROLL_CLOSE,
    );
    if (!closers.length) return;

    const inApp: RoutedNotification[] = closers.map((recipientId) => ({
      recipientId,
      category: NotificationCategory.SYSTEM,
      type: 'payroll_closed_auto',
      title: 'Oylik varaqa tayyor',
      body: `Davr: ${period.from} — ${period.to} · Tekshirib chiqing, xato bo'lsa bekor qiling`,
      data: {
        url: '/payroll',
        msg: 'payroll_closed_auto',
        periodFrom: period.from,
        periodTo: period.to,
      },
    }));
    await this.notifications.deliver(companyId, inApp, [], null);
  }

  /**
   * O'tgan oyda yopadigan haq bormi — `preview` bilan, ya'ni yopish
   * hisoblaydigan narsaning AYNAN o'zi. Skanerda so'rov konteksti yo'q,
   * shuning uchun `TenantContext.run` ichida.
   */
  private async hasSomethingToClose(
    companyId: string,
    period: { from: string; to: string },
    actor: AuthUser,
  ): Promise<boolean> {
    try {
      const preview = await TenantContext.run(
        {
          companyId,
          userId: actor.userId,
          role: actor.role,
          ipAddress: null,
          userAgent: null,
        },
        () => this.payrollService.preview(period.from, period.to),
      );
      return Number(preview.total) > 0;
    } catch (err) {
      this.logger.warn(
        `Oylik yopish tekshiruvi o'tmadi (${companyId}): ${String(err)}`,
      );
      return false;
    }
  }

  /**
   * Avtomatik yopish AKTYORI — korxona rahbari.
   *
   * Nega odam, nega `null` emas: yopish moliyaviy yozuv yaratadi va
   * nazorat jurnali «kim?» degan savolga javob berishi kerak. Avtomatik
   * yopishni sozlamadan YOQQAN odam — rahbar, ya'ni javobgar ham u.
   * Xarajat izohida «avtomatik» belgisi qoladi, shuning uchun bu qo'lda
   * yopish bilan chalkashmaydi.
   */
  private async systemActor(companyId: string): Promise<AuthUser | null> {
    const admin = await this.userRepo.findOne({
      where: { companyId, role: UserRole.COMPANY_ADMIN, isActive: true },
      select: ['id', 'fullName', 'role'],
      order: { createdAt: 'ASC' },
    });
    if (!admin) return null;
    return {
      sub: admin.id,
      userId: admin.id,
      companyId,
      role: admin.role,
      fullName: admin.fullName,
    };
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

/**
 * Har bir guruh ALOHIDA yopiladi: oklad faqat oy chegarasida yopiladi va
 * uni kunlik xodimlar bilan bitta hujjatga qo'shib bo'lmaydi. Eski
 * `work` qiymati ataylab yo'q — yangi yopishlarda ishlatilmaydi.
 */
const AUTO_CLOSE_GROUPS: PayGroup[] = [
  PayGroup.MONTHLY,
  PayGroup.DAILY,
  PayGroup.WORK_ONLY,
];

/**
 * Bugungi biznes kunining OLDINGI oyi (`YYYY-MM-01` … oyning oxirgi kuni).
 * Sana kaliti ustida — `new Date()` dan oy olinsa server mintaqasi oyning
 * birinchi/oxirgi kunida javobni siljitardi.
 */
export function previousMonthOf(todayKey: string): {
  from: string;
  to: string;
  monthKey: string;
} {
  const [y, m] = todayKey.split('-').map(Number);
  const year = m === 1 ? y! - 1 : y!;
  const month = m === 1 ? 12 : m! - 1;
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const mm = String(month).padStart(2, '0');
  return {
    from: `${year}-${mm}-01`,
    to: `${year}-${mm}-${String(last).padStart(2, '0')}`,
    monthKey: `${year}-${mm}`,
  };
}
