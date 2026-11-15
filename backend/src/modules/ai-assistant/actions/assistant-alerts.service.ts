import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import type { AuthUser } from '../../../common/interfaces/auth.interface';
import { AssistantMetricWatchService } from './assistant-metric-watch.service';
import { AssistantReminderService } from './assistant-reminder.service';
import { AssistantWatchService } from './assistant-watch.service';
import type { MetricDirection, MetricKey } from './metric-watch-rules';

/** Bir xodimda ko'pi bilan shuncha ochiq eslatma + kuzatuv (shovqin bo'lmasin). */
export const ALERTS_MAX_OPEN = 20;

export const ALERT_KINDS = ['reminder', 'order_watch', 'metric_watch'] as const;
export type AlertKind = (typeof ALERT_KINDS)[number];

export type AssistantAlertItem =
  | { kind: 'reminder'; id: string; text: string; dueAt: string }
  | {
      kind: 'order_watch';
      id: string;
      orderNumber: number;
      watchKind: 'stays' | 'changes';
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
        orderNumber: w.orderNumber,
        watchKind: w.kind,
        dueAt: w.dueAt,
      })),
      ...metrics.map((m) => ({ kind: 'metric_watch' as const, ...m })),
    ];
  }

  async countOpen(user: AuthUser): Promise<number> {
    return (await this.list(user)).length;
  }

  /** Limitdan oshsa — tushunarli xato (tasdiq paytida ham tekshiriladi). */
  async assertCanAdd(user: AuthUser): Promise<void> {
    const reason = alertsLimitReason(await this.countOpen(user));
    if (reason) throw new BadRequestException(reason);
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
