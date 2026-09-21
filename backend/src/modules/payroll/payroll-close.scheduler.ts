import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Company } from '../../entities/company.entity';
import { NotificationReminder } from '../../entities/notification-reminder.entity';
import {
  PayGroup,
  Payroll,
  PayrollScope,
  PayrollStatus,
} from '../../entities/payroll.entity';
import { User } from '../../entities/user.entity';
import { TenantContext } from '../../common/context/tenant.context';
import { CompanyTimingsService } from '../../common/services/company-timings.service';
import { COMPANY_TIMINGS } from '../../common/settings/timing-rules';
import {
  businessDateKey,
  businessHour,
} from '../../common/utils/business-time.util';
import { NotificationCategory, UserRole } from '../../common/enums';
import type { AuthUser } from '../../common/interfaces/auth.interface';
import { NotificationsService } from '../notifications/notifications.service';
import { NotificationRecipientsService } from '../notifications/notification-recipients.service';
import type { RoutedNotification } from '../notifications/notification.types';
import { PayrollService } from './payroll.service';

/**
 * Oylar AVTOMATIK muhrlanadi — qo'lda yopish YO'Q.
 *
 * Qoldiq jonli, pulni kassir «Berdim» bilan beradi, ya'ni yopish pulni
 * harakatlantirmaydi. Uning faqat ikki buxgalteriya ishi bor: oylik
 * varaqani muhrlash va ish haqini oy xarajatiga yozish (moliya
 * hisobotidagi foyda busiz ish haqisiz chiqardi). Uni odam bajarishi
 * shart emas va foydalanuvchi qo'lda yopishni «ortiqcha» deb ko'rsatgan.
 *
 * Har soat, korxonaning kunlik eslatma soatidan keyin: oxirgi muhrdan
 * keyingi TUGAGAN har bir oy muhrlanadi. Faqat «o'tgan oy» emas — rahbar
 * varaqani bekor qilsa (xato bo'lsa), o'sha oy ertasi kuni yangi hisob
 * bilan qayta muhrlanadi; birinchi ishga tushishda esa o'tgan oy.
 *
 * DRAFT saqlanmaydi: snapshot darhol eskirardi (`includePaid = false` da
 * pastki chegara yo'q), `preview()` esa har doim yangi hisoblaydi.
 *
 * Payroll modulida, chunki bildirishnoma modulidan `PayrollService` ni
 * chaqirish aylanma bog'lanish bo'lardi.
 */
@Injectable()
export class PayrollCloseScheduler {
  private readonly logger = new Logger(PayrollCloseScheduler.name);

  constructor(
    @InjectRepository(Company)
    private readonly companyRepo: Repository<Company>,
    @InjectRepository(Payroll)
    private readonly payrollRepo: Repository<Payroll>,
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
      this.logger.error(`Oylik muhrlash skaneri xatoligi: ${String(err)}`);
    }
  }

  private async run(): Promise<void> {
    const now = new Date();
    const todayKey = businessDateKey(now);
    const nowHour = businessHour(now);

    const companies = await this.companyRepo.find({ select: ['id'] });
    if (!companies.length) return;
    const companyIds = companies.map((c) => c.id);
    const timings = await this.timings.forCompanies(companyIds);

    for (const companyId of companyIds) {
      const hour =
        timings.get(companyId)?.[COMPANY_TIMINGS.DAY_REMINDER_HOUR] ?? 9;
      if (nowHour < hour) continue;

      const lastSealedTo = await this.lastSealedDayKey(companyId);
      const months = monthsToSeal(lastSealedTo, todayKey);
      if (!months.length) continue;

      const actor = await this.systemActor(companyId);
      if (!actor) continue;

      for (const period of months) {
        // Kalit — oy va KUN: muvaffaqiyatsiz bo'lsa ertasi kuni yana
        // urinadi, lekin bir kunda ikki marta emas.
        const claimed = await this.claim(
          companyId,
          `payrollSeal:${period.monthKey}:${todayKey}`,
        );
        if (!claimed) continue;
        await this.sealMonth(companyId, period, actor);
      }
    }
  }

  /** Oxirgi muhrlangan davrning oxirgi kuni (`YYYY-MM-DD`) yoki `null`. */
  private async lastSealedDayKey(companyId: string): Promise<string | null> {
    const last = await this.payrollRepo.findOne({
      where: {
        companyId,
        status: PayrollStatus.FINALIZED,
        scope: PayrollScope.PERIOD,
      },
      order: { periodTo: 'DESC' },
      select: ['id', 'periodTo'],
    });
    return last ? businessDateKey(last.periodTo) : null;
  }

  private async sealMonth(
    companyId: string,
    period: MonthPeriod,
    actor: AuthUser,
  ): Promise<void> {
    // Yopadigan narsa yo'q oy — jim (ish haqi yuritilmaydigan korxona).
    if (!(await this.hasSomethingToClose(companyId, period, actor))) return;

    // Oy QOLDIG'I (eski yopish oy o'rtasida tugagan) bitta hujjat bilan —
    // guruhsiz, xuddi o'sha eski yopish kabi: oklad guruhi faqat to'liq
    // oyda yopiladi, qism oyni guruhlab muhrlab bo'lmasdi.
    const groups: (PayGroup | undefined)[] = period.partial
      ? [undefined]
      : AUTO_CLOSE_GROUPS;
    const closed: string[] = [];
    for (const payGroup of groups) {
      try {
        await this.inTenant(companyId, actor, () =>
          this.payrollService.finalize(
            period.from,
            period.to,
            actor,
            undefined,
            payGroup,
            true,
          ),
        );
        closed.push(payGroup ?? 'all');
      } catch (err) {
        // Bir guruhda to'lanadigan haq topilmasligi ODATIY hol — qolgan
        // guruhlarni to'xtatmasin.
        this.logger.log(
          `Muhrlash o'tkazib yuborildi (${companyId}, ${period.monthKey}, ${payGroup}): ${String(err)}`,
        );
      }
    }

    if (!closed.length) {
      // Haq bor-u, birorta guruh yopilmadi — xato. Ertasi kuni yana
      // urinadi. Rahbardan hech narsa talab qilinmaydi: qoldiq jonli va
      // pul berish to'xtamaydi, shuning uchun faqat log.
      this.logger.error(
        `Oyni muhrlab bo'lmadi (${companyId}, ${period.monthKey}) — ertaga qayta urinadi`,
      );
      return;
    }
    await this.notifySealed(companyId, period);
  }

  /** Oyda yopadigan haq bormi — `preview`, ya'ni yopish hisoblaydigan narsa. */
  private async hasSomethingToClose(
    companyId: string,
    period: MonthPeriod,
    actor: AuthUser,
  ): Promise<boolean> {
    try {
      const preview = await this.inTenant(companyId, actor, () =>
        this.payrollService.preview(period.from, period.to),
      );
      return Number(preview.total) > 0;
    } catch (err) {
      this.logger.warn(
        `Muhrlash tekshiruvi o'tmadi (${companyId}): ${String(err)}`,
      );
      return false;
    }
  }

  /**
   * «Oylik varaqa tayyor» — RAHBARGA. Qo'lda yopish yo'q, ya'ni «yopish
   * huquqi» degan narsa ham yo'q; varaqani bekor qilish esa rahbarda.
   */
  private async notifySealed(
    companyId: string,
    period: MonthPeriod,
  ): Promise<void> {
    const admins = await this.recipients.byRole(
      companyId,
      UserRole.COMPANY_ADMIN,
    );
    if (!admins.length) return;

    const inApp: RoutedNotification[] = admins.map((recipientId) => ({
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

  /** Skanerda so'rov konteksti yo'q — usiz `requireCompanyId()` yiqilardi. */
  private inTenant<T>(
    companyId: string,
    actor: AuthUser,
    fn: () => Promise<T>,
  ): Promise<T> {
    return TenantContext.run(
      {
        companyId,
        userId: actor.userId,
        role: actor.role,
        ipAddress: null,
        userAgent: null,
      },
      fn,
    );
  }

  /**
   * Muhrlash AKTYORI — korxona rahbari, `null` emas: nazorat jurnali
   * «kim?» ga javob berishi kerak. Xarajat izohida «· avtomatik» qoladi.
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
 * uni kunlik xodimlar bilan bitta hujjatga qo'shib bo'lmaydi.
 */
const AUTO_CLOSE_GROUPS: PayGroup[] = [
  PayGroup.MONTHLY,
  PayGroup.DAILY,
  PayGroup.WORK_ONLY,
];

/** Muhrlanadigan oy oralig'i (`YYYY-MM-DD`). */
export interface MonthPeriod {
  from: string;
  to: string;
  monthKey: string;
  /** Oyning faqat QOLDIG'I (eski yopish oy o'rtasida tugagan). */
  partial?: boolean;
}

/** Eng ko'pi bilan shuncha oy — birdan ko'p oyni ochib yubormaslik uchun. */
const MAX_MONTHS_BACK = 12;

function monthPeriod(year: number, month: number): MonthPeriod {
  const mm = String(month).padStart(2, '0');
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return {
    from: `${year}-${mm}-01`,
    to: `${year}-${mm}-${String(last).padStart(2, '0')}`,
    monthKey: `${year}-${mm}`,
  };
}

/** Bugungi biznes kunining OLDINGI oyi. */
export function previousMonthOf(todayKey: string): MonthPeriod {
  const [y, m] = todayKey.split('-').map(Number);
  return m === 1 ? monthPeriod(y! - 1, 12) : monthPeriod(y!, m! - 1);
}

/**
 * Muhrlanishi kerak bo'lgan TUGAGAN oylar, eskisidan yangisiga.
 *
 * - Hech narsa muhrlanmagan bo'lsa — faqat o'tgan oy (tizimga ulanishdan
 *   oldingi oylarni ochmaymiz: ularning puli tashqarida to'langan).
 * - Oxirgi muhr oy o'rtasida tugagan ESKI yozuv bo'lsa, avval o'sha oyning
 *   QOLDIG'I (`partial`). Tashlab ketilsa o'sha kunlarning kunlik va oylik
 *   asosiy haqi hech qachon muhrlanmas, keyingi muhrdan so'ng esa
 *   qoldiqdan ham tushib ketardi.
 * - Keyin oxirgi muhrdan keyingi har bir to'liq oy, o'tgan oygacha.
 * - Joriy oy HECH QACHON — u hali tugamagan.
 */
export function monthsToSeal(
  lastSealedTo: string | null,
  todayKey: string,
): MonthPeriod[] {
  const prev = previousMonthOf(todayKey);
  if (!lastSealedTo) return [prev];

  const [ly, lm, ld] = lastSealedTo.split('-').map(Number);
  let year = lm === 12 ? ly! + 1 : ly!;
  let month = lm === 12 ? 1 : lm! + 1;

  const out: MonthPeriod[] = [];
  const sealedMonth = monthPeriod(ly!, lm!);
  if (lastSealedTo < sealedMonth.to && sealedMonth.monthKey <= prev.monthKey) {
    const next = new Date(Date.UTC(ly!, lm! - 1, ld! + 1));
    out.push({
      ...sealedMonth,
      from: next.toISOString().slice(0, 10),
      partial: true,
    });
  }
  while (out.length < MAX_MONTHS_BACK) {
    const p = monthPeriod(year, month);
    if (p.monthKey > prev.monthKey) break;
    out.push(p);
    month += 1;
    if (month > 12) {
      month = 1;
      year += 1;
    }
  }
  return out;
}
