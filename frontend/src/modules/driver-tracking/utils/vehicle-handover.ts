import type { MyVehicleState, VehicleDayHistory, VehiclePickBlock, VehicleHandoverRequest } from '../types';
import { visitDistanceText } from './order-visit';

type T = (key: string, params?: Record<string, string | number>) => string;
type PickVehicle = MyVehicleState['vehicles'][number];

/**
 * Ro'yxatdagi mashina haydovchi uchun qanday (web va mobil bir xil):
 * `current` — hozir menda; `mine` — doimiy mashinam; `free` — bo'sh;
 * `foreign` — doimiy haydovchisi boshqa; `occupied` — hozir boshqada.
 * Oxirgi ikkitasi so'rov orqali olinadi.
 */
export type PickKind = 'current' | 'mine' | 'free' | 'foreign' | 'occupied';

export function pickKind(v: PickVehicle, currentId: string | null): PickKind {
  if (v.id === currentId) return 'current';
  if (v.holder ?? v.takenBy) return 'occupied';
  if (v.defaultDriver) return 'foreign';
  return v.mine ? 'mine' : 'free';
}

/** So'rovsiz olib bo'lmaydi — tugma «So'rov yuborish» bo'ladi. */
export const needsRequest = (kind: PickKind) => kind === 'occupied' || kind === 'foreign';

/**
 * Tartib: hozirgisi va doimiysi → taklif → bo'shlari → begonalari → band.
 * Ko'z avval o'zi oladigan mashinaga tushsin.
 */
export function orderPickOptions(state: Pick<MyVehicleState, 'vehicles' | 'suggestedId' | 'current'>) {
  const currentId = state.current?.vehicleId ?? null;
  const rank = (v: PickVehicle) => {
    const kind = pickKind(v, currentId);
    if (kind === 'current' || kind === 'mine') return 0;
    if (v.id === state.suggestedId) return 1;
    return { free: 2, foreign: 3, occupied: 4 }[kind as 'free' | 'foreign' | 'occupied'];
  };
  // Buzilgani «Tuzaldi» deyilmaguncha olinmaydi — tanlovda chalg'itmasin.
  return state.vehicles.filter((v) => !v.broken).sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name));
}

/** Ro'yxat qatoridagi holat jumlasi. */
export function pickKindText(t: T, v: PickVehicle, kind: PickKind): string {
  switch (kind) {
    case 'current':
      return t('vehicles.mine.youDrive');
    case 'mine':
      return t('vehicles.mine.yours');
    case 'occupied':
      return t('vehicles.mine.takenBy', { name: v.holder?.name ?? v.takenBy ?? '—' });
    case 'foreign':
      return t('vehicles.mine.regularOf', { name: v.defaultDriver?.name ?? '—' });
    default:
      return t('vehicles.mine.free');
  }
}

/** Nega o'zi ololmadi — bitta jumla (oyna va so'rov kartasi). */
export function pickBlockText(
  t: T,
  block: VehiclePickBlock,
  extra: {
    distanceM?: number | null;
    holderName?: string | null;
    defaultDriverName?: string | null;
    roadOrders?: number;
  },
): string {
  switch (block) {
    case 'broken':
      return t('vehicles.handover.block.broken');
    case 'occupied':
      return t('vehicles.handover.block.occupied', { name: extra.holderName ?? '—' });
    case 'foreign':
      return t('vehicles.handover.block.foreign', { name: extra.defaultDriverName ?? '—' });
    case 'far':
      return t('vehicles.handover.block.far', {
        distance: extra.distanceM != null ? visitDistanceText(extra.distanceM) : '—',
      });
    case 'trackerStale':
      return t('vehicles.handover.block.trackerStale');
    case 'roadOrders':
      return t('vehicles.handover.block.roadOrders', { count: extra.roadOrders ?? 0 });
    default:
      return t('vehicles.handover.block.noLocation');
  }
}

/** Bu to'siqni so'rov bilan yechib bo'ladimi (`roadOrders` — yo'q: buyurtmani yakunlash kerak). */
export const blockAllowsRequest = (block: VehiclePickBlock) =>
  block !== 'roadOrders' && block !== 'broken';

export type ShiftTraceLine = { text: string; tone: 'muted' | 'warn' };

/**
 * «Kim haydadi» qatorining izi (web va mobil): qanday olingan va qayerda
 * topshirilgan. Ilgari faqat vaqt va km bor edi — haydovchi mashinani
 * uyidan «meniki» qilganmi yoki bazadan tashqarida qoldirganmi, bilinmasdi.
 * Faqat ma'lumot BOR narsa aytiladi; tekshiruvdan o'tgani (`ok`, bazada)
 * so'nik, shubhalisi sariq.
 */
export function shiftTrace(t: T, s: VehicleDayHistory['drivers'][number]): ShiftTraceLine[] {
  const out: ShiftTraceLine[] = [];
  if (s.source) out.push({ text: t(`vehicles.assign.source.${s.source}`), tone: 'muted' });
  const distance = s.startDistanceM != null ? visitDistanceText(s.startDistanceM) : null;
  if (s.startCheck === 'skipped' && s.source === 'self') {
    out.push({ text: t('vehicles.shift.trace.unchecked'), tone: 'warn' });
  } else if (s.startCheck === 'stale') {
    out.push({ text: t('vehicles.shift.trace.stale'), tone: 'warn' });
  } else if (s.startCheck === 'far' && distance) {
    out.push({ text: t('vehicles.shift.trace.far', { distance }), tone: 'warn' });
  } else if (s.startCheck === 'unknown') {
    out.push({ text: t('vehicles.shift.trace.noLocation'), tone: 'warn' });
  }
  if (s.endSource === 'none') {
    out.push({ text: t('vehicles.shift.trace.endUnknown'), tone: 'warn' });
  } else if (s.endSource && s.endAwayM != null) {
    out.push(
      s.endAwayM > 0
        ? { text: t('vehicles.shift.trace.endAway', { distance: visitDistanceText(s.endAwayM) }), tone: 'warn' }
        : { text: t('vehicles.shift.trace.endBase'), tone: 'muted' },
    );
  }
  return out;
}

/** So'rov kartasidagi sabab (tasdiqlovchiga): faqat joy bo'yicha gapiradi — band/begona aniq. */
export function requestReasonText(t: T, r: VehicleHandoverRequest): string | null {
  if (r.block === 'far' && r.distanceM != null) {
    return t('vehicles.handover.reason.far', { distance: visitDistanceText(r.distanceM) });
  }
  if (r.block === 'noLocation') return t('vehicles.handover.reason.noLocation');
  if (r.block === 'trackerStale') return t('vehicles.handover.reason.trackerStale');
  return null;
}

/** So'rov muddatigacha qolgan daqiqa (0 dan kam emas). */
export function minutesLeft(expiresAt: string, now: number): number {
  return Math.max(0, Math.ceil((Date.parse(expiresAt) - now) / 60_000));
}
