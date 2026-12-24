import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { AuthUser } from '../../../common/interfaces/auth.interface';
import { AssistantMetricWatchService } from './assistant-metric-watch.service';
import {
  cleanText,
  REMIND_MAX_DAYS,
  REMIND_MIN_MINUTES,
} from './assistant-actions';
import {
  AssistantReminderService,
  type OpenReminder,
} from './assistant-reminder.service';
import { isReportKind } from './report-rules';
import type { ReachTarget, ReminderRepeat } from './reminder-rules';
import { AssistantWatchService } from './assistant-watch.service';
import type { MetricDirection, MetricKey } from './metric-watch-rules';

/** Bir xodimda ko'pi bilan shuncha ochiq eslatma + kuzatuv (shovqin bo'lmasin). */
export const ALERTS_MAX_OPEN = 20;

export const ALERT_KINDS = ['reminder', 'order_watch', 'metric_watch'] as const;
export type AlertKind = (typeof ALERT_KINDS)[number];

export type AssistantAlertItem =
  | ({ kind: 'reminder' } & OpenReminder)
  | {
      kind: 'order_watch';
      id: string;
      orderId: string;
      orderNumber: number;
      watchKind: 'stays' | 'changes' | 'reaches';
      target: ReachTarget | null;
      dueAt: string;
    }
  | {
      kind: 'metric_watch';
      id: string;
      metric: MetricKey;
      direction: MetricDirection;
      threshold: number;
      checkMinute: number | null;
      daily: boolean;
      startsOn: string;
      endsOn: string;
    };

export function alertsLimitReason(open: number): string | null {
  return open >= ALERTS_MAX_OPEN
    ? `Sizda ${open} ta ochiq eslatma va kuzatuv bor (ko‘pi bilan ${ALERTS_MAX_OPEN}) — avval keraksizlarini o‘chiring («Eslatmalar» ro‘yxatida yoki «eslatmani bekor qil»)`
    : null;
}

export type ReminderInput = {
  text: string;
  dueAt: string;
  /** `null` — bir marta; berilmasa tahrirda o'zgarmaydi. */
  repeat?: ReminderRepeat | null;
};

export function checkReminder(
  input: ReminderInput,
  now = new Date(),
): { text: string; dueAt: Date; repeat?: ReminderRepeat | null } {
  const text = cleanText(input.text, 300);
  if (!text) throw new BadRequestException('Eslatma matnini yozing');
  const dueAt = new Date(input.dueAt);
  const ahead = dueAt.getTime() - now.getTime();
  if (Number.isNaN(ahead)) throw new BadRequestException('Vaqt noto‘g‘ri');
  if (ahead < REMIND_MIN_MINUTES * 60_000) {
    throw new BadRequestException('Vaqt o‘tib ketgan, keyingi vaqtni tanlang');
  }
  if (ahead > REMIND_MAX_DAYS * 86_400_000) {
    throw new BadRequestException(
      `Eslatma ko‘pi bilan ${REMIND_MAX_DAYS} kun oldinga qo‘yiladi`,
    );
  }
  return {
    text,
    dueAt,
    ...(input.repeat !== undefined ? { repeat: input.repeat } : {}),
  };
}

/**
 * Xodimning AI orqali qo'ygan eslatma va kuzatuvlari — BITTA ro'yxat
 * (ChatGPT «Tasks» naqshi): ko'rish va bir bosishda o'chirish. Har amal
 * faqat O'ZINIKI (servislar `user_id` + `company_id` bilan cheklaydi).
 */
@Injectable()
export class AssistantAlertsService {
  constructor(
    private readonly reminders: AssistantReminderService,
    private readonly orderWatches: AssistantWatchService,
    private readonly metricWatches: AssistantMetricWatchService,
  ) {}

  async list(user: AuthUser): Promise<AssistantAlertItem[]> {
    const [rem, orders, metrics] = await Promise.all([
      this.reminders.listOpen(user),
      this.orderWatches.listOpen(user),
      this.metricWatches.listOpen(user),
    ]);
    return [
      ...rem.map((r) => ({ kind: 'reminder' as const, ...r })),
      ...orders.map((w) => ({
        kind: 'order_watch' as const,
        id: w.id,
        orderId: w.orderId,
        orderNumber: w.orderNumber,
        watchKind: w.kind,
        target: w.target,
        dueAt: w.dueAt,
      })),
      ...metrics.map((m) => ({ kind: 'metric_watch' as const, ...m })),
    ];
  }

  async countOpen(user: AuthUser): Promise<number> {
    // Hamkasbi qo'ygani odamning o'z chegarasini egallamaydi.
    return (await this.list(user)).filter(
      (a) => !(a.kind === 'reminder' && a.fromName),
    ).length;
  }

  /** Limitdan oshsa — tushunarli xato (tasdiq paytida ham tekshiriladi). */
  async assertCanAdd(user: AuthUser): Promise<void> {
    const reason = alertsLimitReason(await this.countOpen(user));
    if (reason) throw new BadRequestException(reason);
  }

  /** Ro'yxatdan qo'yilgan eslatma — chatdagi bilan bir xil chegaralar. */
  async addReminder(input: ReminderInput, user: AuthUser): Promise<void> {
    const clean = checkReminder(input);
    await this.assertCanAdd(user);
    await this.reminders.create(clean, user);
  }

  /** «1 soatdan keyin yana eslat» — kelgan xabarning tugmasi. */
  async snooze(id: string, minutes: number, user: AuthUser): Promise<string> {
    const row = await this.reminders.copyOf(id, user);
    if (!row) throw new NotFoundException('Eslatma topilmadi');
    await this.assertCanAdd(user);
    const dueAt = new Date(Date.now() + minutes * 60_000);
    await this.reminders.create(
      {
        text: row.text,
        dueAt,
        orderId: row.orderId,
        requestId: row.requestId,
        report: isReportKind(row.report) ? row.report : null,
      },
      user,
    );
    return dueAt.toISOString();
  }

  async updateReminder(
    id: string,
    input: ReminderInput,
    user: AuthUser,
  ): Promise<void> {
    if ((await this.reminders.update(id, checkReminder(input), user)) === 0) {
      throw new NotFoundException(
        'Eslatma topilmadi (allaqachon yuborilgan yoki uni hamkasbingiz qo‘ygan)',
      );
    }
  }

  async remove(kind: AlertKind, id: string, user: AuthUser): Promise<void> {
    const removed =
      kind === 'reminder'
        ? await this.reminders.cancel([id], user)
        : kind === 'order_watch'
          ? await this.orderWatches.cancel([id], user)
          : await this.metricWatches.stop([id], user);
    if (removed === 0) {
      throw new NotFoundException(
        'Eslatma yoki kuzatuv topilmadi (allaqachon tugagan bo‘lishi mumkin)',
      );
    }
  }
}
