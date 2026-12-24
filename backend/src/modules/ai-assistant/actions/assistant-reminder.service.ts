import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, IsNull, Not, Repository } from 'typeorm';
import {
  isWorkingDate,
  workCalendarOf,
} from '../../../common/settings/work-calendar';
import { businessDateKey } from '../../../common/utils/business-time.util';
import { ROLE_LABELS } from '../tools/role-labels';
import {
  monthDayOf,
  NEXT_DUE_SQL,
  type ReminderRepeat,
} from './reminder-rules';
import { NotificationCategory, UserRole } from '../../../common/enums';
import type { AuthUser } from '../../../common/interfaces/auth.interface';
import { AssistantReminder } from '../../../entities/assistant-reminder.entity';
import { NotificationsService } from '../../notifications/notifications.service';
import {
  AssistantReportService,
  ReportUnavailable,
} from './assistant-report.service';
import { isReportKind, type ReportKind } from './report-rules';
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
  repeat: ReminderRepeat | null;
  /** Hamkasb qo'ygan bo'lsa. */
  author_name: string | null;
  author_role: UserRole | null;
  report: string | null;
  user_role: UserRole;
  attendance_rules: Parameters<typeof workCalendarOf>[0];
};

export type OpenReminder = {
  id: string;
  text: string;
  dueAt: string;
  /** Nimaga qo'yilgan — ro'yxatdan o'sha joy ochiladi. */
  orderId: string | null;
  orderNumber: number | null;
  requestId: string | null;
  repeat: ReminderRepeat | null;
  /** Matn emas, raqam yuboriladi. */
  report: ReportKind | null;
  /** Men hamkasbimga qo'yganman — kimga. */
  forName: string | null;
  /** Menga hamkasbim qo'ygan — kim (tahrir faqat unda, o'chirish — ikkalasida). */
  fromName: string | null;
};

type ReminderWrite = {
  text: string;
  dueAt: Date;
  repeat?: ReminderRepeat | null;
  repeatDay?: number | null;
};

/** Oylik takror langari: aytilgan sana, aytilmasa birinchi vaqtning kuni. */
const repeatColumns = (i: ReminderWrite) =>
  i.repeat === undefined
    ? {}
    : {
        repeat: i.repeat,
        repeatDay:
          i.repeat === 'monthly' ? (i.repeatDay ?? monthDayOf(i.dueAt)) : null,
      };

/**
 * Shaxsiy eslatma (`remind_me`): tasdiqdan keyin yoziladi, har daqiqa
 * vaqti kelganlari yuboriladi. Egallash atomar: bir martaligida `sent_at`
 * to'ladi, takrorida `due_at` SHU so'rovning o'zida keyingi vaqtga suriladi —
 * ikki jarayon bitta eslatmani ikki marta yubormaydi.
 */
@Injectable()
export class AssistantReminderService {
  private readonly logger = new Logger(AssistantReminderService.name);

  constructor(
    @InjectDataSource() private readonly db: DataSource,
    @InjectRepository(AssistantReminder)
    private readonly repo: Repository<AssistantReminder>,
    private readonly notifications: NotificationsService,
    private readonly reports: AssistantReportService,
  ) {}

  async create(
    input: ReminderWrite & {
      orderId?: string | null;
      requestId?: string | null;
      report?: ReportKind | null;
      /** Hamkasbga; bo'sh — o'ziga. */
      forUserId?: string;
    },
    user: AuthUser,
  ): Promise<{ dueAt: Date; id: string }> {
    const row = await this.repo.save(
      this.repo.create({
        companyId: user.companyId!,
        userId: input.forUserId ?? user.userId,
        createdById:
          input.forUserId && input.forUserId !== user.userId
            ? user.userId
            : null,
        text: input.text.slice(0, 300),
        orderId: input.orderId ?? null,
        requestId: input.requestId ?? null,
        report: input.report ?? null,
        ...repeatColumns({ ...input, repeat: input.repeat ?? null }),
        dueAt: input.dueAt,
        sentAt: null,
      }),
    );
    return { dueAt: row.dueAt, id: row.id };
  }

  /** O'z eslatmalari: o'ziga qo'ygani va hamkasbiga qo'ygani. */
  private mine(user: AuthUser) {
    const base = { companyId: user.companyId!, sentAt: IsNull() };
    return [
      { ...base, userId: user.userId, createdById: IsNull() },
      { ...base, createdById: user.userId },
    ];
  }

  /**
   * Ochiq eslatmalar (eng yaqini birinchi): o'zi qo'yganlari va unga
   * hamkasbi qo'ygani (`fromName`).
   */
  async listOpen(user: AuthUser): Promise<OpenReminder[]> {
    const rows = await this.repo.find({
      where: [
        ...this.mine(user),
        {
          companyId: user.companyId!,
          sentAt: IsNull(),
          userId: user.userId,
          createdById: Not(IsNull()),
        },
      ],
      relations: { order: true },
      order: { dueAt: 'ASC' },
      take: 60,
    });
    const names = await this.namesOf(
      rows
        .filter((r) => r.createdById)
        .map((r) => (r.userId === user.userId ? r.createdById! : r.userId)),
    );
    return rows.map((r) => ({
      id: r.id,
      text: r.text,
      dueAt: r.dueAt.toISOString(),
      orderId: r.orderId,
      orderNumber: r.order?.orderNumber ?? null,
      requestId: r.requestId,
      repeat: r.repeat as ReminderRepeat | null,
      report: isReportKind(r.report) ? r.report : null,
      forName:
        r.createdById === user.userId ? (names.get(r.userId) ?? null) : null,
      fromName:
        r.createdById && r.createdById !== user.userId
          ? (names.get(r.createdById) ?? 'Hamkasb')
          : null,
    }));
  }

  private async namesOf(ids: string[]): Promise<Map<string, string>> {
    if (ids.length === 0) return new Map();
    const rows: { id: string; full_name: string }[] = await this.db.query(
      `SELECT id, full_name FROM users WHERE id = ANY($1::uuid[])`,
      [[...new Set(ids)]],
    );
    return new Map(rows.map((r) => [r.id, r.full_name]));
  }

  /**
   * Matn, vaqt va takrorni o'zgartirish — faqat o'zi qo'ygan, hali
   * yuborilmagani (`sent_at IS NULL` yuborish bilan bir vaqtda kelganini ham
   * to'sadi). `repeat` berilmasa takror o'zgarmaydi.
   */
  async update(
    id: string,
    input: ReminderWrite,
    user: AuthUser,
  ): Promise<number> {
    const row = await this.repo.findOne({
      where: this.mine(user).map((w) => ({ ...w, id })),
      select: ['id', 'repeat', 'dueAt', 'repeatDay'],
    });
    if (!row) return 0;
    const repeat =
      input.repeat === undefined
        ? (row.repeat as ReminderRepeat | null)
        : input.repeat;
    // Faqat matn yoki soat o'zgarsa «31-sana» langari 28 ga aylanib qolmasin.
    const sameDay = monthDayOf(input.dueAt) === monthDayOf(row.dueAt);
    const res = await this.repo.update(
      { id, companyId: user.companyId!, sentAt: IsNull() },
      {
        text: input.text,
        dueAt: input.dueAt,
        ...repeatColumns({
          ...input,
          repeat,
          repeatDay:
            input.repeatDay ??
            (sameDay && row.repeat === 'monthly' ? row.repeatDay : null),
        }),
      },
    );
    return res.affected ?? 0;
  }

  /**
   * O'chirish — o'zi qo'ygani yoki O'ZIGA qo'yilgani. Oluvchi ham to'xtata
   * oladi: aks holda hamkasbining «har kuni» eslatmasi har kuni kelaverardi
   * va uni to'xtatish yo'li bo'lmasdi. Matnini esa faqat muallif o'zgartiradi.
   */
  async cancel(ids: string[], user: AuthUser): Promise<number> {
    if (ids.length === 0) return 0;
    const open = {
      id: In(ids),
      companyId: user.companyId!,
      sentAt: IsNull(),
    };
    let n = 0;
    for (const whose of [
      { userId: user.userId },
      { createdById: user.userId },
    ]) {
      n += (await this.repo.delete({ ...open, ...whose })).affected ?? 0;
    }
    return n;
  }

  /**
   * «Yana eslat» — kelgan eslatmaning nusxasi (bir martalik, buyurtma va
   * murojaati bilan). Faqat O'ZIGA kelgani; `null` — topilmadi.
   */
  async copyOf(
    id: string,
    user: AuthUser,
  ): Promise<Pick<
    AssistantReminder,
    'text' | 'orderId' | 'requestId' | 'report'
  > | null> {
    return this.repo.findOne({
      where: { id, userId: user.userId, companyId: user.companyId! },
      select: ['id', 'text', 'orderId', 'requestId', 'report'],
    });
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
          SET sent_at = CASE WHEN r.repeat IS NULL THEN now() END,
              due_at = CASE WHEN r.repeat IS NULL THEN r.due_at ELSE ${NEXT_DUE_SQL} END
        WHERE r.id IN (
          SELECT q.id FROM assistant_reminders q
           WHERE q.sent_at IS NULL AND q.due_at <= now()
             -- Ishdan ketgan odamning «har kuni» eslatmasi to'xtaydi; u hamkasbiga
             -- qo'ygan takror ham: uni oluvchi o'zi o'chira olmaydi.
             AND EXISTS (SELECT 1 FROM users u WHERE u.id = q.user_id AND u.is_active)
             AND (q.repeat IS NULL OR q.created_by_id IS NULL
                  OR EXISTS (SELECT 1 FROM users u WHERE u.id = q.created_by_id AND u.is_active))
           ORDER BY q.due_at
           LIMIT 200
           FOR UPDATE SKIP LOCKED)
      RETURNING r.id, r.company_id, r.user_id, r.text, r.order_id, r.request_id, r.repeat, r.report,
        (SELECT u.role FROM users u WHERE u.id = r.user_id) AS user_role,
        (SELECT u.full_name FROM users u WHERE u.id = r.created_by_id) AS author_name,
        (SELECT u.role FROM users u WHERE u.id = r.created_by_id) AS author_role,
        (SELECT c.attendance_rules FROM companies c WHERE c.id = r.company_id) AS attendance_rules,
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
    for (const row of rows) {
      // «Har ish kuni»: dam olish va bayramda navbat suriladi, xabar yo'q.
      if (
        row.repeat === 'workdays' &&
        !isWorkingDate(
          workCalendarOf(row.attendance_rules),
          businessDateKey(new Date()),
        )
      ) {
        continue;
      }
      await this.notify(row);
    }
  }

  /**
   * Raqamli xabar: raqam SHU paytda olinadi. Huquqi endi yo'q yoki ma'lumot
   * yo'q bo'lsa (davomat o'chirilgan) — jim: har kuni «ma'lumot yo'q» shovqin.
   */
  private async notifyReport(row: DueRow, kind: ReportKind): Promise<void> {
    try {
      const r = await this.reports.build(kind, {
        sub: row.user_id,
        userId: row.user_id,
        companyId: row.company_id,
        role: row.user_role,
        fullName: '',
      });
      await this.notifications.deliver(
        row.company_id,
        [
          {
            recipientId: row.user_id,
            category: NotificationCategory.SYSTEM,
            type: 'assistant_reminder',
            title: r.title,
            body: r.body,
            data: {
              msg: `assistant_report_${kind}`,
              ...r.data,
              // `reminderId` yo'q: hisobotni «yana eslat» ning ma'nosi yo'q.
              url: r.url,
              ...(row.repeat ? { alertKind: 'reminder', alertId: row.id } : {}),
            },
          },
        ],
        [],
        null,
      );
    } catch (err) {
      if (err instanceof ReportUnavailable) return;
      this.logger.error(`Hisobot yuborilmadi (${row.id})`, err as Error);
    }
  }

  private async notify(row: DueRow): Promise<void> {
    if (isReportKind(row.report)) return this.notifyReport(row, row.report);
    const n = row.order_number;
    const by = row.author_name
      ? `${row.author_role ? `${ROLE_LABELS[row.author_role] ?? ''} ` : ''}${row.author_name} qo‘ygan eslatma`.trim()
      : 'Siz qo‘ygan eslatma';
    const routed: RoutedNotification = {
      recipientId: row.user_id,
      category: NotificationCategory.SYSTEM,
      type: 'assistant_reminder',
      title: `Eslatma: ${row.text}`,
      body: row.request_id
        ? `Murojaat${row.customer ? ` · Mijoz: ${row.customer}` : ''} · ${by}`
        : n
          ? `Buyurtma № ${n} · ${by}`
          : by,
      data: {
        msg: row.author_name ? 'assistant_reminder_from' : 'assistant_reminder',
        text: row.text,
        reminderId: row.id,
        ...(row.author_name
          ? { actorName: row.author_name, actorRole: row.author_role }
          : {}),
        // Takrorni xabarning o'zidan to'xtatish.
        ...(row.repeat ? { alertKind: 'reminder', alertId: row.id } : {}),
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
