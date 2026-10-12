import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { NotificationCategory, UserRole } from '../../common/enums';
import type { AuthUser } from '../../common/interfaces/auth.interface';
import { NotificationReminder } from '../../entities/notification-reminder.entity';
import { User } from '../../entities/user.entity';
import type { RoutedNotification } from '../notifications/notification.types';
import { NotificationsService } from '../notifications/notifications.service';

/** «1 soat 51 daqiqa» — Telegram/push matni uchun (ilovada mijoz tilida chiziladi). */
function durationUz(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m} daqiqa`;
  return m === 0 ? `${h} soat` : `${h} soat ${m} daqiqa`;
}

type Person = Pick<User, 'id' | 'fullName'>;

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

  async late(companyId: string, user: Person, minutes: number, time: string) {
    await this.send(
      companyId,
      await this.watchers(companyId, user.id),
      {
        type: 'attendance_late',
        watch: true,
        title: `${user.fullName} ${durationUz(minutes)} kechikdi`,
        body: `Keldi: ${time}`,
        data: {
          msg: 'attendance_late',
          url: '/attendance?view=today',
          employee: user.fullName,
          minutes,
          time,
        },
      },
      user.id,
    );
  }

  async earlyLeave(companyId: string, user: Person, minutes: number, time: string) {
    await this.send(
      companyId,
      await this.watchers(companyId, user.id),
      {
        type: 'attendance_early_leave',
        watch: true,
        title: `${user.fullName} ${durationUz(minutes)} erta ketdi`,
        body: `Ketdi: ${time}`,
        data: {
          msg: 'attendance_early_leave',
          url: '/attendance?view=today',
          employee: user.fullName,
          minutes,
          time,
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
        body: `Xodim: ${user.fullName} · Joyi shubhali — tasdiqlang yoki rad eting`,
        data: {
          msg: 'attendance_review_pending',
          url: '/attendance?view=today',
          employee: user.fullName,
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
      body: `Hisob: ${user.fullName} · Kimdir shu hisobdan belgilashga urindi — suratni ko‘ring`,
      data: {
        msg: 'attendance_face_rejected',
        url: `/attendance?view=timesheet&user=${user.id}&date=${workDate}`,
        employee: user.fullName,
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
    const names = fresh.map((p) => p.fullName).join(', ');
    await this.send(companyId, await this.watchers(companyId), {
      type: 'attendance_absent',
      watch: true,
      title: `${fresh.length} kishi ishga kelmadi`,
      body: names,
      data: {
        msg: 'attendance_absent',
        url: '/attendance?view=today',
        count: fresh.length,
        names,
      },
    });
  }
}
