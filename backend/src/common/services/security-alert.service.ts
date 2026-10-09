import { Injectable, Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import {
  NotificationCategory,
  SecurityAuditEvent,
} from '../enums';
import { SecurityAuditLog } from '../../entities/security-audit-log.entity';
import { NotificationsService } from '../../modules/notifications/notifications.service';
import { NotificationRecipientsService } from '../../modules/notifications/notification-recipients.service';
import type { ClientRequestMeta } from '../utils/request-meta.util';

const BRUTEFORCE_WINDOW_MS = 15 * 60_000;
const BRUTEFORCE_THRESHOLD = 5;

/** Yangi qurilma / brute-force login uchun admin ogohlantirishlari. */
/** Xavf sababi — Telegram/push uchun o'zbekcha (web o'z tilida chizadi). */
const FACE_RISK_REASON_UZ: Record<string, string> = {
  face_unlike: 'Yuz kiritilgan yuzga umuman o‘xshamaydi',
  photo_of_employee: 'Xodimning rasmi ekrandan ko‘rsatilgan',
  many_accounts: 'Shu IP’dan boshqa akkauntlarga ham urinildi',
  unknown_device: 'Bu qurilma va IP’dan ilgari kirilmagan',
};

@Injectable()
export class SecurityAlertService {
  private readonly logger = new Logger(SecurityAlertService.name);

  constructor(
    @InjectRepository(SecurityAuditLog)
    private readonly auditRepo: Repository<SecurityAuditLog>,
    private readonly notifications: NotificationsService,
    private readonly recipients: NotificationRecipientsService,
  ) {}

  /**
   * Xodim tizimga BIRINCHI marta kirdi — ogohlantirish emas, xabar: hisob
   * ishga tushdi. Ilgari bu ham «Yangi qurilmadan kirish» bo'lib borardi va
   * har yangi xodimda rahbarni bekorga xavotirga solardi.
   */
  async notifyFirstLogin(input: {
    companyId: string;
    userId: string;
    userName: string;
    phone: string;
    meta?: ClientRequestMeta | null;
  }): Promise<void> {
    try {
      const adminIds = (await this.recipients.admins(input.companyId)).filter(
        (id) => id !== input.userId,
      );
      if (adminIds.length === 0) return;

      const ip = input.meta?.ipAddress ?? '—';
      await this.notifications.deliver(
        input.companyId,
        adminIds.map((recipientId) => ({
          recipientId,
          category: NotificationCategory.SYSTEM,
          type: 'security_first_login',
          title: 'Xodim birinchi marta kirdi',
          body: `${input.userName} (${input.phone}) tizimga birinchi marta kirdi. IP: ${ip}`,
          data: {
            userId: input.userId,
            phone: input.phone,
            ipAddress: input.meta?.ipAddress ?? null,
            url: `/users/${input.userId}`,
          },
        })),
        [],
        input.userId,
      );
    } catch (err) {
      this.logger.warn(
        `Birinchi kirish xabari yuborilmadi: ${err instanceof Error ? err.message : err}`,
      );
    }
  }

  async notifyNewDeviceLogin(input: {
    companyId: string;
    userId: string;
    userName: string;
    phone: string;
    meta?: ClientRequestMeta | null;
  }): Promise<void> {
    try {
      const adminIds = await this.recipients.admins(input.companyId);
      if (adminIds.length === 0) return;

      const ip = input.meta?.ipAddress ?? '—';
      const title = 'Yangi qurilmadan kirish';
      const body = `${input.userName} (${input.phone}) yangi qurilmadan kirdi. IP: ${ip}`;

      await this.notifications.deliver(
        input.companyId,
        adminIds.map((recipientId) => ({
          recipientId,
          category: NotificationCategory.SYSTEM,
          type: 'security_new_device',
          title,
          body,
          data: {
            userId: input.userId,
            phone: input.phone,
            ipAddress: input.meta?.ipAddress ?? null,
          },
        })),
        [],
        input.userId,
      );
    } catch (err) {
      this.logger.warn(
        `Yangi qurilma alert yuborilmadi: ${err instanceof Error ? err.message : err}`,
      );
    }
  }

  async maybeNotifyBruteforce(input: {
    companyId: string | null;
    phoneAttempt: string;
    meta?: ClientRequestMeta | null;
  }): Promise<void> {
    if (!input.companyId) return;
    try {
      const since = new Date(Date.now() - BRUTEFORCE_WINDOW_MS);
      const qb = this.auditRepo
        .createQueryBuilder('a')
        .where('a.companyId = :companyId', { companyId: input.companyId })
        .andWhere('a.event = :event', {
          event: SecurityAuditEvent.LOGIN_FAILURE,
        })
        .andWhere('a.createdAt > :since', { since });

      if (input.phoneAttempt) {
        qb.andWhere('a.phoneAttempt = :phone', {
          phone: input.phoneAttempt,
        });
      } else if (input.meta?.ipAddress) {
        qb.andWhere('a.ipAddress = :ip', { ip: input.meta.ipAddress });
      } else {
        return;
      }

      const count = await qb.getCount();
      if (count < BRUTEFORCE_THRESHOLD || count % BRUTEFORCE_THRESHOLD !== 0) {
        return;
      }

      const adminIds = await this.recipients.admins(input.companyId);
      if (adminIds.length === 0) return;

      const ip = input.meta?.ipAddress ?? '—';
      const title = 'Ko‘p marta noto‘g‘ri kirish';
      const body = `${input.phoneAttempt || 'noma’lum'} — oxirgi 15 daqiqada ${count} marta muvaffaqiyatsiz urinish. IP: ${ip}`;

      await this.notifications.deliver(
        input.companyId,
        adminIds.map((recipientId) => ({
          recipientId,
          category: NotificationCategory.SYSTEM,
          type: 'security_login_bruteforce',
          title,
          body,
          data: {
            phoneAttempt: input.phoneAttempt,
            count,
            ipAddress: input.meta?.ipAddress ?? null,
          },
        })),
        [],
        null,
      );
    } catch (err) {
      this.logger.warn(
        `Bruteforce alert yuborilmadi: ${err instanceof Error ? err.message : err}`,
      );
    }
  }
  /**
   * Parol TO'G'RI kiritildi, lekin yuz tasdiqlanmadi (begona yuz, rasm/ekran
   * yoki kadrlar almashtirilgan). Bu parol o'g'irlanganining belgisi, shuning
   * uchun xabar rahbarlardan tashqari akkaunt EGASINING o'ziga ham boradi —
   * u parolini darhol almashtirishi kerak. Sifat xatolari (yuz topilmadi,
   * qorong'i) bu yerga kelmaydi.
   */
  async notifyFaceRejected(input: {
    companyId: string;
    userId: string;
    userName: string;
    phone: string;
    meta?: ClientRequestMeta | null;
    /** Saqlangan hodisa (kadrlar bilan) — rahbar xabardan ochsin. */
    incidentId?: string | null;
    /** Hodisadagi rad etilgan urinishlar soni. */
    attemptCount?: number;
    /** Xavf bahosi (hukm emas) — sarlavha ohangi va sabablar. */
    risk?: { level: 'high' | 'normal'; reasons: string[] };
  }): Promise<void> {
    try {
      const adminIds = new Set(await this.recipients.admins(input.companyId));
      const recipientIds = [...new Set([...adminIds, input.userId])];

      const ip = input.meta?.ipAddress ?? '—';
      const high = input.risk?.level === 'high';
      // Yuqori xavfda ham «begona» deb da'vo qilinmaydi — faqat ehtimol.
      const title = high
        ? 'Yuz tasdiqlanmadi — ehtimol, parol boshqa odamda'
        : 'Yuz tasdiqlanmadi';
      const riskText = (input.risk?.reasons ?? [])
        .map((r) => FACE_RISK_REASON_UZ[r])
        .filter(Boolean)
        .join(' · ');
      const count =
        input.attemptCount && input.attemptCount > 1
          ? ` (${input.attemptCount} marta)`
          : '';
      const body = `${input.userName} (${input.phone}) akkauntiga to‘g‘ri parol bilan kirishga urinildi${count}, lekin yuz tasdiqlanmadi. IP: ${ip}`;
      // Kadrlarni faqat RAHBAR ko'radi — akkaunt egasiga havola berilmaydi.
      const withRisk = riskText ? `${body} · ${riskText}` : body;
      const adminBody = input.incidentId
        ? `${withRisk} · Kadrlarni ko‘rib, xodimning o‘zimi yoki begonami — belgilang.`
        : `${withRisk} · Parolni almashtiring.`;
      const ownerBody = `${body} · Bu siz bo‘lmasangiz, parolni almashtiring.`;
      const attemptUrl = input.incidentId
        ? `/settings?tab=face-login&incident=${input.incidentId}`
        : null;

      await this.notifications.deliver(
        input.companyId,
        recipientIds.map((recipientId) => {
          const admin = adminIds.has(recipientId);
          return {
            recipientId,
            category: NotificationCategory.SYSTEM,
            type: 'security_face_rejected',
            title,
            body: admin ? adminBody : ownerBody,
            data: {
              userId: input.userId,
              phone: input.phone,
              ipAddress: input.meta?.ipAddress ?? null,
              ...(admin && attemptUrl
                ? { incidentId: input.incidentId, url: attemptUrl }
                : {}),
            },
          };
        }),
        [],
        null,
      );
    } catch (err) {
      this.logger.warn(
        `Yuz rad etilgani haqida xabar yuborilmadi: ${err instanceof Error ? err.message : err}`,
      );
    }
  }
}
