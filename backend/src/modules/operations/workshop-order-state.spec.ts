import type { ItemStart } from '../../common/utils/item-start.util';
import {
  compareOrderDay,
  orderDueOf,
  orderStateOf,
  type OrderStateItem,
} from './workshop-order-state';

const at = (day: number, time: string) =>
  new Date(`2026-12-${day}T${time}:00+05:00`);
const now = at(18, '12:00');

const start = (over: Partial<ItemStart> = {}): ItemStart => ({
  group: 'today',
  deadline: at(18, '18:00'),
  startBy: at(18, '15:10'),
  exact: true,
  dryingMinutes: null,
  ...over,
});
const item = (over: Partial<OrderStateItem> = {}): OrderStateItem => ({
  status: 'queued',
  step: 'wash_queue',
  readyBy: at(18, '15:00'),
  start: start(),
  known: true,
  waiting: true,
  ...over,
});
const ready = item({
  status: 'in_storage',
  step: null,
  readyBy: null,
  start: null,
  waiting: false,
});
const state = (items: OrderStateItem[], deadline: Date | null) =>
  orderStateOf(items, deadline, now);

describe('buyurtmaning kuni', () => {
  it('biznes kuni bo‘yicha; bugungi o‘tgan soat — kechikkan', () => {
    expect(orderDueOf(at(18, '11:00'), now)).toBe('overdue');
    expect(orderDueOf(at(18, '23:59'), now)).toBe('today');
    expect(orderDueOf(at(19, '00:00'), now)).toBe('tomorrow');
    expect(orderDueOf(at(19, '23:59'), now)).toBe('tomorrow');
    expect(orderDueOf(at(20, '00:00'), now)).toBe('later');
    expect(orderDueOf(null, now)).toBeNull();
    // Yarim kechadan keyin ham «ertaga» — bitta keyingi kun.
    expect(orderDueOf(at(19, '10:00'), at(18, '00:01'))).toBe('tomorrow');
  });
});

describe('buyurtmaning holati', () => {
  const today = at(18, '18:00');
  const tomorrow = at(19, '18:00');

  it('kechikkan va ulgurmaydigan — boshlash vaqtidan oldin aytiladi', () => {
    expect(state([ready, item()], at(18, '11:00')).type).toBe('overdue');
    expect(state([item({ readyBy: at(18, '18:30') })], today).type).toBe(
      'risk',
    );
    // Tayyor buyum hech narsani ushlab turmaydi.
    expect(state([ready], today).type).toBe('on_time');
    expect(state([item()], null).type).toBe('no_deadline');
  });

  it('navbatdagisi: eng erta soat, yarim soatga pastga', () => {
    expect(
      state(
        [item({ start: start({ startBy: at(18, '16:40') }) }), item()],
        today,
      ),
    ).toEqual({ type: 'start_by', startBy: at(18, '15:00').toISOString() });
  });

  it('soat noma’lum bo‘lsa aytilmaydi, o‘tgan soat ham', () => {
    expect(state([item({ start: start({ exact: false }) })], today)).toEqual({
      type: 'start_today',
      startBy: null,
    });
    expect(
      state([item({ start: start({ startBy: at(18, '12:20') }) })], today),
    ).toEqual({ type: 'start_now', startBy: null });
  });

  it('boshlangan yoki quriyotgan buyumga «boshlansin» deyilmaydi', () => {
    const drying = item({ step: 'drying', waiting: false });
    expect(state([drying], today).type).toBe('on_time');
    // «Ulguradi» — faqat qolgan hamma ishning me'yori ma'lum bo'lsa.
    expect(state([{ ...drying, known: false }], today).type).toBe('in_work');
  });

  it('cho‘zilib ketgan ishda «ulguradi» deyilmaydi: me’yori tugagan, qolgani noma’lum', () => {
    const packing = item({ step: 'packaging', waiting: false });
    expect(state([packing], today).type).toBe('on_time');
    expect(state([{ ...packing, known: false }], today).type).toBe('in_work');
  });

  it('keyingi kunlar', () => {
    const later = (over: Partial<ItemStart> = {}) =>
      item({
        start: start({ group: 'later', startBy: at(19, '11:00'), ...over }),
      });
    expect(state([later()], tomorrow).type).toBe('start_tomorrow');
    expect(state([later({ startBy: at(21, '11:00') })], tomorrow).type).toBe(
      'on_time',
    );
    expect(
      state([{ ...later({ exact: false }), known: false }], tomorrow).type,
    ).toBe('queued');
    // Ertangi, lekin bugun boshlanishi kerak.
    expect(state([item(), later()], tomorrow).type).toBe('start_by');
    // Qabul qilinmagan buyumning vaqti noma'lum — «ulguradi» deyilmaydi.
    const outside = item({
      status: 'pending_intake',
      step: null,
      start: null,
      readyBy: null,
      waiting: false,
    });
    expect(state([outside, later()], tomorrow).type).toBe('not_accepted');
  });

  it('tartib: kun, keyin nima qilish kerakligi, keyin soat', () => {
    const row = (due: 'today' | 'tomorrow', type: string, startBy = '') => ({
      due,
      state: { type, startBy: startBy || null } as never,
    });
    const rows = [
      row('tomorrow', 'risk'),
      row('today', 'on_time'),
      row('today', 'start_by', '15'),
      row('today', 'start_by', '11'),
      row('today', 'risk'),
    ];
    expect([...rows].sort(compareOrderDay)).toEqual([
      rows[4],
      rows[3],
      rows[2],
      rows[1],
      rows[0],
    ]);
  });
});
