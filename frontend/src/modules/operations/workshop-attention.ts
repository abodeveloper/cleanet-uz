import { formatDurationMinutes } from '@/lib/stage-duration';
import { formatShortId } from '@/modules/orders/utils/short-id';
import { workshopLinePath } from '@/modules/item-works';
import type { ItemStep, LineSignal, SignalStaff, WorkshopOrderRow } from './api/operations.api';

/**
 * Sex signallarining matni. Qaror serverda (`workshop-signals.ts`); bu yerda
 * faqat qanday aytilishi — «Asosiy» va «Umumiy» bir xil gapirsin.
 */

type T = (key: string, params?: Record<string, string | number>) => string;

export type AttentionIcon = 'alert' | 'clock' | 'person' | 'split';
export type AttentionRow = {
  key: string;
  icon: AttentionIcon;
  tone: 'danger' | 'warning';
  title: string;
  detail: string;
  /** `solve` — sahifa «Yechim tanlash» oynasini shu buyurtma uchun ochadi. */
  action: { label: string; to: string } | { label: string; solve: string };
};

const S = 'linePage.signals';
/** Uzun ro'yxat qatorni cho'zmasin: uch ism, qolgani son bilan. */
const NAMES_MAX = 3;
const names = (list: string[], t: T) =>
  list.length > NAMES_MAX
    ? t(`${S}.namesMore`, { names: list.slice(0, NAMES_MAX).join(', '), count: list.length - NAMES_MAX })
    : list.join(', ');
const sentences = (parts: (string | null)[]) =>
  parts
    .flatMap((p) => (p ? [p.charAt(0).toUpperCase() + p.slice(1)] : []))
    .join('. ');

/** Kim qila olardi: yo'q odam, band odam, bo'sh odam — keyingi qadam shundan. */
function staffText(staff: SignalStaff, t: T): string | null {
  const parts: string[] = [];
  if (staff.absent.length) parts.push(t(`${S}.absent`, { names: names(staff.absent, t) }));
  if (staff.free.length) parts.push(t(`${S}.free`, { names: names(staff.free, t) }));
  else {
    for (const who of staff.busy.slice(0, NAMES_MAX)) {
      parts.push(
        who.doing === 'wash' || who.doing === 'pack'
          ? t(`${S}.busy.${who.doing}`, { name: who.name })
          : t(`${S}.busy.work`, { name: who.name, work: (who.workName ?? '').toLowerCase() }),
      );
    }
    if (!staff.busy.length && !staff.absent.length) parts.push(t(`${S}.nobody`));
  }
  return parts.join(', ') || null;
}

export function lineSignalRow(signal: LineSignal, lineId: string, owner: boolean, t: T): AttentionRow {
  const time = (minutes: number) => formatDurationMinutes(minutes, t);
  // Tayinlash — faqat rahbarda; menejer va operator navbatni ko'radi.
  const open = (to: string) => ({ label: t(owner ? 'linePage.assign' : `${S}.openQueue`), to });
  if (signal.type === 'waiting') {
    const work = (signal.workName ?? '').toLowerCase();
    const base = workshopLinePath(lineId, signal.stepKey);
    const dry = signal.job === 'dry';
    return {
      key: `waiting:${signal.kindName}:${signal.job}:${work}`,
      icon: 'alert',
      tone: 'danger',
      title: t(`${S}.waiting.${signal.job}`, { count: signal.count, kind: signal.kindName.toLowerCase(), work }),
      detail: sentences([
        t(signal.usualMinutes === null ? `${S}.oldest` : `${S}.oldestUsual`, {
          time: time(signal.oldestMinutes),
          usual: time(signal.usualMinutes ?? 0),
        }),
        dry ? null : staffText(signal.staff, t),
      ]),
      action: dry
        ? { label: t(`${S}.openQueue`), to: `${base}?tab=drying` }
        : open(signal.job === 'work' ? base : `${base}?tab=queue`),
    };
  }
  if (signal.type === 'active') {
    const known = signal.usualMinutes !== null;
    return {
      key: `active:${signal.shortId}:${signal.job}`,
      icon: 'clock',
      tone: 'warning',
      title: t(`${S}.${known ? 'activeUsual' : 'active'}.${signal.job}`, {
        kind: signal.kindName,
        id: formatShortId(signal.shortId),
        work: (signal.workName ?? '').toLowerCase(),
      }),
      detail: sentences([
        t(known ? `${S}.lastsUsual` : `${S}.lasts`, { time: time(signal.minutes), usual: time(signal.usualMinutes ?? 0) }),
        signal.workers.length ? t(`${S}.worker.${signal.job}`, { names: names(signal.workers, t) }) : null,
      ]),
      action: { label: t(`${S}.openOrder`), to: `/orders/${signal.orderId}` },
    };
  }
  const to = workshopLinePath(lineId, signal.job);
  if (signal.type === 'unheld') {
    return {
      key: `unheld:${signal.job}`,
      icon: 'person',
      tone: 'warning',
      title: t(`${S}.unheld.${signal.job}`, { count: signal.shortIds.length }),
      detail: names(signal.shortIds.map(formatShortId), t),
      action: open(to),
    };
  }
  return {
    key: `inactive:${signal.job}:${signal.worker}`,
    icon: 'person',
    tone: 'warning',
    title: t(`${S}.inactive.${signal.reason}`, { name: signal.worker, count: signal.count }),
    detail: t(`${S}.inactive.hint`),
    action: open(to),
  };
}

const STEP_KEY: Record<Exclude<ItemStep, 'before_work' | 'after_work'>, string> = {
  wash_queue: 'washQueue',
  washing: 'washing',
  drying: 'drying',
  pack_queue: 'packQueue',
  packaging: 'packaging',
};

/** «Yuvish navbatida», «Dazmol kutyapti», «Qurimoqda». */
export function stepText(step: ItemStep, workName: string | null, started: boolean, t: T): string {
  return step === 'before_work' || step === 'after_work'
    ? t(`workshopOverview.state.${started ? 'workActive' : 'workWaiting'}`, { work: workName ?? '' })
    : t(`workshopOverview.state.${STEP_KEY[step]}`);
}

const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

const LATE_ICON = { overdue: 'alert', risk: 'clock' } as const;

export function orderSignalRow(
  order: WorkshopOrderRow,
  opts: { canSolve: boolean; date: (iso: string) => string; now?: number },
  t: T,
): AttentionRow | null {
  const { signal } = order;
  if (!signal) return null;
  const O = 'workshopOverview.signals';
  const number = order.orderNumber;
  const time = (minutes: number) => formatDurationMinutes(minutes, t);
  const action = opts.canSolve
    ? { label: t('workshopOverview.solve.open'), solve: order.orderId }
    : { label: t(`${O}.openOrder`), to: `/orders/${order.orderId}` };
  // Sarlavha HOLATDAN: qismi tayyor buyurtma ham kechikkan bo'lishi mumkin, yakun
  // uni «muddati o'tgan» deb sanaydi.
  const late = order.state.type === 'overdue' || order.state.type === 'risk' ? order.state.type : null;
  const deadline = order.deadlineAt ? lower(opts.date(order.deadlineAt)) : '';
  const lateTitle = late ? t(`${O}.${late}`, { number, deadline }) : null;
  const was = late === 'overdue' ? t(`${O}.was`, { deadline }) : null;
  const readyAt = late && signal.readyAt ? t(`${O}.readyAt`, { time: lower(opts.date(signal.readyAt)) }) : null;
  if (signal.type === 'partial') {
    const kinds = (list: { kindName: string }[]) => [...new Set(list.map((i) => i.kindName.toLowerCase()))];
    const ready = kinds(signal.ready);
    const waiting = kinds(signal.waiting);
    // «Gilam tayyor, gilam ushlab turibdi» — bir turning o'zi ikki tomonda bo'lsa umumiy aytiladi.
    const mixed = ready.some((k) => waiting.includes(k));
    const since = Math.round(((opts.now ?? Date.now()) - new Date(signal.readySince).getTime()) / 60_000);
    return {
      key: order.orderId,
      icon: late ? LATE_ICON[late] : 'split',
      tone: late === 'overdue' ? 'danger' : 'warning',
      title:
        lateTitle ??
        (mixed
          ? t(`${O}.partialMixed`, { number })
          : t(`${O}.partial`, { number, ready: ready.join(', '), waiting: waiting.join(', ') })),
      detail: sentences([
        was,
        t(`${O}.readySince`, {
          items: signal.ready.map((i) => t(`${O}.count`, { count: i.count, kind: i.kindName.toLowerCase() })).join(', '),
          time: time(since),
        }),
        signal.waiting
          .map((i) =>
            t(`${O}.part`, {
              count: i.count,
              kind: i.kindName.toLowerCase(),
              state: i.step ? lower(stepText(i.step, i.workName, false, t)) : t(`${O}.notInWork`),
            }),
          )
          .join(', '),
        readyAt,
      ]),
      action,
    };
  }
  const state = signal.step ? lower(stepText(signal.step, signal.workName, false, t)) : t(`${O}.notInWork`);
  return {
    key: order.orderId,
    icon: LATE_ICON[signal.type],
    tone: signal.type === 'overdue' ? 'danger' : 'warning',
    title: t(`${O}.${signal.type}`, { number, deadline }),
    detail: sentences([was, t(`${O}.item`, { kind: signal.kindName, state }), readyAt]),
    action,
  };
}
