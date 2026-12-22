import { formatDurationMinutes } from '../../lib/stage-duration';
import type { ItemPlaceStage, WorkshopItemRow } from './api/operations.api';
import { stepText } from './workshop-attention';

/**
 * «TSEX → BUYUMLAR» (egasi, 2026-12-23, maket `2026-12-22-buyumlar-joylar`):
 * qayerda, kimda, qachongacha — so'z bilan. Holatni server aytadi
 * (`workshop-item-list.ts`), bu yerda hech narsa hisoblanmaydi.
 */

type T = (key: string, params?: Record<string, string | number>) => string;
const I = 'workshopItems';
const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

export type ItemFormat = {
  /** «Bugun 18:00», «24-dek, 18:00». */
  dateTime: (iso: string) => string;
  /** «09:20». */
  time: (iso: string) => string;
  isToday: (iso: string) => boolean;
  now: Date;
};

export const ITEM_TABS = ['all', 'waiting', 'active', 'drying', 'ready'] as const;
export type ItemTab = (typeof ITEM_TABS)[number];
export const inItemTab = (row: WorkshopItemRow, tab: ItemTab) => tab === 'all' || row.group === tab;

/** «Ko'rpa», «ko‘rpa», «№ 418-2» — bir xil topilsin. */
const plain = (s: string) =>
  s
    .toLowerCase()
    .replace(/['`‘’ʻʼ]/g, '')
    .replace(/[№#]\s*/g, '')
    .replace(/\s+/g, ' ')
    .trim();

export function matchesItem(row: WorkshopItemRow, filter: { search: string; line: string; kind: string }): boolean {
  if (filter.line && row.lineId !== filter.line) return false;
  if (filter.kind && row.kindName !== filter.kind) return false;
  const query = plain(filter.search);
  if (!query) return true;
  const text = plain(`${row.kindName} ${row.shortId} ${row.customerName ?? ''}`);
  return query.split(' ').every((word) => text.includes(word));
}

/** «Qurimoqda, 17:20 gacha», «Qadoqlash javonida». */
export function itemStateText(row: WorkshopItemRow, f: ItemFormat, t: T): string {
  if (!row.step) return t(`${I}.state.${row.placeStage === 'warehouse' ? 'warehouse' : 'rack'}`);
  if (row.step === 'pack_queue') return t(`${I}.state.packQueue`);
  const text = stepText(row.step, row.workName, row.started, t);
  if (!row.dryUntil) return text;
  return t('workshopOverview.dryUntil', {
    state: text,
    time: f.isToday(row.dryUntil) ? f.time(row.dryUntil) : lower(f.dateTime(row.dryUntil)),
  });
}

/** «Umumiy» joyning nomi tarjima qilinadi, qolganini korxona o'zi qo'ygan. */
export const placeAreaLabel = (stage: ItemPlaceStage, name: string | null, t: T) =>
  name ?? t(stage === 'warehouse' ? 'placeAreas.stages.warehouse' : `placeAreas.defaultName.${stage}`);

export function itemPlaceText(row: WorkshopItemRow, t: T): { text: string; missing: boolean } | null {
  if (row.place) {
    const { stage, areaName, code } = row.place;
    // «Omborda» deb bo'lingan: ostida faqat joyi.
    return {
      text: stage === 'warehouse' ? t(`${I}.warehousePlace`, { code }) : `${placeAreaLabel(stage, areaName, t)}, ${code}`,
      missing: false,
    };
  }
  if (row.group === 'active') return { text: t(`${I}.inHand`), missing: false };
  return row.askPlace ? { text: t(`${I}.noPlace`), missing: true } : null;
}

/** Uzun muddat eng katta birligida: «2 soat 13 daqiqadan beri» emas, «2 soatdan beri». */
function roughTime(iso: string, now: Date, t: T): string {
  const minutes = Math.max(1, Math.round((now.getTime() - new Date(iso).getTime()) / 60_000));
  const unit = minutes >= 1440 ? 1440 : minutes >= 60 ? 60 : 1;
  return formatDurationMinutes(Math.floor(minutes / unit) * unit, t);
}

export function itemWhoText(
  row: WorkshopItemRow,
  f: ItemFormat,
  t: T,
): { name: string; person: { name: string; avatarUrl: string | null } | null; detail: string | null } {
  const { who } = row;
  if (!who) {
    return {
      name: t(`${I}.nobody`),
      person: null,
      detail: row.waitingSince ? t(`${I}.waitingFor`, { time: roughTime(row.waitingSince, f.now, t) }) : null,
    };
  }
  const [first, ...rest] = who.people;
  const detail = !who.since
    ? null
    : who.kind === 'active'
      ? t(`${I}.since`, { time: roughTime(who.since, f.now, t) })
      : f.isToday(who.since)
        ? t(`${I}.${who.kind}Today`, { time: f.time(who.since) })
        : t(`${I}.${who.kind}`, { when: lower(f.dateTime(who.since)) });
  return {
    name: !first
      ? t(`${I}.noName`)
      : rest.length
        ? t(`${I}.andMore`, { name: first.name, count: rest.length })
        : first.name,
    person: first ?? null,
    detail,
  };
}

export function itemDueText(row: WorkshopItemRow, f: ItemFormat, t: T): { text: string; late: boolean } | null {
  if (!row.deadlineAt) return null;
  const when = f.dateTime(row.deadlineAt);
  if (row.due !== 'overdue') return { text: when, late: false };
  // Tayyor buyumning ishi tugagan: qizil bo'lsa odam uni qutqarishga yugurardi.
  return { text: t('workshopOverview.was', { when }), late: row.group !== 'ready' };
}
