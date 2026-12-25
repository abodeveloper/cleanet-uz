import {
  OrderFulfillmentMode,
  OrderLifecycleStatus as S,
} from '../../../common/enums';
import {
  orderStatusText,
  parseNamedStatusAsk,
  parseOrderStatusAsk,
  type OrderStatusFacts,
} from './order-status-ask';

const base: OrderStatusFacts = {
  orderNumber: 12,
  status: S.WASHING,
  fulfillmentMode: OrderFulfillmentMode.WORKSHOP,
  isUrgent: false,
  customerName: 'Kamola Nazarova',
  totalAmount: '408000.00',
  paidAmount: '100000.00',
  waivedAmount: '0.00',
  remainingAmount: '308000.00',
  promisedAt: '2026-12-23T13:00:00Z',
  readyAt: null,
  completedAt: null,
  cancelledAt: null,
  cancelReason: null,
  stageElapsedMinutes: 51 * 60,
  isDeliveryLate: false,
  pickupWhen: null,
  deliveryWhen: null,
  pickupDriver: null,
  deliveryDriver: null,
};
const now = new Date('2026-12-25T13:00:00Z');

describe('parseOrderStatusAsk', () => {
  it.each([
    ['№ 12 holati', '12'],
    ['№ 12 qayerda', '12'],
    ['12-buyurtma holati qanday?', '12'],
    ['№ 7 tayyormi?', '7'],
    ['№ 12 qachon tayyor bo‘ladi', '12'],
    ['№ 12 нима бўлди', '12'],
    ['menga № 3 holatini ayt', '3'],
  ])('%s', (said, ref) => expect(parseOrderStatusAsk(said)).toBe(ref));

  it.each([
    '№ 12 nega kechikyapti',
    '№ 12 tayyor bo‘lganda ayt',
    '№ 12 mijoziga yoz: gilam tayyor',
    '№ 12 holatini mijozga yubor',
    '№ 12 va № 13 holati, qaysi birinchi',
    '№ 12 ni shoshilinch qil',
    'buyurtmalar holati qanday',
    '№ 12 tayyor',
  ])('model yoki buyruq: %s', (said) =>
    expect(parseOrderStatusAsk(said)).toBeNull(),
  );
});

describe('orderStatusText', () => {
  it('xulosa oldin, muddati o‘tgani va qoldiq aniq', () => {
    const t = orderStatusText(base, { money: true, now })!;
    expect(t.split('\n')[0]).toBe(
      '**№ 12: yuvilmoqda**, shu holatda 2 kun 3 soat.',
    );
    expect(t).toContain('muddati o‘tgan');
    expect(t).toContain('2 kun oldin');
    expect(t).toContain('qoladi 308 000 so‘m');
  });
  it('dala xodimiga pul ko‘rsatilmaydi', () => {
    expect(orderStatusText(base, { money: false, now })).not.toContain('so‘m');
  });
  it('o‘lchanmagan buyurtma «to‘langan» emas, kechilgan summa qarz emas', () => {
    const zero = { totalAmount: '0', paidAmount: '0', remainingAmount: '0' };
    expect(
      orderStatusText({ ...base, ...zero }, { money: true, now }),
    ).toContain('hali hisoblanmagan');
    expect(
      orderStatusText(
        { ...base, waivedAmount: '308000', remainingAmount: '0' },
        { money: true, now },
      ),
    ).toContain('kechilgan 308 000 so‘m, qoladi 0 so‘m');
  });
  it('yakunlangan: muddat va kutish aytilmaydi', () => {
    const t = orderStatusText(
      { ...base, status: S.COMPLETED, completedAt: '2026-12-24T10:00:00Z' },
      { money: true, now },
    )!;
    expect(t).toContain('yakunlangan');
    expect(t).not.toMatch(/shu holatda|muddat/);
  });
  it('joyida yuvish — modelga', () => {
    expect(
      orderStatusText(
        { ...base, fulfillmentMode: OrderFulfillmentMode.ON_SITE },
        { money: true, now },
      ),
    ).toBeNull();
  });
});

describe('parseNamedStatusAsk', () => {
  it.each([
    ['Sardor To‘rayevning buyurtmasi qayerda', 'Sardor To‘rayevning'],
    ['mijoz so‘rayapti gilami qachon tayyor bo‘ladi ismi Jasur', 'Jasur'],
    ['Dilnoza Karimovaning buyurtmasi holati?', 'Dilnoza Karimovaning'],
  ])('%s', (said, name) => expect(parseNamedStatusAsk(said)).toBe(name));

  it.each([
    'Bekzod qayerda',
    'buyurtmalar holati qanday',
    'qaysi buyurtma tayyor',
    'Kamola nega buyurtmasini bekor qildi',
    'omborda nechta gilam bor',
  ])('modelga: %s', (said) => expect(parseNamedStatusAsk(said)).toBeNull());
});
