import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { DataSource, In, IsNull, Repository } from 'typeorm';
import { NotificationCategory } from '../../../common/enums';
import type { AuthUser } from '../../../common/interfaces/auth.interface';
import {
  AssistantWatch,
  type AssistantWatchKind,
  type AssistantWatchOutcome,
} from '../../../entities/assistant-watch.entity';
import { Order } from '../../../entities/order.entity';
import { NotificationsService } from '../../notifications/notifications.service';
import type { RoutedNotification } from '../../notifications/notification.types';
import { hoursText } from '../health/business-health-rules';
import { ORDER_STAGE_LABEL_UZ } from '../health/stage-labels';
import { WATCH_CHANGES_DAYS, WATCH_REACHES_DAYS } from './assistant-actions';
import { PAID_SQL, REACH_STATUSES, type ReachTarget } from './reminder-rules';

type DueRow = {
  id: string;
  company_id: string;
  user_id: string;
  order_id: string;
  kind: AssistantWatchKind;
  status_snapshot: string;
  /** Kuzatuv boshlanganidan beri (daqiqa) — bazada hisoblanadi. */
  elapsed_min: string;
  order_number: number;
  status: string;
  customer_name: string | null;
  target_status: string | null;
  paid: boolean;
  /** `reaches`: kutilgan bosqich keldi yoki buyurtma bekor qilindi. */
  reached: boolean;
};

/**
 * Buyurtma kuzatuvlari: yaratish (AI amali tasdiqlanganda) va har daqiqada
 * tekshirish. Xabar FAQAT so'ragan odamga — bu uning o'z iltimosi, shuning
 * uchun shaxsiy «kuzatuvchi» darajasi bilan filtrlanmaydi.
 *
 * Har kuzatuv bir marta hal bo'ladi: holat ATOMAR yopiladi
 * (`resolved_at IS NULL` sharti bilan), ya'ni ikki jarayon bir xabarni
 * ikki marta yubormaydi.
 */
@Injectable()
export class AssistantWatchService {
  private readonly logger = new Logger(AssistantWatchService.name);

  constructor(
    @InjectDataSource() private readonly db: DataSource,
    @InjectRepository(AssistantWatch)
    private readonly repo: Repository<AssistantWatch>,
    @InjectRepository(Order) private readonly orderRepo: Repository<Order>,
    private readonly notifications: NotificationsService,
  ) {}

  async create(
    input: {
      orderId: string;
      kind: AssistantWatchKind;
      minutes: number;
      target?: ReachTarget;
    },
    user: AuthUser,
  ): Promise<{ dueAt: Date; id: string }> {
    const order = await this.orderRepo.findOne({
      where: { id: input.orderId, companyId: user.companyId! },
      select: ['id', 'status'],
    });
    if (!order) throw new NotFoundException('Buyurtma topilmadi');
    // Bir xil kuzatuvning yangisi eskisini almashtiradi. «Tayyor bo'lganda» va
    // «yetkazilganda» esa ikki xil savol — ikkalasi ham qoladi (2026-12-24).
    await this.repo.update(
      {
        userId: user.userId,
        orderId: order.id,
        resolvedAt: IsNull(),
        ...(input.kind === 'reaches'
          ? { kind: 'reaches' as const, targetStatus: input.target ?? IsNull() }
          : { kind: In(['stays', 'changes']) }),
      },
      { resolvedAt: new Date(), outcome: 'replaced' },
    );
    const dueAt = new Date(
      Date.now() +
        (input.kind === 'stays'
          ? input.minutes * 60_000
          : (input.kind === 'reaches'
              ? WATCH_REACHES_DAYS
              : WATCH_CHANGES_DAYS) *
            24 *
            3600_000),
    );
    const row = await this.repo.save(
      this.repo.create({
        companyId: user.companyId!,
        userId: user.userId,
        orderId: order.id,
        kind: input.kind,
        // Kuzatuv TASDIQ paytidagi holatdan — taklif va tasdiq orasida o'zgargan bo'lishi mumkin.
        statusSnapshot: order.status,
        targetStatus: input.target ?? null,
        dueAt,
        resolvedAt: null,
        outcome: null,
      }),
    );
    return { dueAt, id: row.id };
  }

  /** Xodimning ochiq buyurtma kuzatuvlari. */
  async listOpen(user: AuthUser): Promise<
    Array<{
      id: string;
      orderId: string;
      orderNumber: number;
      kind: AssistantWatchKind;
      target: ReachTarget | null;
      dueAt: string;
    }>
  > {
    const rows = await this.repo.find({
      where: {
        userId: user.userId,
        companyId: user.companyId!,
        resolvedAt: IsNull(),
      },
      relations: { order: true },
      order: { dueAt: 'ASC' },
      take: 20,
    });
    return rows.map((r) => ({
      id: r.id,
      orderId: r.orderId,
      orderNumber: r.order?.orderNumber ?? 0,
      kind: r.kind,
      target: r.targetStatus as ReachTarget | null,
      dueAt: r.dueAt.toISOString(),
    }));
  }

  /** To'xtatish — faqat o'z ochiq kuzatuvlari. */
  async cancel(ids: string[], user: AuthUser): Promise<number> {
    if (ids.length === 0) return 0;
    const res = await this.repo.update(
      {
        id: In(ids),
        userId: user.userId,
        companyId: user.companyId!,
        resolvedAt: IsNull(),
      },
      { resolvedAt: new Date(), outcome: 'cancelled' },
    );
    return res.affected ?? 0;
  }

  @Cron(CronExpression.EVERY_MINUTE)
  async tick(): Promise<void> {
    try {
      await this.checkDue();
    } catch (err) {
      this.logger.error('Kuzatuvlarni tekshirib bo‘lmadi', err as Error);
    }
  }

  async checkDue(): Promise<void> {
    // `stays`: vaqti keldi. `changes`: holat o'zgardi yoki muddat tugadi.
    const rows: DueRow[] = await this.db.query(
      `SELECT w.id, w.company_id, w.user_id, w.order_id, w.kind, w.status_snapshot, w.target_status,
              ${PAID_SQL} AS paid,
              EXTRACT(EPOCH FROM (now() - w.created_at)) / 60 AS elapsed_min,
              o.order_number, o.status::text AS status,
              c.full_name AS customer_name,
              (o.status::text = 'cancelled'
                OR (w.target_status = 'paid' AND ${PAID_SQL})
                OR COALESCE(($1::jsonb -> w.target_status) @> to_jsonb(o.status::text), false)) AS reached
         FROM assistant_watches w JOIN orders o ON o.id = w.order_id
         LEFT JOIN customers c ON c.id = o.customer_id
        WHERE w.resolved_at IS NULL
          AND (w.due_at <= now()
               OR (w.kind = 'changes' AND o.status::text <> w.status_snapshot)
               -- Bekor qilingan buyurtma kutilgan bosqichga endi yetmaydi — aytiladi.
               OR (w.kind = 'reaches' AND (o.status::text = 'cancelled'
                   OR (w.target_status = 'paid' AND ${PAID_SQL})
                   OR ($1::jsonb -> w.target_status) @> to_jsonb(o.status::text))))
        ORDER BY w.due_at
        LIMIT 200`,
      [JSON.stringify(REACH_STATUSES)],
    );
    for (const row of rows) {
      const changed = row.status !== row.status_snapshot;
      const fire =
        row.kind === 'stays'
          ? !changed
          : row.kind === 'reaches'
            ? row.reached
            : changed;
      const outcome: AssistantWatchOutcome = fire
        ? 'fired'
        : row.kind === 'stays'
          ? 'passed'
          : 'expired';
      if (!(await this.resolve(row.id, outcome))) continue;
      if (fire) await this.notify(row);
    }
  }

  private async resolve(
    id: string,
    outcome: AssistantWatchOutcome,
  ): Promise<boolean> {
    const res = await this.repo
      .createQueryBuilder()
      .update()
      .set({ resolvedAt: () => 'now()', outcome })
      .where('id = :id AND resolved_at IS NULL', { id })
      .execute();
    return (res.affected ?? 0) > 0;
  }

  private async notify(row: DueRow): Promise<void> {
    const n = row.order_number;
    const from =
      ORDER_STAGE_LABEL_UZ[row.status_snapshot] ?? row.status_snapshot;
    const to = ORDER_STAGE_LABEL_UZ[row.status] ?? row.status;
    // Sarlavhada holat gap boshi — bosh harf bilan («Buyurtma #16: Sexga …»).
    const cap = (t: string) => t.charAt(0).toUpperCase() + t.slice(1);
    // `created_at` mintaqasiz ustun: JS'da o'qilsa UTC deb olinib, Toshkentda
    // 5 soat ortiq chiqardi («5 soat o'tib», aslida 6 daqiqa). Shuning uchun
    // farq bazada, sessiya mintaqasida hisoblanadi.
    const minutes = Math.max(1, Math.round(Number(row.elapsed_min) || 0));
    const customer = row.customer_name?.trim() || null;
    const routed: RoutedNotification =
      row.kind === 'stays'
        ? {
            recipientId: row.user_id,
            category: NotificationCategory.ORDER,
            type: 'assistant_watch',
            title: `Buyurtma № ${n} hali ham: ${from}`,
            body: [
              `${hoursOrMinutes(minutes)} o‘tdi, holati o‘zgarmadi`,
              customer ? `Mijoz: ${customer}` : null,
              'Siz so‘ragan kuzatuv',
            ]
              .filter(Boolean)
              .join(' · '),
            data: {
              msg: 'assistant_watch_stays',
              orderId: row.order_id,
              orderNumber: n,
              url: `/orders/${row.order_id}`,
              stage: row.status_snapshot,
              minutes,
              ...(customer ? { customer } : {}),
            },
          }
        : row.target_status === 'paid' && row.paid
          ? {
              recipientId: row.user_id,
              category: NotificationCategory.ORDER,
              type: 'assistant_watch',
              title: `Buyurtma № ${n} to‘liq to‘landi`,
              body: [
                customer ? `Mijoz: ${customer}` : null,
                'Siz so‘ragan kuzatuv',
              ]
                .filter(Boolean)
                .join(' · '),
              data: {
                msg: 'assistant_watch_paid',
                orderId: row.order_id,
                orderNumber: n,
                url: `/orders/${row.order_id}`,
                ...(customer ? { customer } : {}),
              },
            }
          : {
              recipientId: row.user_id,
              category: NotificationCategory.ORDER,
              type: 'assistant_watch',
              title: `Buyurtma № ${n}: ${cap(to)}`,
              body: [
                `Avvalgi holati: ${from}`,
                customer ? `Mijoz: ${customer}` : null,
                'Siz so‘ragan kuzatuv',
              ]
                .filter(Boolean)
                .join(' · '),
              data: {
                msg: 'assistant_watch_changed',
                orderId: row.order_id,
                orderNumber: n,
                url: `/orders/${row.order_id}`,
                stage: row.status_snapshot,
                toStage: row.status,
                ...(customer ? { customer } : {}),
              },
            };
    try {
      await this.notifications.deliver(row.company_id, [routed], [], null);
    } catch (err) {
      // Kuzatuv yopilgan — xabar xatosi qayta urinishga olib kelmasin (takror xabar).
      this.logger.error(`Kuzatuv xabari yuborilmadi (${row.id})`, err as Error);
    }
  }
}

function hoursOrMinutes(minutes: number): string {
  return minutes < 60 ? `${minutes} daqiqa` : hoursText(minutes / 60);
}
