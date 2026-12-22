import { NotificationCategory } from '../../common/enums';
import {
  businessDateTimeLabel,
  businessHour,
  businessTime,
} from '../../common/utils/business-time.util';
import { intakePlaceOf } from '../../common/utils/intake-place.util';
import { startView } from '../../common/utils/item-start.util';
import type { PlaceAreaNames } from '../../common/settings/place-areas';
import type { OrderItem } from '../../entities/order-item.entity';
import type {
  WaitingItem,
  WorkerStarts,
} from '../../common/utils/workshop-starts.query';
import type { NotificationMessageKey } from './notification-messages';
import type { RoutedNotification } from './notification.types';

/**
 * TSEX XODIMIGA IKKI ESLATMA (egasi, 2026-12-22): ertalab bugungi ro'yxat va
 * kunduzi — hali boshlanmagan buyum. Kuniga ko'pi bilan bittadan: takror
 * eslatmaga odam ko'nikib, qaramay qo'yadi. Sonlar bosh sahifa bilan bitta
 * javobdan (`loadWorkshopStarts`).
 */

/** Ertalabki xabar shu oraliqda ketadi: kechroq kelgan odam ham oladi. */
export const MORNING_WINDOW_HOURS = 3;
/** Boshlash vaqtiga shuncha qolganda — kunduzgi eslatma. */
const LEAD_MS = 2 * 60 * 60_000;
/** Soat ma'lum bo'lmasa shu payt; kechqurun «bugun boshlang» deyish kech. */
const FALLBACK_HOURS = { from: 15, to: 18 };
const LIST_MAX = 5;

type Places = (item: OrderItem) => PlaceAreaNames;

const labelOf = ({ kindName, item }: WaitingItem) =>
  `${kindName} ${item.shortId}`;
const inSentence = (label: string) =>
  label.charAt(0).toLocaleLowerCase('uz') + label.slice(1);

/** Buyum hozir qayerda: quritishda bo'lsa — o'sha joy, yuvilmagani — qabulda. */
function placeOf({ item, job }: WaitingItem, places: Places): string | null {
  const names = places(item);
  const washed = Boolean(item.washedAt) && job !== 'wash';
  const code = washed ? item.dryingLocation : intakePlaceOf(item, item.order);
  const area = washed ? names.dryingAreaName : names.intakeAreaName;
  return code ? (area ? `${area}, ${code}` : code) : null;
}

const urlOf = ({ lineId, stepKey }: WaitingItem) =>
  `/workshop/line/${lineId}/${encodeURIComponent(stepKey)}`;

const filled = (parts: (string | null)[]) => parts.filter(Boolean).join(' · ');

export function morningReminder(
  recipientId: string,
  starts: WorkerStarts,
  places: Places,
): RoutedNotification | null {
  const [first] = starts.waiting;
  if (!first || !starts.due) return null;
  const { urgent, overdue, today } = starts.counts;
  const line = starts.lines.length === 1 ? starts.lines[0].name : null;
  const place = placeOf(first, places);
  const item = inSentence(labelOf(first)) + (place ? `, ${place}` : '');
  const msg: NotificationMessageKey = line
    ? 'workshop_start_today_line'
    : 'workshop_start_today';
  return {
    recipientId,
    category: NotificationCategory.TASK,
    type: 'workshop_start_today',
    title: `${line ? `${line}da bugun` : 'Bugun'} ${starts.due} ta buyumni boshlash kerak`,
    body: filled([
      urgent ? `Shoshilinch: ${urgent} ta` : null,
      overdue ? `Muddati o‘tgan: ${overdue} ta` : null,
      today ? `Bugun boshlash kerak: ${today} ta` : null,
      `Birinchisi: ${item}.`,
    ]),
    button: 'Ro‘yxatni ochish',
    data: {
      msg,
      url: urlOf(first),
      count: starts.due,
      item,
      ...(line ? { line } : {}),
      // Nol qatori yozilmaydi — shablon qismi parametrsiz tushib qoladi.
      ...(urgent ? { urgent } : {}),
      ...(overdue ? { overdue } : {}),
      ...(today ? { today } : {}),
    },
  };
}

/**
 * Bugun boshlanmasa ulgurmaydigan buyumlar, vaqti kelgan bo'lsa. Bittasining
 * vaqti yetsa bugungi hammasi birga aytiladi: ikkinchi xabar bo'lmaydi.
 * Vaqti O'TIB ketgani kirmaydi — «shungacha boshlang» endi yolg'on bo'lardi.
 */
export function lateItems(waiting: WaitingItem[], now: Date): WaitingItem[] {
  const today = waiting
    .filter((w) => w.start.group === 'today')
    .map((w) => ({ w, view: startView(w.start, now) }))
    .filter(({ view }) => !view.passed);
  const hour = businessHour(now);
  const due = today.some(({ w, view }) =>
    view.startBy
      ? +new Date(view.startBy) - now.getTime() <= LEAD_MS
      : !w.start.exact &&
        hour >= FALLBACK_HOURS.from &&
        hour < FALLBACK_HOURS.to,
  );
  return due ? today.map(({ w }) => w) : [];
}

export function lateReminder(
  recipientId: string,
  items: WaitingItem[],
  now: Date,
): RoutedNotification | null {
  const [first, ...rest] = items;
  if (!first) return null;
  const label = labelOf(first);
  const { startBy, dryingMinutes } = startView(first.start, now);
  const time = startBy ? businessTime(new Date(startBy)) : null;
  const deadline = first.start.deadline!;
  const common = {
    recipientId,
    category: NotificationCategory.TASK,
    type: 'workshop_start_late',
  };
  const url = urlOf(first);
  const until = time
    ? `Bugun ${time} gacha boshlanmasa, muddatiga ulgurmaydi.`
    : 'Bugun boshlanmasa, muddatiga ulgurmaydi.';
  if (rest.length) {
    const names = rest.slice(0, LIST_MAX).map((w) => inSentence(labelOf(w)));
    const more = rest.length - names.length;
    const others = names.join(', ') + (more > 0 ? ` va yana ${more} ta` : '');
    const msg: NotificationMessageKey = time
      ? 'workshop_start_late_many'
      : 'workshop_start_late_many_day';
    return {
      ...common,
      title: `${items.length} ta buyum hali boshlanmagan`,
      body: filled([
        `Birinchisi: ${inSentence(label)}`,
        until,
        `Qolganlari: ${others}`,
      ]),
      button: 'Ro‘yxatni ochish',
      data: {
        msg,
        url,
        count: items.length,
        item: inSentence(label),
        names: names.join(', '),
        ...(more > 0 ? { more } : {}),
        ...(time ? { time } : {}),
      },
    };
  }
  const msg: NotificationMessageKey = time
    ? 'workshop_start_late'
    : 'workshop_start_late_day';
  return {
    ...common,
    title: `${label} hali boshlanmagan`,
    body: filled([
      dryingMinutes ? `U ${dryingText(dryingMinutes)} quriydi.` : null,
      until,
      `Tayyor bo‘lish muddati: ${businessDateTimeLabel(deadline, now)}`,
    ]),
    button: 'Buyumni ochish',
    data: {
      msg,
      url,
      item: label,
      orderId: first.item.orderId,
      orderItemId: first.item.id,
      scheduledAt: deadline.toISOString(),
      ...(dryingMinutes ? { dryingMinutes } : {}),
      ...(time ? { time } : {}),
    },
  };
}

/** Quritish SOATDA aytiladi («24 soat»), «1 kun» emas — xodim soat bilan o'lchaydi. */
function dryingText(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return [h ? `${h} soat` : null, m ? `${m} daqiqa` : null]
    .filter(Boolean)
    .join(' ');
}
