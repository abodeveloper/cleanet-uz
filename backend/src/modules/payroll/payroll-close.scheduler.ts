import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Company } from '../../entities/company.entity';
import { NotificationReminder } from '../../entities/notification-reminder.entity';
import { PayGroup } from '../../entities/payroll.entity';
import { User } from '../../entities/user.entity';
import { TenantContext } from '../../common/context/tenant.context';
import { CompanyTimingsService } from '../../common/services/company-timings.service';
import { COMPANY_TIMINGS } from '../../common/settings/timing-rules';
import {
  businessDateKey,
  businessHour,
} from '../../common/utils/business-time.util';
import { NotificationCategory, PayoutRhythm, UserRole } from '../../common/enums';
import {
  normalizePayoutSchedule,
  normalizeWorkRhythm,
  weeklyPeriodContaining,
  type PayoutSchedule,
} from '../../common/utils/payout-rhythm.util';
import type { AuthUser } from '../../common/interfaces/auth.interface';
import { NotificationsService } from '../notifications/notifications.service';
import { NotificationRecipientsService } from '../notifications/notification-recipients.service';
import type { RoutedNotification } from '../notifications/notification.types';
import { PayrollService, SEALED_PAY_GROUPS } from './payroll.service';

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
 * keyingi TUGAGAN har bir oy muhrlanadi (bir necha kun ishlamay qolgan
 * bo'lsa ham oy tushib qolmaydi); birinchi ishga tushishda esa o'tgan oy.
 * Varaqani bekor qilish YO'Q: xato mukofot/jarima bilan tuzatiladi.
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

      const actor = await this.systemActor(companyId);
      if (!actor) continue;

      // HAFTALIK jadval — varaqa TO'LOV DAVRI bo'yicha, GURUHSIZ (hammaga
      // bitta jadval, oklad yo'q). To'lov kuni o'tgan davr muhrlanadi —
      // kassir o'sha kuni chop etib imzolatadi. Foydalanuvchi: «haftalik
      // to'lanyapti-yu, nega oylik varaqa?».
      const settings = await this.inTenant(companyId, actor, () =>
        this.payrollService.getSettings(),
      );
      if (normalizeWorkRhythm(settings.workPayoutRhythm) === PayoutRhythm.WEEKLY) {
        const schedule = normalizePayoutSchedule({
          weekday: settings.payoutWeekday,
          dayOfMonth: settings.payoutDay,
        });
        // Guruhsiz hujjat hamma guruh bilan kesishadi, shuning uchun
        // boshlanish — UMUMIY oxirgi muhr (MAX), aks holda yangi varaqa
        // eski guruhli oylik varaqa bilan to'qnashardi.
        const lastSealedTo = await this.inTenant(companyId, actor, () =>
          this.payrollService.lastSealedDayKey(companyId),
        );
        for (const period of weeksToSeal(lastSealedTo, todayKey, schedule)) {
          const claimed = await this.claim(
            companyId,
            `payrollSeal:week:${period.from}:${todayKey}`,
          );
          if (!claimed) continue;
          await this.sealMonth(companyId, period, undefined, actor);
        }
        continue;
      }

      // HAR GURUH o'z tarixi bo'yicha muhrlanadi.
      //
      // Ilgari bitta `MAX(period_to)` olinar va oy ichidagi uch guruh
      // bitta kalit ostida yopilardi. Bir guruh yiqilsa (tranzaksiya
      // xatosi, vaqtincha uzilish) ertasi kuni `monthsToSeal` allaqachon
      // KEYINGI oydan boshlanar va o'sha guruhning oyi HECH QACHON
      // muhrlanmasdi — xodimlarning o'sha oylik asosiy haqi na varaqada,
      // na jonli qoldiqda qolardi.
      for (const payGroup of SEALED_PAY_GROUPS) {
        const lastSealedTo = await this.inTenant(companyId, actor, () =>
          this.payrollService.lastSealedDayKey(companyId, payGroup),
        );
        for (const period of monthsToSeal(lastSealedTo, todayKey)) {
          // Kalit — GURUH, oy va KUN: muvaffaqiyatsiz bo'lsa ertasi kuni
          // yana urinadi, lekin bir kunda ikki marta emas.
          const claimed = await this.claim(
            companyId,
            `payrollSeal:${payGroup}:${period.monthKey}:${todayKey}`,
          );
          if (!claimed) continue;
          await this.sealMonth(companyId, period, payGroup, actor);
        }
      }
    }
  }

  /** BITTA guruhning BITTA oyini muhrlaydi. */
  private async sealMonth(
    companyId: string,
    period: MonthPeriod,
    /** `undefined` — guruhsiz (haftalik to'lov davri varaqasi). */
    payGroup: PayGroup | undefined,
    actor: AuthUser,
  ): Promise<void> {
    // Oy QOLDIG'I (eski yopish oy o'rtasida tugagan) guruhsiz muhrlanadi:
    // oklad guruhi faqat TO'LIQ oyda yopiladi, qism oyni guruhlab
    // muhrlab bo'lmaydi. Shuning uchun qoldiqni birinchi guruh o'zi
    // yopadi, qolganlari uni ro'yxatida ko'radi va o'tkazib yuboradi.
    const group: PayGroup | undefined =
      period.partial || !payGroup ? undefined : payGroup;

    // Yopadigan narsa yo'q guruh — jim (bu oyda bunday xodim yo'q).
    if (!(await this.hasSomethingToClose(companyId, period, group, actor))) {
      return;
    }

    try {
      await this.inTenant(companyId, actor, () =>
        this.payrollService.finalize(
          period.from,
          period.to,
          actor,
          undefined,
          group,
          true,
        ),
      );
    } catch (err) {
      // Ertasi kuni yana urinadi — endi FAQAT shu guruh uchun: uning
      // «oxirgi muhr» sanasi o'zgarmagan, ya'ni oy ro'yxatdan tushib
      // qolmaydi. Rahbardan hech narsa talab qilinmaydi: qoldiq jonli va
      // pul berish to'xtamaydi, shuning uchun faqat log.
      this.logger.error(
        `Oyni muhrlab bo'lmadi (${companyId}, ${period.monthKey}, ${group ?? 'all'}) — ertaga qayta urinadi: ${String(err)}`,
      );
      return;
    }
    await this.notifySealed(companyId, period);
  }

  /** Bu guruhda yopadigan haq bormi — `preview`, ya'ni yopish hisoblaydigani. */
  private async hasSomethingToClose(
    companyId: string,
    period: MonthPeriod,
    payGroup: PayGroup | undefined,
    actor: AuthUser,
  ): Promise<boolean> {
    try {
      const preview = await this.inTenant(companyId, actor, () =>
        // Doira YOPISH bilan bir xil bo'lsin: guruhsiz `preview` butun
        // korxonani sanar va bo'sh guruh ham «yopadigan narsa bor» bo'lib
        // ko'rinardi — keyin `finalize` xato bilan tugardi.
        this.payrollService.preview(
          period.from,
          period.to,
          undefined,
          payGroup,
        ),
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
   * «Ish haqi varaqasi tayyor» — RAHBARGA. Qo'lda yopish yo'q, ya'ni «yopish
   * huquqi» degan narsa ham yo'q; varaqa o'zgarmas arxiv (chop etish).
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
      title: 'Ish haqi varaqasi tayyor',
      body: `Davr: ${period.from} — ${period.to} · Chop etish mumkin. Xato bo'lsa — xodim hisobiga mukofot yoki jarima yozing`,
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

/** Muhrlanadigan oy oralig'i (`YYYY-MM-DD`). */
export interface MonthPeriod {
  from: string;
  to: string;
  monthKey: string;
  /** Oyning faqat QOLDIG'I (eski yopish oy o'rtasida tugagan). */
  partial?: boolean;
}

/**
 * HAFTALIK jadval — muhrlanadigan TO'LOV DAVRLARI (`weeklyPeriodContaining`):
 * oxirgi muhrdan keyingi kundan boshlab, to'lov kuni KELGAN (davr oxiri
 * bugundan oldin) har bir davr. Birinchisi qisman bo'lishi mumkin (eski
 * oylik muhr hafta o'rtasida tugagan) — u boshidan kesiladi.
 * Hech narsa muhrlanmagan bo'lsa — o'tgan oy boshidan (tizimga ulanishdan
 * oldingi davrlar ochilmaydi, `monthsToSeal` bilan bir qoida).
 */
export function weeksToSeal(
  lastSealedTo: string | null,
  todayKey: string,
  schedule: PayoutSchedule,
): MonthPeriod[] {
  const shift = (key: string, n: number) => {
    const [y, m, d] = key.split('-').map(Number);
    return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
  };
  let start = lastSealedTo ? shift(lastSealedTo, 1) : previousMonthOf(todayKey).from;
  const out: MonthPeriod[] = [];
  for (let i = 0; i < 60; i += 1) {
    const w = weeklyPeriodContaining(start, schedule);
    // Hafta dushanba–yakshanba; varaqa TO'LOV KUNI muhrlanadi (hafta
    // tugashi bilan emas) — to'lovgacha kiritilgan tuzatish ham tushsin,
    // kassir esa aynan o'sha kuni chop etib imzolatadi.
    if (!w || w.payday > todayKey) break;
    const from = start > w.from ? start : w.from;
    out.push({ from, to: w.to, monthKey: from, partial: from > w.from });
    start = shift(w.to, 1);
  }
  return out;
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
  return m === 1 ? monthPeriod(y - 1, 12) : monthPeriod(y, m - 1);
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
  let year = lm === 12 ? ly + 1 : ly;
  let month = lm === 12 ? 1 : lm + 1;

  const out: MonthPeriod[] = [];
  const sealedMonth = monthPeriod(ly, lm);
  if (lastSealedTo < sealedMonth.to && sealedMonth.monthKey <= prev.monthKey) {
    const next = new Date(Date.UTC(ly, lm - 1, ld + 1));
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
