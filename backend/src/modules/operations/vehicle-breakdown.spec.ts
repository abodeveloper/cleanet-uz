import {
  blocksDriver,
  breakdownWork,
  type BreakdownOrder,
  type FaultHandoff,
  type OpenFault,
} from './vehicle-breakdown';

const at = (hhmm: string) => new Date(`2026-12-29T${hhmm}:00Z`);
const fault = (over: Partial<OpenFault> = {}): OpenFault => ({
  id: 'f1',
  kind: 'stuck',
  driverId: 'bekzod',
  vehicleId: 'v1',
  vehicleName: 'Damas 4',
  plateNumber: null,
  note: null,
  lat: null,
  lng: null,
  createdAt: at('09:20'),
  stuckAt: at('09:20'),
  decision: null,
  deskClosedAt: null,
  driverFreedAt: null,
  handoffs: [],
  ...over,
});
const hand = (
  orderId: string,
  status: FaultHandoff['status'],
  decided?: string,
): FaultHandoff => ({
  id: `h-${orderId}`,
  orderId,
  leg: 'delivery',
  toDriverId: 'davron',
  toDriverName: 'Davron',
  createdAt: at('09:25'),
  startedAt: null,
  status,
  decidedAt: decided ? at(decided) : null,
});
const o = (
  orderId: string,
  phase: BreakdownOrder['phase'],
  step: BreakdownOrder['step'],
  upcoming = false,
): BreakdownOrder => ({ orderId, phase, step, upcoming });
const ids = (list: BreakdownOrder[]) => list.map((x) => x.orderId);

const orders = [
  o('p1', 'pickup', 'in_van'),
  o('d1', 'delivery', 'in_van'),
  o('d2', 'delivery', 'en_route'),
  o('a1', 'pickup', 'assigned'),
  o('a2', 'pickup', 'en_route'),
  o('done', 'pickup', 'handed_over'),
  o('tomorrow', 'delivery', 'in_van', true),
];

describe('mashina buzilganda ofis ishi', () => {
  it('mashinadagi va oldindagi ajratiladi; topshirilgani va ertangisi kirmaydi', () => {
    const w = breakdownWork(fault(), orders)!;
    expect(ids(w.cargo)).toEqual(['p1', 'd1', 'd2']);
    expect(ids(w.ahead)).toEqual(['a1', 'a2']);
  });

  it('hamkasbi oladigani ofis ishidan chiqadi', () => {
    const w = breakdownWork(
      fault({ handoffs: [hand('d1', 'pending')] }),
      orders,
    )!;
    expect(ids(w.cargo)).toEqual(['p1', 'd2']);
    expect(ids(w.rescued)).toEqual(['d1']);
  });

  it('sig‘magani ofisga qaytadi va vaqt yangidan boshlanadi', () => {
    const w = breakdownWork(
      fault({ handoffs: [hand('d1', 'left', '09:52')] }),
      [orders[1]],
    )!;
    expect(w.left).toBe(1);
    expect(w.since).toEqual(at('09:52'));
  });

  it('boshqa mashinaga o‘tgan yoki mijozlarga yangi vaqt berilgan — ish yo‘q', () => {
    expect(
      breakdownWork(fault({ driverFreedAt: at('09:40') }), orders),
    ).toBeNull();
    expect(
      breakdownWork(fault({ deskClosedAt: at('09:40') }), orders),
    ).toBeNull();
  });

  it('xavfli: javobgacha ofis ishi yo‘q; «tsexga qaytsin» da faqat oldindagilar', () => {
    expect(breakdownWork(fault({ kind: 'unsafe' }), orders)).toBeNull();
    const w = breakdownWork(
      fault({ kind: 'unsafe', decision: 'return' }),
      orders,
    )!;
    expect(w.cargo).toEqual([]);
    expect(ids(w.ahead)).toEqual(['a1', 'a2']);
  });

  it('kichik nosozlik haydovchini to‘xtatmaydi', () => {
    expect(blocksDriver(fault({ kind: 'minor' }))).toBe(false);
    expect(blocksDriver(fault())).toBe(true);
    expect(blocksDriver(fault({ driverFreedAt: at('09:40') }))).toBe(false);
  });
});
