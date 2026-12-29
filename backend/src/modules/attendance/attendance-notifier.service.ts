import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { NotificationCategory, UserRole } from '../../common/enums';
import type { AuthUser } from '../../common/interfaces/auth.interface';
import { NotificationReminder } from '../../entities/notification-reminder.entity';
import { User } from '../../entities/user.entity';
import type { RoutedNotification } from '../notifications/notification.types';
import { NotificationsService } from '../notifications/notifications.service';
import { actorLabelUz } from '../notifications/notification-actor';

/** «1 soat 51 daqiqa» — Telegram/push matni uchun (ilovada mijoz tilida chiziladi). */
function durationUz(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m} daqiqa`;
  return m === 0 ? `${h} soat` : `${h} soat ${m} daqiqa`;
}

type Person = Pick<User, 'id' | 'fullName'> & { role?: string | null };

/** «09:00» — kun boshidan daqiqa. */
function clockUz(minute: number): string {
  return `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`;
}

/** «05.01.2027» */
function dateText(day: string): string {
  return day.split('-').reverse().join('.');
}

function periodText(from: string, to: string): string {
  return from === to ? dateText(from) : `${dateText(from)} – ${dateText(to)}`;
}

/**
 * Xodim har doim LAVOZIM + ISM bilan («Yuvuvchi Azizbek Usmonov»):
 * korxonada bir ismli ikki odam bo'ladi va rahbar ko'z bilan avval
 * bosqichni ilg'aydi. Ilovada lavozim mijoz tilida chiziladi
 * (`employeeRole`), Telegram/push uchun o'zbekcha.
 */
const employeeData = (p: Person) => ({
  employee: p.fullName,
  ...(p.role ? { employeeRole: p.role } : {}),
});

/**
 * Davomat bildirishnomalari. Ikki auditoriya:
 * - KUZATUVCHI (rahbar va menejer): kechikdi, erta ketdi, kelmadi —
 *   `watch: true`, ya'ni har kim o'zi uchun o'chira oladi
 *   (`notification-levels.ts`, «muammo» darajasi);
 * - QAROR kerak (joy shubhali, yuz mos kelmadi) va xodimning O'ZIGA
 *   (eslatma, davomati o'zgartirildi) — filtrlanmaydi.
 *
 * Xabar yuborilmasa AMAL YIQILMAYDI: davomat allaqachon yozilgan.
 * Takrorlanmaslik — `notification_reminders` kaliti (scheduler bilan bir xil).
 */
@Injectable()
export class AttendanceNotifier {
  private readonly logger = new Logger(AttendanceNotifier.name);

  constructor(
    @InjectRepository(User)
    private readonly userRepo: Repository<User>,
    @InjectRepository(NotificationReminder)
    private readonly reminderRepo: Repository<NotificationReminder>,
    private readonly notifications: NotificationsService,
  ) {}

  /** Bir marta yuborish belgisi; allaqachon bor bo'lsa `false`. */
  async claim(companyId: string, reminderKey: string): Promise<boolean> {
    try {
      await this.reminderRepo.insert({ companyId, reminderKey });
      return true;
    } catch {
      return false;
    }
  }

  /** Rahbar va menejerlar — xodimning O'ZI bundan mustasno. */
  private async watchers(companyId: string, exceptUserId?: string): Promise<string[]> {
    const users = await this.userRepo.find({
      where: [
        { companyId, isActive: true, role: UserRole.COMPANY_ADMIN },
        { companyId, isActive: true, role: UserRole.MANAGER },
      ],
      select: { id: true },
    });
    return users.map((u) => u.id).filter((id) => id !== exceptUserId);
  }

  private async send(
    companyId: string,
    recipients: string[],
    base: Omit<RoutedNotification, 'recipientId' | 'category'>,
    actorId?: string | null,
  ): Promise<void> {
    if (recipients.length === 0) return;
    try {
      await this.notifications.deliver(
        companyId,
        recipients.map((recipientId) => ({
          recipientId,
          category: NotificationCategory.SYSTEM,
          ...base,
        })),
        [],
        actorId,
      );
    } catch (err) {
      this.logger.error(`Davomat xabari yuborilmadi (${base.type})`, err as Error);
    }
  }

  async late(companyId: string, user: Person, minutes: number, time: string, start?: number | null) {
    const who = actorLabelUz(user.role, user.fullName);
    const startText = start != null ? clockUz(start) : null;
    await this.send(
      companyId,
      await this.watchers(companyId, user.id),
      {
        type: 'attendance_late',
        watch: true,
        title: `${who} ${durationUz(minutes)} kechikdi`,
        body: [`Keldi: ${time}`, startText && `Ish boshlanishi: ${startText}`]
          .filter(Boolean)
          .join(' · '),
        data: {
          msg: 'attendance_late',
          url: '/attendance?view=today',
          ...employeeData(user),
          minutes,
          time,
          ...(startText ? { start: startText } : {}),
        },
      },
      user.id,
    );
  }

  async earlyLeave(companyId: string, user: Person, minutes: number, time: string, end?: number | null) {
    const who = actorLabelUz(user.role, user.fullName);
    const endText = end != null ? clockUz(end) : null;
    await this.send(
      companyId,
      await this.watchers(companyId, user.id),
      {
        type: 'attendance_early_leave',
        watch: true,
        title: `${who} ${durationUz(minutes)} erta ketdi`,
        body: [`Ketdi: ${time}`, endText && `Ish tugashi: ${endText}`]
          .filter(Boolean)
          .join(' · '),
        data: {
          msg: 'attendance_early_leave',
          url: '/attendance?view=today',
          ...employeeData(user),
          minutes,
          time,
          ...(endText ? { end: endText } : {}),
        },
      },
      user.id,
    );
  }

  /** Yuz tasdiqlangan, joy shubhali — rahbar yoki menejer QARORI kerak. */
  async reviewPending(companyId: string, user: Person) {
    await this.send(
      companyId,
      await this.watchers(companyId, user.id),
      {
        type: 'attendance_review_pending',
        title: 'Davomat belgilashi qaroringizni kutmoqda',
        body: `Xodim: ${actorLabelUz(user.role, user.fullName)} · Joyi shubhali — tasdiqlang yoki rad eting`,
        data: {
          msg: 'attendance_review_pending',
          url: '/attendance?view=today',
          ...employeeData(user),
        },
      },
      user.id,
    );
  }

  /**
   * Kimdir shu hisobdan belgilashga urindi, lekin yuz mos kelmadi. Soatiga
   * bitta xabar: xodim qorong'ida uch marta urinsa uch xabar ketmasin.
   */
  async faceRejected(companyId: string, user: Person, workDate: string, hour: number) {
    if (!(await this.claim(companyId, `attFace:${user.id}:${workDate}:${hour}`))) return;
    await this.send(companyId, await this.watchers(companyId, user.id), {
      type: 'attendance_face_rejected',
      title: 'Davomatda yuz mos kelmadi',
      body: `Hisob: ${actorLabelUz(user.role, user.fullName)} · Kimdir shu hisobdan belgilashga urindi — suratni ko‘ring`,
      data: {
        msg: 'attendance_face_rejected',
        url: `/attendance?view=timesheet&user=${user.id}&date=${workDate}`,
        ...employeeData(user),
      },
    });
  }

  /** Xodimning o'ziga: davomati qo'lda o'zgartirildi (kim va nega). */
  async changed(companyId: string, user: Person, actor: AuthUser, reason: string) {
    if (actor.userId === user.id) return;
    await this.send(
      companyId,
      [user.id],
      {
        type: 'attendance_changed',
        title: 'Davomatingiz o‘zgartirildi',
        body: `${actor.fullName} o‘zgartirdi · Sabab: ${reason}`,
        data: {
          msg: 'attendance_changed',
          url: '/attendance?view=my',
          actorRole: actor.role,
          actorName: actor.fullName,
          reason,
        },
      },
      actor.userId,
    );
  }

  /**
   * Xodimning o'ziga: ta'til berildi, o'zgardi yoki bekor qilindi. Sana
   * raqam bilan (`05.01.2027`) — to'rt tilda ham bir xil o'qiladi.
   */
  async leave(
    companyId: string,
    user: Person,
    actor: AuthUser,
    change: 'set' | 'changed' | 'cancelled',
    leave: { fromDate: string; toDate: string; paid: boolean | null; days: number; returnsOn: string | null },
  ) {
    const period = periodText(leave.fromDate, leave.toDate);
    const returns = leave.returnsOn ? dateText(leave.returnsOn) : '';
    const pay = leave.paid === null ? '' : leave.paid ? '_paid' : '_unpaid';
    const type = `attendance_leave_${change}`;
    const title = {
      set: 'Sizga ta’til yozildi',
      changed: 'Ta’tilingiz o‘zgardi',
      cancelled: 'Ta’tilingiz bekor qilindi',
    }[change];
    const payText = leave.paid === null ? '' : leave.paid ? ' Haq to‘lanadi.' : ' Haq to‘lanmaydi.';
    await this.send(
      companyId,
      [user.id],
      {
        type,
        title,
        body:
          change === 'cancelled'
            ? `Bekor qilingan kunlar: ${period}`
            : `${period}, ${leave.days} kun.${payText}${returns ? ` Ishga chiqish: ${returns}` : ''}`,
        data: {
          msg: change === 'cancelled' ? type : `${type}${pay}`,
          url: '/attendance?view=my',
          period,
          days: leave.days,
          returns,
          actorRole: actor.role,
          actorName: actor.fullName,
        },
      },
      actor.userId,
    );
  }

  /**
   * Ta'tildagi xodim erta chiqdi — rahbarga: oxirgi kunni o'zgartirsin, aks
   * holda qolgan kunlar ta'til bo'lib (haqsiz ham) turaveradi. Bir ta'tilga
   * bir marta.
   */
  async returnedFromLeave(
    companyId: string,
    user: Person,
    leave: { id: string; toDate: string },
  ) {
    if (!(await this.claim(companyId, `attLeaveBack:${leave.id}`))) return;
    const until = dateText(leave.toDate);
    await this.send(
      companyId,
      await this.watchers(companyId, user.id),
      {
        type: 'attendance_leave_return',
        title: `${actorLabelUz(user.role, user.fullName)} ta’tildan erta chiqdi`,
        body: `Ta’tili ${until} gacha yozilgan. Ishlayotgan bo‘lsa, oxirgi kunini o‘zgartiring`,
        data: {
          msg: 'attendance_leave_return',
          url: `/users/${user.id}?tab=attendance`,
          ...employeeData(user),
          until,
        },
      },
      user.id,
    );
  }

  /** Xodimning o'ziga: ish boshlandi, hali belgilamagan. Kuniga bir marta. */
  async reminder(companyId: string, userId: string, workDate: string, time: string) {
    if (!(await this.claim(companyId, `attRemind:${userId}:${workDate}`))) return;
    await this.send(companyId, [userId], {
      type: 'attendance_reminder',
      title: 'Ishga kelganingizni belgilang',
      body: `Ish vaqti ${time} da boshlangan`,
      data: { msg: 'attendance_reminder', url: '/attendance?view=my', time },
    });
  }

  /**
   * Xodimning o'ziga: ish tugadi, ketishi belgilanmagan. Kuniga bir marta
   * (`checkoutReminderDue` — ish tugaganidan 30 daqiqa keyin). Buyruq
   * ohangida emas: odam ish vaqtidan keyin ham ishlayotgan bo'lishi mumkin.
   */
  async checkoutReminder(companyId: string, userId: string, workDate: string, time: string) {
    if (!(await this.claim(companyId, `attCheckout:${userId}:${workDate}`))) return;
    await this.send(companyId, [userId], {
      type: 'attendance_checkout_reminder',
      title: 'Ketganingizni belgilang',
      body: `Ish ${time} da tugagan · Ishni tugatgan bo‘lsangiz, ketganingizni belgilang`,
      data: { msg: 'attendance_checkout_reminder', url: '/attendance?view=my', time },
    });
  }

  /**
   * Kelmaganlar — rahbar va menejerga BITTA xabar (har kishiga alohida
   * emas). Har xodim kuniga bir marta sanaladi: keyingi tekshiruvda faqat
   * yangi kelmaganlar yuboriladi (smenasi kechroq boshlanadiganlar).
   */
  async absent(companyId: string, people: Person[], workDate: string) {
    const fresh: Person[] = [];
    for (const p of people) {
      if (await this.claim(companyId, `attAbsent:${p.id}:${workDate}`)) fresh.push(p);
    }
    if (fresh.length === 0) return;
    // RO'YXAT: har kishi alohida qatorda, lavozimi bilan. Vergul bilan
    // tizilgan ismlar bitta xatboshiga o'ralib, kim qayerda tugashi
    // bilinmasdi (foydalanuvchi ko'rsatgan). `names` — eski mijozlar uchun.
    const names = fresh.map((p) => p.fullName).join(', ');
    await this.send(companyId, await this.watchers(companyId), {
      type: 'attendance_absent',
      watch: true,
      title: `${fresh.length} kishi ishga kelmadi`,
      body: fresh.map((p) => `• ${actorLabelUz(p.role, p.fullName)}`).join('\n'),
      data: {
        msg: 'attendance_absent',
        url: '/attendance?view=today',
        count: fresh.length,
        names,
        people: fresh.map((p) => ({ name: p.fullName, role: p.role ?? null })),
      },
    });
  }
}
