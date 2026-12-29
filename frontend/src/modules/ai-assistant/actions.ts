import { formatPhoneDisplay } from '@/lib/phone';
import {
  describeTimeWindow,
  type TimeWindowKind,
} from '@/modules/orders/utils/time-window';
import type { ReachTarget, ReminderRepeat, ReportKind } from './alerts';
import { formatNumber } from '@/lib/number-format';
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
/** Backend `OrderLeg`: ish qaysi bosqichga tegishli. */
export type OrderLeg = 'pickup' | 'delivery' | 'visit';
type AgreedWindow = { at: string; end: string | null; kind: TimeWindowKind };

export type AssistantActionProposal =
  | {
      token: string;
      type: 'record_expense';
      params: {
        jti: string;
        amount: number;
        category: string;
        note: string;
        pocket: boolean;
        /** Kassir yozdi — kassadan darhol; aks holda kassir «Pul berildi» ni kutadi. */
        holds: boolean;
      };
      expiresAt: string;
    }
  | {
      token: string;
      type: 'receive_debt';
      params: {
        jti: string;
        customerId: string;
        customerName: string;
        amount: number;
        method: 'cash' | 'click';
        debt: number;
        /** Mijoz buyurtma raqami bilan topilgan bo'lsagina. */
        orderNumber?: number;
      };
      expiresAt: string;
    }
  | {
      token: string;
      type: 'send_pay_link';
      params: {
        jti: string;
        orderId: string;
        orderNumber: number;
        customerName: string;
        amount: number;
        remaining: number;
      };
      expiresAt: string;
    }
  | {
      token: string;
      type: 'mark_urgent';
      params: {
        orderId: string;
        orderNumber: number;
        reason: string;
        /** Shoshilinchlikni olib tashlash. */
        clear?: boolean;
      };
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
        kind: 'stays' | 'changes' | 'reaches';
        target?: ReachTarget;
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
        leg?: OrderLeg;
        /** Olib tashlash — buyurtma navbatga qaytadi. */
        release?: true;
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
      type: 'reschedule_order';
      params: {
        orderId: string;
        orderNumber: number;
        customerName: string | null;
        leg: OrderLeg;
        window: AgreedWindow;
        before: AgreedWindow | null;
      };
      expiresAt: string;
    }
  | {
      token: string;
      type: 'change_order';
      params: { orderId: string; orderNumber: number; customerName: string | null } & (
        | { change: 'deadline'; deadline: string; before: string | null }
        | { change: 'type'; orderType: 'standard' | 'express' }
      );
      expiresAt: string;
    }
  | {
      token: string;
      type: 'decide_request';
      params: {
        kind: 'expense' | 'waiver';
        accept: boolean;
        amount: number;
        who: string | null;
        category: string | null;
        orderNumber: number | null;
        note: string | null;
        reason: string | null;
        fromCash: boolean;
      };
      expiresAt: string;
    }
  | {
      token: string;
      type: 'mark_absent';
      params: {
        staffName: string;
        workDate: string;
        kind: 'sick' | 'leave' | 'unexcused';
        note: string;
      };
      expiresAt: string;
    }
  | {
      token: string;
      type: 'assign_lead';
      params: { requestId: string; name: string; staffName: string; fromName: string | null };
      expiresAt: string;
    }
  | {
      token: string;
      type: 'lead_outcome';
      params: {
        requestId: string;
        name: string;
        result: 'no_answer' | 'callback' | 'declined';
        callbackAt?: string;
        declineReason?: string;
        /** Korxona o'zi qo'shgan sabab nomi — tarjimasi yo'q. */
        declineReasonName?: string;
        attempt?: number;
        closes?: boolean;
        tells?: boolean;
      };
      expiresAt: string;
    }
  | {
      token: string;
      type: 'close_complaint';
      params: {
        complaintId: string;
        orderNumber: number;
        customerName: string | null;
        resolution: 'rewash' | 'discount' | 'apology' | 'unfounded';
        note: string | null;
      };
      expiresAt: string;
    }
  | {
      token: string;
      type: 'open_complaint';
      params: {
        orderId: string;
        orderNumber: number;
        customerName: string | null;
        reason: 'late' | 'stain' | 'damaged' | 'service' | 'price' | 'other';
        note: string;
      };
      expiresAt: string;
    }
  | {
      token: string;
      type: 'remind_me';
      params: {
        text: string;
        dueAt: string;
        orderId?: string;
        orderNumber?: number;
        repeat?: ReminderRepeat;
        /** Hamkasbga qo'yilsa — kimga. */
        forName?: string;
        report?: ReportKind;
        /** Bor eslatmani surish. */
        moveId?: string;
        replaces?: boolean;
      };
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
    }
  | {
      token: string;
      type: 'message_customer';
      params: {
        customerId: string;
        name: string;
        text: string;
        orderId?: string;
        orderNumber?: number;
      };
      expiresAt: string;
    }
  | {
      token: string;
      type: 'message_group';
      params: { group: string; count: number; text: string };
      expiresAt: string;
    }
  | {
      token: string;
      type: 'tell_office';
      params: {
        topic: string;
        to: string;
        text: string;
        /** Kimga boradi — xodim bosishdan oldin ko'radi. */
        names: string[];
        orderId?: string;
        orderNumber?: number;
      };
      expiresAt: string;
    }
  | {
      token: string;
      type: 'watch_metric';
      params: {
        metric: MetricKey;
        direction: 'below' | 'above';
        threshold: number;
        /** «Kam bo'lsa» tekshiruv soati (daqiqa); `null` — kun davomida. */
        checkMinute: number | null;
        daily: boolean;
        firstDay: 'today' | 'tomorrow';
        current: number | null;
      };
      expiresAt: string;
    }
  | {
      token: string;
      type: 'stop_metric_watch';
      params: {
        watches: Array<{
          id: string;
          metric: MetricKey;
          direction: 'below' | 'above';
          threshold: number;
        }>;
        /** Eslatma va buyurtma kuzatuvi ham shu kartada o'chiriladi. */
        reminders?: Array<{ id: string; text: string; dueAt: string }>;
        orderWatches?: Array<{
          id: string;
          orderNumber: number;
          kind: 'stays' | 'changes';
        }>;
      };
      expiresAt: string;
    }
  | {
      token: string;
      type: 'create_order_draft';
      params: {
        jti: string;
        customerId: string | null;
        customerName: string;
        phoneTail?: string;
        fullPhone?: string;
        replaces?: boolean;
        newCustomer?: boolean;
        phone?: string;
        mode?: 'workshop' | 'on_site';
        pickup?: 'driver' | 'customer';
        express?: boolean;
        note?: string;
        blacklisted?: boolean;
        phone2?: string;
        /** Aytilgan manzil; `savedAddress` — mijoz kartasidagi (aytilmaganda). */
        address?: string;
        savedAddress?: string;
        window?: { at: string; end: string | null; kind: TimeWindowKind };
        openOrder?: { orderNumber: number };
        /** Xodim aytgan ism bazadagidan boshqa. */
        saidName?: string;
        nameUnknown?: boolean;
        unknown?: Array<'name' | 'address' | 'time'>;
        /** 2026-12-22 dan oldingi kartalar — saqlangan suhbatlarda qolgan. */
        serviceName?: string;
        quantity?: number;
      };
      expiresAt: string;
    }
  | {
      token: string;
      type: 'cancel_order';
      params: {
        jti: string;
        orderId: string;
        orderNumber: number;
        category: string;
        reason: string;
      };
      expiresAt: string;
    };

/** Kuzatiladigan kunlik ko'rsatkichlar (backend `METRIC_KEYS` bilan bir xil). */
export type MetricKey =
  | 'revenue'
  | 'expenses'
  | 'orders_created'
  | 'orders_completed'
  | 'orders_cancelled'
  | 'items_washed'
  | 'rewash_items'
  | 'new_customers';

const MONEY_METRICS: ReadonlySet<MetricKey> = new Set(['revenue', 'expenses']);

/** «Holati o'zgarsa» kuzatuvi shuncha kun davom etadi (backend bilan bir xil). */
export const WATCH_CHANGES_DAYS = 7;

export type AssistantActionResult =
  | { ok: true; type: 'record_expense'; amount: number; status: 'approved' | 'pending' }
  | { ok: true; type: 'receive_debt'; amount: number; customerName: string; debtAfter: number }
  | { ok: true; type: 'send_pay_link'; orderNumber: number; amount: number }
  | { ok: true; type: 'mark_urgent'; orderNumber: number; cleared?: boolean }
  | { ok: true; type: 'schedule_call'; scheduled: number; skipped: number }
  | {
      ok: true;
      type: 'watch_order';
      orderNumber: number;
      kind: 'stays' | 'changes' | 'reaches';
      target?: ReachTarget;
      dueAt: string;
      /** Ro'yxatdagi id — kartadan darhol bekor qilish uchun. */
      alertId?: string;
    }
  | {
      ok: true;
      type: 'assign_driver';
      orderNumber: number;
      driverName: string;
      released?: true;
    }
  | {
      ok: true;
      type: 'reschedule_order';
      orderNumber: number;
      leg: OrderLeg;
      window: AgreedWindow;
    }
  | {
      ok: true;
      type: 'change_order';
      orderNumber: number;
      change: 'deadline' | 'type';
      deadline?: string;
      orderType?: 'standard' | 'express';
    }
  | { ok: true; type: 'close_complaint'; orderNumber: number }
  | { ok: true; type: 'open_complaint'; orderNumber: number }
  | { ok: true; type: 'decide_request'; kind: 'expense' | 'waiver'; accept: boolean; amount: number }
  | { ok: true; type: 'mark_absent'; staffName: string; kind: 'sick' | 'leave' | 'unexcused' }
  | { ok: true; type: 'assign_lead'; name: string; staffName: string }
  | {
      ok: true;
      type: 'lead_outcome';
      result: 'no_answer' | 'callback' | 'declined';
      name: string;
      callbackAt?: string;
    }
  | { ok: true; type: 'add_order_note'; orderNumber: number }
  | {
      ok: true;
      type: 'remind_me';
      dueAt: string;
      alertId?: string;
      repeat?: ReminderRepeat;
      report?: ReportKind;
      forName?: string;
      moved?: boolean;
    }
  | { ok: true; type: 'message_staff'; staffName: string }
  | { ok: true; type: 'message_customer'; name: string }
  | { ok: true; type: 'message_group'; group: string; count: number }
  | { ok: true; type: 'tell_office'; names: string[] }
  | {
      ok: true;
      type: 'watch_metric';
      metric: MetricKey;
      daily: boolean;
      startsOn: string;
      endsOn: string;
      alertId?: string;
    }
  | { ok: true; type: 'stop_metric_watch'; stopped: number }
  | {
      ok: true;
      type: 'create_order_draft';
      orderId: string;
      orderNumber: number;
      customerName: string;
    }
  | { ok: true; type: 'cancel_order'; orderId: string; orderNumber: number };

/** `replaced` — tuzatilgan yangi karta chiqdi, bunisi endi bosilmaydi. */
export type AssistantActionState = 'pending' | 'running' | 'done' | 'cancelled' | 'failed' | 'replaced';

/** Suhbat tarixida saqlanadigan karta — holati bilan. */
export type AssistantActionCard = AssistantActionProposal & {
  state?: AssistantActionState;
  /** Karta nima haqida (server matni) — tuzatish shu kartaga bog'lansin. */
  about?: string;
  /** Natija yoki xato matni (bajarilgandan keyin). */
  note?: string;
  /** Qo'yilgan eslatma/kuzatuv — kartadan darhol bekor qilish uchun. */
  undo?: { kind: 'reminder' | 'order_watch' | 'metric_watch'; id: string };
  /** Ochilgan buyurtma — kartadan shu sahifaga o'tiladi. */
  orderId?: string;
};

/** Bitta buyurtmada bir vaqtda bittasi amal qiladi: ikkinchisi birinchisini almashtiradi. */
const ONE_AT_A_TIME: ReadonlySet<string> = new Set([
  'assign_driver',
  'reschedule_order',
  'change_order',
  'mark_urgent',
]);

/**
 * Tuzatilgan karta keldi — oldingi bosilmagan buyurtma kartasi yopiladi.
 * Ilgari ikkalasi ham ochiq turardi: xodim tepadagi eski (01:00 li) kartani
 * ko'rib «o'zgarmadi» deb o'ylardi va bosib yuborishi mumkin edi.
 */
export function withReplacedCards<M extends { actions?: AssistantActionCard[] }>(
  messages: M[],
  next: AssistantActionCard[] | undefined,
): M[] {
  // «Yo'q, soat 17 da» — shu buyurtmaning o'sha turdagi kutayotgan kartasi eskirdi.
  const orderOf = (a: AssistantActionCard) =>
    'orderId' in a.params && ONE_AT_A_TIME.has(a.type) ? `${a.type}:${a.params.orderId}` : null;
  const fresh = new Set((next ?? []).map(orderOf).filter(Boolean));
  if (fresh.size) {
    const stale = (a: AssistantActionCard) =>
      (!a.state || a.state === 'pending') && fresh.has(orderOf(a));
    messages = messages.map((m) =>
      m.actions?.some(stale)
        ? { ...m, actions: m.actions.map((a) => (stale(a) ? { ...a, state: 'replaced' as const } : a)) }
        : m,
    );
  }
  const type = next?.find((a) => 'replaces' in a.params && a.params.replaces)?.type;
  if (!type) return messages;
  const open = (a: AssistantActionCard) =>
    a.type === type && (!a.state || a.state === 'pending' || a.state === 'failed');
  const at = messages.findLastIndex((m) => m.actions?.some(open));
  return messages.map((m, i) =>
    i === at
      ? { ...m, actions: m.actions!.map((a) => (open(a) ? { ...a, state: 'replaced' as const } : a)) }
      : m,
  );
}

/** Natijadan — kartada «Bekor qilish» kerakmi (eslatma va kuzatuvlar). */
export function actionUndoOf(
  r: AssistantActionResult,
): AssistantActionCard['undo'] | undefined {
  if (r.type === 'remind_me' && r.alertId) return { kind: 'reminder', id: r.alertId };
  if (r.type === 'watch_order' && r.alertId) return { kind: 'order_watch', id: r.alertId };
  if (r.type === 'watch_metric' && r.alertId) return { kind: 'metric_watch', id: r.alertId };
  return undefined;
}

type T = (key: string, params?: Record<string, string | number>) => string;

/** Kartada ko‘rsatiladigan ismlar soni; qolgani «va yana N ta». */
const NAMES_SHOWN = 5;

export function actionCardText(
  a: AssistantActionProposal,
  t: T,
  formatDateTime: (iso: string) => string,
): { title: string; lines: string[] } {
  if (a.type === 'record_expense') {
    const p = a.params;
    return {
      title: t('assistant.actions.recordExpense.title', { amount: som(p.amount) }),
      lines: [
        t('assistant.actions.recordExpense.category', {
          category: t(`expenses.categories.${p.category}`),
        }),
        t('assistant.actions.recordExpense.note', { note: p.note }),
        p.pocket
          ? t(`assistant.actions.recordExpense.${p.holds ? 'pocketApproved' : 'pocket'}`)
          : p.holds
            ? t('assistant.actions.recordExpense.fromCash')
            : t('assistant.actions.recordExpense.waitsCashier'),
      ],
    };
  }
  if (a.type === 'receive_debt') {
    const p = a.params;
    return {
      title: t('assistant.actions.receiveDebt.title', {
        amount: som(p.amount),
        name: p.customerName,
      }),
      lines: [
        t(`assistant.actions.receiveDebt.${p.method === 'click' ? 'click' : 'cash'}`),
        t('assistant.actions.receiveDebt.debt', {
          before: som(p.debt),
          after: som(Math.max(0, p.debt - p.amount)),
        }),
        p.orderNumber
          ? t('assistant.actions.receiveDebt.byOrder', { n: p.orderNumber })
          : null,
      ].filter((x): x is string => Boolean(x)),
    };
  }
  if (a.type === 'send_pay_link') {
    const p = a.params;
    return {
      title: t('assistant.actions.sendPayLink.title', { n: p.orderNumber }),
      lines: [
        t('assistant.actions.sendPayLink.amount', { amount: som(p.amount), name: p.customerName }),
        p.amount < p.remaining
          ? t('assistant.actions.sendPayLink.partial', { remaining: som(p.remaining) })
          : null,
        t('assistant.actions.sendPayLink.how'),
      ].filter((x): x is string => Boolean(x)),
    };
  }
  if (a.type === 'mark_urgent' && a.params.clear) {
    return {
      title: t('assistant.actions.markUrgent.clearTitle', { n: a.params.orderNumber }),
      lines: [],
    };
  }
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
        p.kind === 'reaches' && p.target
          ? t(`assistant.alerts.reach.${p.target}`, { n: p.orderNumber })
          : p.kind === 'changes'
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
  if (a.type === 'assign_driver' && a.params.release) {
    return {
      title: t('assistant.actions.assignDriver.releaseTitle', { n: a.params.orderNumber }),
      lines: [
        t(`assistant.actions.assignDriver.release_${a.params.leg ?? 'pickup'}`, {
          name: a.params.driverName,
        }),
        t('assistant.actions.assignDriver.releaseNote'),
      ],
    };
  }
  if (a.type === 'assign_driver') {
    return {
      title: t('assistant.actions.assignDriver.title', { n: a.params.orderNumber }),
      lines: [
        t(`assistant.actions.assignDriver.${a.params.leg ?? 'pickup'}`, {
          name: a.params.driverName,
        }),
      ],
    };
  }
  if (a.type === 'reschedule_order') {
    const p = a.params;
    const k = 'assistant.actions.reschedule';
    return {
      title: t(`${k}.title_${p.leg}`, { n: p.orderNumber }),
      lines: [
        p.customerName ? t(`${k}.customer`, { name: p.customerName }) : null,
        t(`${k}.new`, { when: describeTimeWindow(t, p.window) ?? '' }),
        p.before
          ? t(`${k}.old`, { when: describeTimeWindow(t, p.before) ?? '' })
          : t(`${k}.none`),
        t(`${k}.told`),
      ].filter((x): x is string => Boolean(x)),
    };
  }
  if (a.type === 'change_order') {
    const p = a.params;
    const k = 'assistant.actions.changeOrder';
    const customer = p.customerName
      ? [t('assistant.actions.reschedule.customer', { name: p.customerName })]
      : [];
    if (p.change === 'type') {
      return {
        title: t(`${k}.title_${p.orderType}`, { n: p.orderNumber }),
        lines: [...customer, t(`${k}.reprice`), t(`${k}.redate`)],
      };
    }
    return {
      title: t(`${k}.titleDeadline`, { n: p.orderNumber }),
      lines: [
        ...customer,
        t(`${k}.new`, { when: formatDateTime(p.deadline) }),
        p.before ? t(`${k}.old`, { when: formatDateTime(p.before) }) : t(`${k}.none`),
        t(`${k}.quiet`),
      ],
    };
  }
  if (a.type === 'decide_request') {
    const p = a.params;
    const k = 'assistant.actions.decideRequest';
    const side = p.accept ? 'yes' : 'no';
    return {
      title: t(`${k}.title_${p.kind}_${side}`, { amount: som(p.amount) }),
      lines: [
        p.orderNumber ? t(`${k}.order`, { n: p.orderNumber }) : null,
        p.who ? t(`${k}.who`, { name: p.who }) : null,
        p.category ? t(`${k}.category`, { name: t(`expenses.categories.${p.category}`) }) : null,
        p.note ? t(`${k}.note`, { text: p.note }) : null,
        p.reason ? t(`${k}.reason`, { text: p.reason }) : null,
        p.accept && p.fromCash ? t(`${k}.fromCash`) : null,
        p.kind === 'waiver'
          ? t(p.accept ? `${k}.waived` : `${k}.penalty`, {
              amount: som(p.amount),
              name: p.who ?? '',
            })
          : null,
      ].filter((x): x is string => Boolean(x)),
    };
  }
  if (a.type === 'mark_absent') {
    const p = a.params;
    const k = 'assistant.actions.markAbsent';
    return {
      title: t(`${k}.title`, { name: p.staffName }),
      lines: [
        t(`${k}.day`, { day: p.workDate.split('-').reverse().join('.') }),
        t(`${k}.reason`, { reason: t(`${k}.${p.kind}`) }),
        t(`${k}.told`),
      ],
    };
  }
  if (a.type === 'assign_lead') {
    const p = a.params;
    const k = 'assistant.actions.assignLead';
    return {
      title: t(`${k}.title`, { name: p.staffName }),
      lines: [
        t('assistant.actions.reschedule.customer', { name: p.name }),
        p.fromName ? t(`${k}.from`, { name: p.fromName }) : null,
      ].filter((x): x is string => Boolean(x)),
    };
  }
  if (a.type === 'lead_outcome') {
    const p = a.params;
    const k = 'assistant.actions.leadOutcome';
    return {
      title: t(`${k}.title_${p.result}`),
      lines: [
        t('assistant.actions.reschedule.customer', { name: p.name }),
        p.callbackAt ? t(`${k}.when`, { when: formatDateTime(p.callbackAt) }) : null,
        p.declineReason
          ? t(`${k}.reason`, {
              reason:
                (p.declineReason.startsWith('own_') && p.declineReasonName) ||
                t(`orderRequests.declineReasons.${p.declineReason}`),
            })
          : null,
        p.attempt ? t(`${k}.attempt`, { n: p.attempt }) : null,
        p.closes ? t(`${k}.closes`) : null,
        p.tells ? t(`${k}.tells`) : null,
      ].filter((x): x is string => Boolean(x)),
    };
  }
  if (a.type === 'open_complaint') {
    return {
      title: t('assistant.actions.openComplaint.title', { n: a.params.orderNumber }),
      lines: [
        a.params.customerName,
        t('assistant.actions.openComplaint.reason', {
          name: t(`ratingReasons.${a.params.reason}`),
        }),
        `«${a.params.note}»`,
        t('assistant.actions.openComplaint.goes'),
      ].filter((x): x is string => Boolean(x)),
    };
  }
  if (a.type === 'close_complaint') {
    const p = a.params;
    const k = 'assistant.actions.closeComplaint';
    return {
      title: t(`${k}.title`, { n: p.orderNumber }),
      lines: [
        p.customerName
          ? t('assistant.actions.reschedule.customer', { name: p.customerName })
          : null,
        t(`${k}.solution`, { name: t(`${k}.${p.resolution}`) }),
        p.note ? `«${p.note}»` : null,
      ].filter((x): x is string => Boolean(x)),
    };
  }
  if (a.type === 'add_order_note') {
    return {
      title: t('assistant.actions.addOrderNote.title', { n: a.params.orderNumber }),
      lines: [`«${a.params.note}»`, t('assistant.actions.addOrderNote.keeps')],
    };
  }
  if (a.type === 'remind_me') {
    const p = a.params;
    const when = formatDateTime(p.dueAt);
    return {
      title: p.moveId
        ? t('assistant.actions.remindMe.titleMove', { when })
        : p.report
          ? t('assistant.actions.remindMe.titleReport', { when })
        : p.forName
          ? t('assistant.actions.remindMe.titleFor', { name: p.forName, when })
          : t('assistant.actions.remindMe.title', { when }),
      lines: [
        p.report ? t(`assistant.alerts.report.${p.report}`) : `«${p.text}»`,
        p.report ? t('assistant.actions.remindMe.reportLive') : null,
        p.repeat
          ? t('assistant.actions.remindMe.repeats', {
              repeat: t(`assistant.alerts.repeat.${p.repeat}`).toLocaleLowerCase(),
            })
          : null,
        p.moveId && p.repeat ? t('assistant.actions.remindMe.moveAll') : null,
        p.orderNumber ? t('assistant.actions.remindMe.order', { n: p.orderNumber }) : null,
        p.forName
          ? t('assistant.actions.remindMe.onlyThem', { name: p.forName })
          : t('assistant.actions.remindMe.onlyYou'),
      ].filter((x): x is string => Boolean(x)),
    };
  }
  if (a.type === 'tell_office') {
    return {
      title: t('assistant.actions.tellOffice.title'),
      lines: [
        `«${a.params.text}»`,
        a.params.orderNumber
          ? t('assistant.actions.remindMe.order', { n: a.params.orderNumber })
          : null,
        t('assistant.actions.tellOffice.to', { names: a.params.names.join(', ') }),
      ].filter((x): x is string => Boolean(x)),
    };
  }
  if (a.type === 'message_group') {
    return {
      title: t('assistant.actions.messageGroup.title', {
        name: t(`assistant.actions.messageGroup.who.${a.params.group}`),
        count: a.params.count,
      }),
      lines: [`«${a.params.text}»`],
    };
  }
  if (a.type === 'message_customer') {
    return {
      title: t('assistant.actions.messageCustomer.title', { name: a.params.name }),
      lines: [
        `«${a.params.text}»`,
        a.params.orderNumber
          ? t('assistant.actions.remindMe.order', { n: a.params.orderNumber })
          : null,
        t('assistant.actions.messageCustomer.via'),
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
  if (a.type === 'watch_metric') {
    const p = a.params;
    const money = MONEY_METRICS.has(p.metric);
    const time = p.checkMinute == null ? '' : minuteText(p.checkMinute);
    const when =
      p.checkMinute == null
        ? t(`assistant.actions.watchMetric.${p.daily ? 'liveDaily' : 'liveToday'}`)
        : p.daily
          ? t('assistant.actions.watchMetric.checkDaily', { time })
          : t(
              `assistant.actions.watchMetric.${p.firstDay === 'tomorrow' ? 'checkTomorrow' : 'checkToday'}`,
              { time },
            );
    return {
      title: t('assistant.actions.watchMetric.title', { cond: metricCondition(p, t) }),
      lines: [
        when,
        p.current != null
          ? t(`assistant.actions.watchMetric.${money ? 'currentMoney' : 'currentCount'}`, {
              value: formatNumber(p.current),
            })
          : null,
        t('assistant.actions.watchMetric.daysOff'),
        t('assistant.actions.remindMe.onlyYou'),
      ].filter((x): x is string => Boolean(x)),
    };
  }
  if (a.type === 'stop_metric_watch') {
    const reminders = a.params.reminders ?? [];
    const orderWatches = a.params.orderWatches ?? [];
    const count =
      a.params.watches.length + reminders.length + orderWatches.length;
    return {
      title:
        reminders.length || orderWatches.length
          ? t('assistant.actions.stopMetricWatch.titleAll', { count })
          : t('assistant.actions.stopMetricWatch.title', { count }),
      lines: [
        ...reminders.map((r) =>
          t('assistant.actions.stopMetricWatch.reminder', {
            text: r.text,
            when: formatDateTime(r.dueAt),
          }),
        ),
        ...orderWatches.map((w) =>
          t('assistant.actions.stopMetricWatch.orderWatch', { n: w.orderNumber }),
        ),
        ...a.params.watches.map((w) => metricCondition(w, t)),
      ],
    };
  }
  if (a.type === 'create_order_draft') {
    const p = a.params;
    const k = 'assistant.actions.createOrderDraft';
    return {
      // Ismi noma'lum mijozda nom o'rnida raqam turadi.
      title: t(`${k}.title`, {
        name: /^\+998\d{9}$/.test(p.customerName) ? formatPhoneDisplay(p.customerName) : p.customerName,
      }),
      lines: [
        // Ogohlantirish birinchi qatorda — bosishdan oldin ko'rinsin.
        p.blacklisted ? t(`${k}.blacklisted`) : null,
        p.openOrder ? t(`${k}.openOrder`, { n: p.openOrder.orderNumber }) : null,
        p.saidName
          ? t(`${k}.saidName`, { said: p.saidName, name: p.customerName })
          : null,
        p.newCustomer
          ? t(`${k}.newCustomer`, {
              phone: [p.phone, p.phone2]
                .filter((x): x is string => Boolean(x))
                .map(formatPhoneDisplay)
                .join(', '),
            })
          : p.fullPhone
            ? t(`${k}.fullPhone`, { phone: formatPhoneDisplay(p.fullPhone) })
          : p.phoneTail
            ? t(`${k}.phone`, { tail: p.phoneTail })
            : null,
        p.mode === 'on_site'
          ? t(`${k}.onSite`)
          : p.mode
            ? t(`${k}.${p.pickup === 'customer' ? 'byCustomer' : 'byDriver'}`)
            : null,
        p.window
          ? t(`${k}.when`, { when: describeTimeWindow(t, p.window) ?? '' })
          : null,
        p.address
          ? t(`${k}.address`, { address: p.address })
          : p.savedAddress
            ? t(`${k}.savedAddress`, { address: p.savedAddress })
            : null,
        p.express ? t(`${k}.express`) : null,
        p.note ? t(`${k}.note`, { note: p.note }) : null,
        p.serviceName ? `${p.serviceName} ×${p.quantity ?? 1}` : null,
        p.unknown?.length
          ? t(`${k}.unknown`, {
              fields: p.unknown.map((x) => t(`${k}.field_${x}`)).join(', '),
            })
          : null,
        t(`${k}.draft`),
      ].filter((x): x is string => Boolean(x)),
    };
  }
  if (a.type === 'cancel_order') {
    const p = a.params;
    return {
      title: t('assistant.actions.cancelOrder.title', { n: p.orderNumber }),
      lines: [
        t('assistant.actions.cancelOrder.reason', { reason: p.reason }),
        t('assistant.actions.cancelOrder.kind', {
          kind: t(`cancelReasonCategories.${p.category}`),
        }),
        t('assistant.actions.cancelOrder.final'),
      ],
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
  if (r.type === 'record_expense') {
    return t(
      r.status === 'approved'
        ? 'assistant.actions.recordExpense.done'
        : 'assistant.actions.recordExpense.donePending',
      { amount: som(r.amount) },
    );
  }
  if (r.type === 'receive_debt') {
    return t('assistant.actions.receiveDebt.done', {
      amount: som(r.amount),
      name: r.customerName,
      after: som(r.debtAfter),
    });
  }
  if (r.type === 'send_pay_link') {
    return t('assistant.actions.sendPayLink.done', { n: r.orderNumber, amount: som(r.amount) });
  }
  if (r.type === 'mark_urgent') {
    return r.cleared
      ? t('assistant.actions.markUrgent.clearDone', { n: r.orderNumber })
      : t('assistant.actions.markUrgent.done', { n: r.orderNumber });
  }
  if (r.type === 'watch_order') {
    if (r.kind === 'reaches') {
      return t('assistant.actions.watchOrder.doneReaches', { until: formatDateTime(r.dueAt) });
    }
    return r.kind === 'changes'
      ? t('assistant.actions.watchOrder.doneChanges', {
          n: r.orderNumber,
          until: formatDateTime(r.dueAt),
        })
      : t('assistant.actions.watchOrder.doneStays', {
          n: r.orderNumber,
          when: formatDateTime(r.dueAt),
        });
  }
  if (r.type === 'change_order') {
    const k = 'assistant.actions.changeOrder';
    return r.change === 'type'
      ? t(`${k}.done_${r.orderType ?? 'standard'}`, { n: r.orderNumber })
      : t(`${k}.doneDeadline`, { n: r.orderNumber });
  }
  if (r.type === 'decide_request') {
    return t(`assistant.actions.decideRequest.done_${r.kind}_${r.accept ? 'yes' : 'no'}`, {
      amount: som(r.amount),
    });
  }
  if (r.type === 'mark_absent') {
    return t('assistant.actions.markAbsent.done', { name: r.staffName });
  }
  if (r.type === 'assign_lead') {
    return t('assistant.actions.assignLead.done', { name: r.name, staff: r.staffName });
  }
  if (r.type === 'lead_outcome') {
    return t(`assistant.actions.leadOutcome.done_${r.result}`, { name: r.name });
  }
  if (r.type === 'open_complaint') {
    return t('assistant.actions.openComplaint.done', { n: r.orderNumber });
  }
  if (r.type === 'close_complaint') {
    return t('assistant.actions.closeComplaint.done', { n: r.orderNumber });
  }
  if (r.type === 'reschedule_order') {
    return t('assistant.actions.reschedule.done', {
      n: r.orderNumber,
      when: describeTimeWindow(t, r.window) ?? '',
    });
  }
  if (r.type === 'assign_driver') {
    return t(`assistant.actions.assignDriver.${r.released ? 'released' : 'done'}`, {
      n: r.orderNumber,
      name: r.driverName,
    });
  }
  if (r.type === 'add_order_note') {
    return t('assistant.actions.addOrderNote.done', { n: r.orderNumber });
  }
  if (r.type === 'remind_me') {
    const when = formatDateTime(r.dueAt);
    if (r.moved) return t('assistant.actions.remindMe.doneMove', { when });
    if (r.report) return t('assistant.actions.remindMe.doneReport', { when });
    return r.forName
      ? t('assistant.actions.remindMe.doneFor', { name: r.forName, when })
      : t('assistant.actions.remindMe.done', { when });
  }
  if (r.type === 'tell_office') {
    return t('assistant.actions.tellOffice.done', { names: r.names.join(', ') });
  }
  if (r.type === 'message_group') {
    return t('assistant.actions.messageGroup.done', {
      name: t(`assistant.actions.messageGroup.who.${r.group}`),
      count: r.count,
    });
  }
  if (r.type === 'message_customer') {
    return t('assistant.actions.messageCustomer.done', { name: r.name });
  }
  if (r.type === 'message_staff') {
    return t('assistant.actions.messageStaff.done', { name: r.staffName });
  }
  if (r.type === 'watch_metric') {
    return r.daily
      ? t('assistant.actions.watchMetric.doneDaily', { until: dayText(r.endsOn) })
      : t('assistant.actions.watchMetric.done');
  }
  if (r.type === 'stop_metric_watch') {
    return t('assistant.actions.stopMetricWatch.done', { count: r.stopped });
  }
  if (r.type === 'create_order_draft') {
    return t('assistant.actions.createOrderDraft.done', {
      n: r.orderNumber,
      name: r.customerName,
    });
  }
  if (r.type === 'cancel_order') {
    return t('assistant.actions.cancelOrder.done', { n: r.orderNumber });
  }
  const done = t('assistant.actions.scheduleCall.done', { count: r.scheduled });
  return r.skipped > 0
    ? `${done} ${t('assistant.actions.scheduleCall.skipped', { count: r.skipped })}`
    : done;
}

/** «85 000 so'm» — kartadagi pul doim to'liq va so'm bilan. */
function som(n: number): string {
  return `${formatNumber(Math.round(n))} so‘m`;
}

/** Muddati o‘tgan karta bosilmaydi — server baribir rad etadi. */
export function isActionExpired(a: AssistantActionProposal, now = Date.now()): boolean {
  return new Date(a.expiresAt).getTime() <= now;
}

/** «Bugungi tushum 1 000 000 so‘mdan kam bo‘lsa» — karta sarlavhasi va to‘xtatish ro‘yxati. */
export function metricCondition(
  w: { metric: MetricKey; direction: 'below' | 'above'; threshold: number },
  t: T,
): string {
  const money = MONEY_METRICS.has(w.metric);
  const key = `${w.direction}${money ? 'Money' : 'Count'}`;
  return t(`assistant.actions.watchMetric.cond.${key}`, {
    metric: t(`assistant.actions.watchMetric.metric.${w.metric}`),
    // Son qator oxirida ikkiga bo'linmasin («1 / 000 000»).
    threshold: formatNumber(w.threshold).replace(/\s/g, '\u00a0'),
  });
}

export function minuteText(minute: number): string {
  return `${String(Math.floor(minute / 60)).padStart(2, '0')}:${String(minute % 60).padStart(2, '0')}`;
}

/** `2026-12-13` → `13.12.2026`. */
export function dayText(day: string): string {
  const [y, m, d] = day.split('-');
  return d && m && y ? `${d}.${m}.${y}` : day;
}
