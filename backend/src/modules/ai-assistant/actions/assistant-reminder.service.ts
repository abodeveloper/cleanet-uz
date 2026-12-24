import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, IsNull, Repository } from 'typeorm';
import { NotificationCategory } from '../../../common/enums';
import type { AuthUser } from '../../../common/interfaces/auth.interface';
import { AssistantReminder } from '../../../entities/assistant-reminder.entity';
import { NotificationsService } from '../../notifications/notifications.service';
import type { RoutedNotification } from '../../notifications/notification.types';

type DueRow = {
  id: string;
  company_id: string;
  user_id: string;
  text: string;
  order_id: string | null;
  order_number: number | null;
  request_id: string | null;
  customer: string | null;
};

export type OpenReminder = {
  id: string;
  text: string;
  dueAt: string;
  /** Nimaga qo'yilgan — ro'yxatdan o'sha joy ochiladi. */
  orderId: string | null;
  orderNumber: number | null;
  requestId: string | null;
};

/**
 * Shaxsiy eslatma (`remind_me`): tasdiqdan keyin yoziladi, har daqiqa
 * vaqti kelganlari yuboriladi. Har eslatma BIR MARTA — `sent_at` atomar
 * to'ldiriladi (`sent_at IS NULL` sharti), ya'ni ikki jarayon bitta
 * eslatmani ikki marta yubormaydi.
 */
@Injectable()
export class AssistantReminderService {
  private readonly logger = new Logger(AssistantReminderService.name);

  constructor(
    @InjectDataSource() private readonly db: DataSource,
    @InjectRepository(AssistantReminder)
    private readonly repo: Repository<AssistantReminder>,
    private readonly notifications: NotificationsService,
  ) {}

  async create(
    input: { text: string; dueAt: Date; orderId?: string | null },
    user: AuthUser,
  ): Promise<{ dueAt: Date; id: string }> {
    const row = await this.repo.save(
      this.repo.create({
        companyId: user.companyId!,
        userId: user.userId,
        text: input.text.slice(0, 300),
        orderId: input.orderId ?? null,
        dueAt: input.dueAt,
        sentAt: null,
      }),
    );
    return { dueAt: row.dueAt, id: row.id };
  }

  /** Xodimning hali yuborilmagan eslatmalari (eng yaqini birinchi). */
  async listOpen(user: AuthUser): Promise<OpenReminder[]> {
    const rows = await this.repo.find({
      where: {
        userId: user.userId,
        companyId: user.companyId!,
        sentAt: IsNull(),
      },
      relations: { order: true },
      order: { dueAt: 'ASC' },
      take: 20,
    });
    return rows.map((r) => ({
      id: r.id,
      text: r.text,
      dueAt: r.dueAt.toISOString(),
      orderId: r.orderId,
      orderNumber: r.order?.orderNumber ?? null,
      requestId: r.requestId,
    }));
  }

  /**
   * Matn va vaqtni o'zgartirish — faqat o'z, hali yuborilmagan eslatmasi
   * (`sent_at IS NULL` sharti yuborish bilan bir vaqtda kelganini ham to'sadi).
   */
  async update(
    id: string,
    input: { text: string; dueAt: Date },
    user: AuthUser,
  ): Promise<number> {
    const res = await this.repo.update(
      {
        id,
        userId: user.userId,
        companyId: user.companyId!,
        sentAt: IsNull(),
      },
      { text: input.text, dueAt: input.dueAt },
    );
    return res.affected ?? 0;
  }

  /** Bekor qilish — faqat o'z, hali yuborilmagan eslatmalari. */
  async cancel(ids: string[], user: AuthUser): Promise<number> {
    if (ids.length === 0) return 0;
    const res = await this.repo.delete({
      id: In(ids),
      userId: user.userId,
      companyId: user.companyId!,
      sentAt: IsNull(),
    });
    return res.affected ?? 0;
  }

  @Cron(CronExpression.EVERY_MINUTE)
  async tick(): Promise<void> {
    try {
      await this.sendDue();
    } catch (err) {
      this.logger.error('Eslatmalarni yuborib bo‘lmadi', err as Error);
    }
  }

  async sendDue(): Promise<void> {
    // Egallash va o'qish BITTA so'rovda: boshqa jarayon egallaganini olmaymiz.
    const raw: unknown = await this.db.query(
      `UPDATE assistant_reminders r
          SET sent_at = now()
        WHERE r.id IN (
          SELECT id FROM assistant_reminders
           WHERE sent_at IS NULL AND due_at <= now()
           ORDER BY due_at
           LIMIT 200
           FOR UPDATE SKIP LOCKED)
      RETURNING r.id, r.company_id, r.user_id, r.text, r.order_id, r.request_id,
        (SELECT o.order_number FROM orders o WHERE o.id = r.order_id) AS order_number,
        (SELECT COALESCE(c.full_name, q.customer_name, q.customer_phone, q.instagram_username)
           FROM customer_order_requests q LEFT JOIN customers c ON c.id = q.customer_id
          WHERE q.id = r.request_id) AS customer`,
    );
    // Postgres'da TypeORM `UPDATE … RETURNING` ni `[qatorlar, soni]` qilib
    // qaytaradi (SELECT kabi faqat qatorlar emas).
    const rows = (
      Array.isArray(raw) && Array.isArray(raw[0]) ? raw[0] : raw
    ) as DueRow[];
    for (const row of rows) await this.notify(row);
  }

  private async notify(row: DueRow): Promise<void> {
    const n = row.order_number;
    const routed: RoutedNotification = {
      recipientId: row.user_id,
      category: NotificationCategory.SYSTEM,
      type: 'assistant_reminder',
      title: `Eslatma: ${row.text}`,
      body: row.request_id
        ? `Murojaat${row.customer ? ` · Mijoz: ${row.customer}` : ''} · Siz qo‘ygan eslatma`
        : n
          ? `Buyurtma № ${n} · Siz qo‘ygan eslatma`
          : 'Siz qo‘ygan eslatma',
      data: {
        msg: 'assistant_reminder',
        text: row.text,
        ...(row.request_id
          ? {
              requestId: row.request_id,
              url: `/order-requests?id=${row.request_id}`,
              ...(row.customer ? { customerName: row.customer } : {}),
            }
          : {}),
        ...(row.order_id && n && !row.request_id
          ? {
              orderId: row.order_id,
              orderNumber: n,
              url: `/orders/${row.order_id}`,
            }
          : {}),
      },
    };
    try {
      await this.notifications.deliver(row.company_id, [routed], [], null);
    } catch (err) {
      // Eslatma belgilangan — xabar xatosi takror yuborishga olib kelmasin.
      this.logger.error(`Eslatma yuborilmadi (${row.id})`, err as Error);
    }
  }
}
