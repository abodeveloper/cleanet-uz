import { dayText, metricCondition, minuteText, type MetricKey } from './actions';

/**
 * Xodimning AI orqali qo'ygan eslatma va kuzatuvlari (backend
 * `assistant-alerts.service.ts` bilan bir shakl) va ularning matni — web va
 * mobil uchun bitta. UI import qilinmaydi.
 */
export const ALERTS_MAX_OPEN = 20;

/** Backend `ALERT_KINDS` bilan bir xil. */
export type AlertKind = 'reminder' | 'order_watch' | 'metric_watch';

/** Backend `REMINDER_REPEATS` bilan bir xil. */
export const REMINDER_REPEATS = ['daily', 'workdays', 'weekly', 'monthly'] as const;
export type ReminderRepeat = (typeof REMINDER_REPEATS)[number];

/** Backend `ReachTarget`: kuzatuv kutayotgan bosqich. */
export type ReachTarget =
  | 'pending_intake'
  | 'washed'
  | 'packaged'
  | 'out_for_delivery'
  | 'completed'
  | 'paid';

/** Backend `REPORT_KINDS`: matn emas, raqam yuboriladi. */
export type ReportKind =
  | 'day_result'
  | 'yesterday_result'
  | 'week_result'
  | 'month_result'
  | 'plan_today'
  | 'plan_tomorrow'
  | 'late_orders'
  | 'debtors'
  | 'staff_cash'
  | 'attendance'
  | 'requests'
  | 'approvals'
  | 'ready_orders'
  | 'my_tasks'
  | 'my_pay';

export type AssistantAlert =
  | {
      kind: 'reminder';
      id: string;
      text: string;
      dueAt: string;
      orderId: string | null;
      orderNumber: number | null;
      requestId: string | null;
      repeat?: ReminderRepeat | null;
      report?: ReportKind | null;
      /** Men hamkasbimga qo'yganman — kimga. */
      forName?: string | null;
      /** Menga hamkasbim qo'ygan: tahrir faqat unda. */
      fromName?: string | null;
    }
  | {
      kind: 'order_watch';
      id: string;
      orderId: string;
      orderNumber: number;
      watchKind: 'stays' | 'changes' | 'reaches';
      target?: ReachTarget | null;
      dueAt: string;
    }
  | {
      kind: 'metric_watch';
      id: string;
      metric: MetricKey;
      direction: 'below' | 'above';
      threshold: number;
      checkMinute: number | null;
      daily: boolean;
      startsOn: string;
      endsOn: string;
    };

type T = (key: string, params?: Record<string, string | number>) => string;

/** Ro'yxat qatori: nima (sarlavha) va qachon / qachongacha (izoh). */
export function alertText(
  a: AssistantAlert,
  t: T,
  formatDateTime: (iso: string) => string,
): { title: string; detail: string } {
  if (a.kind === 'reminder') {
    const at = formatDateTime(a.dueAt);
    const when = a.repeat
      ? t('assistant.alerts.repeatNext', {
          // Gap o'rtasida — kichik harf («Ertaga 18:00, har kuni»).
          repeat: t(`assistant.alerts.repeat.${a.repeat}`).toLocaleLowerCase(),
          when: at,
        })
      : at;
    const about = a.requestId
      ? t('assistant.alerts.reminderRequest', { when })
      : a.orderNumber
        ? t('assistant.alerts.reminderOrder', { when, n: a.orderNumber })
        : when;
    const who = a.forName
      ? t('assistant.alerts.forWho', { name: a.forName })
      : a.fromName
        ? t('assistant.alerts.fromWho', { name: a.fromName })
        : null;
    const title = a.report
      ? t('assistant.alerts.reportRow', {
          name: t(`assistant.alerts.report.${a.report}`).toLocaleLowerCase(),
        })
      : a.text;
    return { title, detail: who ? `${about}, ${who}` : about };
  }
  if (a.kind === 'order_watch') {
    if (a.watchKind === 'reaches' && a.target) {
      return {
        title: t(`assistant.alerts.reach.${a.target}`, { n: a.orderNumber }),
        detail: t('assistant.alerts.orderUntil', { until: formatDateTime(a.dueAt) }),
      };
    }
    return a.watchKind === 'changes'
      ? {
          title: t('assistant.alerts.orderChanges', { n: a.orderNumber }),
          detail: t('assistant.alerts.orderUntil', { until: formatDateTime(a.dueAt) }),
        }
      : {
          title: t('assistant.alerts.orderStays', { n: a.orderNumber }),
          detail: t('assistant.alerts.orderCheckAt', { when: formatDateTime(a.dueAt) }),
        };
  }
  const time = a.checkMinute == null ? null : minuteText(a.checkMinute);
  const detail = a.daily
    ? t(time ? 'assistant.alerts.metricDailyAt' : 'assistant.alerts.metricDailyLive', {
        time: time ?? '',
        until: dayText(a.endsOn),
      })
    : t(time ? 'assistant.alerts.metricOnceAt' : 'assistant.alerts.metricOnceLive', {
        time: time ?? '',
        day: dayText(a.startsOn),
      });
  return { title: metricCondition(a, t), detail };
}

/** Eslatma yoki kuzatuv nimaga qo'yilgan bo'lsa — o'sha sahifa. */
export function alertHref(a: AssistantAlert): string | null {
  if (a.kind === 'metric_watch') return null;
  if (a.kind === 'reminder' && a.requestId) return `/order-requests?id=${a.requestId}`;
  return a.orderId ? `/orders/${a.orderId}` : null;
}

/** Eng yaqin ish birinchi: eslatma va bir martalik tekshiruv vaqti bo'yicha. */
export function sortAlerts(list: AssistantAlert[]): AssistantAlert[] {
  const at = (a: AssistantAlert) =>
    a.kind === 'metric_watch'
      ? new Date(`${a.daily ? a.endsOn : a.startsOn}T23:59:00+05:00`).getTime()
      : new Date(a.dueAt).getTime();
  return [...list].sort((x, y) => at(x) - at(y));
}
