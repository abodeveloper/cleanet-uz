import { formatRemaining } from '@/modules/notifications/lib/notification-format';

/**
 * AI yordamchi taklif qilgan amal — TASDIQ KARTASI (web va mobil ulashadi).
 *
 * Amal javob kelganda bajarilmaydi: server imzolangan taklif (`token`)
 * qaytaradi, foydalanuvchi «Bajarish» ni bosgandagina
 * `/ai/assistant/actions/confirm` uni ODDIY servis orqali bajaradi
 * (ekrandagi bilan bir xil huquq va jurnal). Matn shu yerda — UI faqat
 * uslub qo‘yadi, aks holda web va mobil kartasi boshqacha gapirardi.
 */
export type AssistantActionProposal =
  | {
      token: string;
      type: 'mark_urgent';
      params: { orderId: string; orderNumber: number; reason: string };
      expiresAt: string;
    }
  | {
      token: string;
      type: 'schedule_call';
      params: {
        customers: Array<{ id: string; name: string }>;
        scheduledAt: string;
        note: string;
      };
      expiresAt: string;
    }
  | {
      token: string;
      type: 'watch_order';
      params: {
        orderId: string;
        orderNumber: number;
        kind: 'stays' | 'changes';
        minutes: number;
        /** So'ralgan muddat chegaradan tashqarida bo'lsa — asl qiymat. */
        requestedMinutes?: number;
        stage: string;
      };
      expiresAt: string;
    }
  | {
      token: string;
      type: 'assign_driver';
      params: {
        orderId: string;
        orderNumber: number;
        driverId: string;
        driverName: string;
      };
      expiresAt: string;
    }
  | {
      token: string;
      type: 'add_order_note';
      params: { orderId: string; orderNumber: number; note: string };
      expiresAt: string;
    }
  | {
      token: string;
      type: 'remind_me';
      params: { text: string; dueAt: string; orderId?: string; orderNumber?: number };
      expiresAt: string;
    }
  | {
      token: string;
      type: 'message_staff';
      params: {
        staffId: string;
        staffName: string;
        text: string;
        orderId?: string;
        orderNumber?: number;
      };
      expiresAt: string;
    };

/** «Holati o'zgarsa» kuzatuvi shuncha kun davom etadi (backend bilan bir xil). */
export const WATCH_CHANGES_DAYS = 7;

export type AssistantActionResult =
  | { ok: true; type: 'mark_urgent'; orderNumber: number }
  | { ok: true; type: 'schedule_call'; scheduled: number; skipped: number }
  | {
      ok: true;
      type: 'watch_order';
      orderNumber: number;
      kind: 'stays' | 'changes';
      dueAt: string;
    }
  | {
      ok: true;
      type: 'assign_driver';
      orderNumber: number;
      driverName: string;
    }
  | { ok: true; type: 'add_order_note'; orderNumber: number }
  | { ok: true; type: 'remind_me'; dueAt: string }
  | { ok: true; type: 'message_staff'; staffName: string };

export type AssistantActionState = 'pending' | 'running' | 'done' | 'cancelled' | 'failed';

/** Suhbat tarixida saqlanadigan karta — holati bilan. */
export type AssistantActionCard = AssistantActionProposal & {
  state?: AssistantActionState;
  /** Natija yoki xato matni (bajarilgandan keyin). */
  note?: string;
};

type T = (key: string, params?: Record<string, string | number>) => string;

/** Kartada ko‘rsatiladigan ismlar soni; qolgani «va yana N ta». */
const NAMES_SHOWN = 5;

export function actionCardText(
  a: AssistantActionProposal,
  t: T,
  formatDateTime: (iso: string) => string,
): { title: string; lines: string[] } {
  if (a.type === 'mark_urgent') {
    return {
      title: t('assistant.actions.markUrgent.title', { n: a.params.orderNumber }),
      lines: [t('assistant.actions.markUrgent.reason', { reason: a.params.reason })],
    };
  }
  if (a.type === 'watch_order') {
    const p = a.params;
    const duration = formatRemaining(p.minutes, t);
    return {
      title:
        p.kind === 'changes'
          ? t('assistant.actions.watchOrder.titleChanges', { n: p.orderNumber })
          : t('assistant.actions.watchOrder.titleStays', { n: p.orderNumber, duration }),
      lines: [
        t('assistant.actions.watchOrder.stage', { stage: t(`orderStatus.${p.stage}`) }),
        p.kind === 'changes'
          ? t('assistant.actions.watchOrder.changesFor', { days: WATCH_CHANGES_DAYS })
          : null,
        p.requestedMinutes ? t('assistant.actions.watchOrder.clamped', { duration }) : null,
        t('assistant.actions.watchOrder.onlyYou'),
      ].filter((x): x is string => Boolean(x)),
    };
  }
  if (a.type === 'assign_driver') {
    return {
      title: t('assistant.actions.assignDriver.title', { n: a.params.orderNumber }),
      lines: [t('assistant.actions.assignDriver.driver', { name: a.params.driverName })],
    };
  }
  if (a.type === 'add_order_note') {
    return {
      title: t('assistant.actions.addOrderNote.title', { n: a.params.orderNumber }),
      lines: [`«${a.params.note}»`, t('assistant.actions.addOrderNote.keeps')],
    };
  }
  if (a.type === 'remind_me') {
    return {
      title: t('assistant.actions.remindMe.title', { when: formatDateTime(a.params.dueAt) }),
      lines: [
        `«${a.params.text}»`,
        a.params.orderNumber
          ? t('assistant.actions.remindMe.order', { n: a.params.orderNumber })
          : null,
        t('assistant.actions.remindMe.onlyYou'),
      ].filter((x): x is string => Boolean(x)),
    };
  }
  if (a.type === 'message_staff') {
    return {
      title: t('assistant.actions.messageStaff.title', { name: a.params.staffName }),
      lines: [
        `«${a.params.text}»`,
        a.params.orderNumber
          ? t('assistant.actions.remindMe.order', { n: a.params.orderNumber })
          : null,
      ].filter((x): x is string => Boolean(x)),
    };
  }
  const names = a.params.customers.map((c) => c.name);
  const rest = names.length - NAMES_SHOWN;
  return {
    title: t('assistant.actions.scheduleCall.title', { count: names.length }),
    lines: [
      names.slice(0, NAMES_SHOWN).join(', ') +
        (rest > 0 ? ` ${t('assistant.actions.andMore', { count: rest })}` : ''),
      t('assistant.actions.scheduleCall.when', { when: formatDateTime(a.params.scheduledAt) }),
      t('assistant.actions.scheduleCall.note', { note: a.params.note }),
    ],
  };
}

export function actionResultText(
  r: AssistantActionResult,
  t: T,
  formatDateTime: (iso: string) => string = (iso) => iso,
): string {
  if (r.type === 'mark_urgent') {
    return t('assistant.actions.markUrgent.done', { n: r.orderNumber });
  }
  if (r.type === 'watch_order') {
    return r.kind === 'changes'
      ? t('assistant.actions.watchOrder.doneChanges', { n: r.orderNumber })
      : t('assistant.actions.watchOrder.doneStays', {
          n: r.orderNumber,
          when: formatDateTime(r.dueAt),
        });
  }
  if (r.type === 'assign_driver') {
    return t('assistant.actions.assignDriver.done', {
      n: r.orderNumber,
      name: r.driverName,
    });
  }
  if (r.type === 'add_order_note') {
    return t('assistant.actions.addOrderNote.done', { n: r.orderNumber });
  }
  if (r.type === 'remind_me') {
    return t('assistant.actions.remindMe.done', { when: formatDateTime(r.dueAt) });
  }
  if (r.type === 'message_staff') {
    return t('assistant.actions.messageStaff.done', { name: r.staffName });
  }
  const done = t('assistant.actions.scheduleCall.done', { count: r.scheduled });
  return r.skipped > 0
    ? `${done} ${t('assistant.actions.scheduleCall.skipped', { count: r.skipped })}`
    : done;
}

/** Muddati o‘tgan karta bosilmaydi — server baribir rad etadi. */
export function isActionExpired(a: AssistantActionProposal, now = Date.now()): boolean {
  return new Date(a.expiresAt).getTime() <= now;
}
