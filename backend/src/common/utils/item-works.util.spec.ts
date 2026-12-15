import { OrderFulfillmentMode, OrderLifecycleStatus, UserRole } from '../enums';
import {
  homeWorkPay,
  nextWork,
  requiredWorks,
  workDoers,
} from './item-works.util';
import type { OrderServiceAddon, ServiceAddon } from './service-addons.util';

const hang: ServiceAddon = {
  id: 'h',
  name: 'Ilish',
  price: 5000,
  leg: 'delivery',
  pay: 4000,
};
const collect: ServiceAddon = {
  id: 'c',
  name: 'Yig‘ib olish',
  price: 0,
  leg: 'pickup',
  always: true,
  pay: 1000,
};
const iron: ServiceAddon = {
  id: 'i',
  name: 'Dazmol',
  price: 0,
  leg: 'after_wash',
  always: true,
  pay: 3000,
};
const picked: OrderServiceAddon = {
  serviceId: 's',
  addonId: 'h',
  name: 'Ilish',
  price: '5000.00',
  leg: 'delivery',
};
const workshop = { fulfillmentMode: OrderFulfillmentMode.WORKSHOP };

describe('Qo‘shimcha ishlar qoidasi', () => {
  it('doim qilinadigani va mijoz tanlagani; joyida yuvishda yo‘q', () => {
    const names = (order: Parameters<typeof requiredWorks>[2]) =>
      requiredWorks('s', [collect, iron, hang], order).map((w) => w.name);
    expect(names(workshop)).toEqual(['Yig‘ib olish', 'Dazmol']);
    expect(names({ ...workshop, serviceAddons: [picked] })).toContain('Ilish');
    expect(names({ fulfillmentMode: OrderFulfillmentMode.ON_SITE })).toEqual(
      [],
    );
    // Katalogdan o'chgan bo'lsa ham mijoz bilan kelishilgani qoladi.
    expect(
      requiredWorks('s', [], { ...workshop, serviceAddons: [picked] }),
    ).toMatchObject([{ id: 'h' }]);
  });

  it('haydovchi haqi donaga: so‘ralgani va doimiysi, boshqa bosqich qo‘shilmaydi', () => {
    const items = [
      {
        serviceId: 's',
        quantity: 3,
        service: { addons: [collect, iron, hang] },
      },
    ];
    expect(homeWorkPay('pickup', items, workshop)).toEqual({
      amount: 3000,
      names: ['Yig‘ib olish'],
    });
    expect(homeWorkPay('delivery', items, workshop)).toBeNull();
    expect(
      homeWorkPay('delivery', items, { ...workshop, serviceAddons: [picked] }),
    ).toEqual({
      amount: 12000,
      names: ['Ilish'],
    });
  });

  it('ish o‘z bosqichida chiqadi, tugagani qaytmaydi', () => {
    const required = requiredWorks('s', [iron], workshop);
    const done = {
      addonId: 'i',
      name: 'Dazmol',
      leg: 'after_wash',
      doneAt: new Date(),
    };
    expect(nextWork(OrderLifecycleStatus.QUEUED, required, [])).toBeNull();
    expect(nextWork(OrderLifecycleStatus.WASHED, required, [])?.id).toBe('i');
    expect(nextWork(OrderLifecycleStatus.WASHED, required, [done])).toBeNull();
  });

  it('hech kimga biriktirilmagan ish yonidagi bosqichdagilarda', () => {
    const w = { id: 'w', role: UserRole.WASHER, workshopWorks: [] as string[] };
    const p = { id: 'p', role: UserRole.PACKAGER };
    const far = {
      id: 'f',
      role: UserRole.PACKAGER,
      workshopJobs: { pack: ['rotor'] },
    };
    const curtain = { categoryKey: 'parda', washLineId: 'nozik' };
    const lines = ['rotor', 'nozik'];
    const staff = [w, p, far];
    expect(workDoers(staff, iron, curtain, lines)).toEqual([p]);
    expect(
      workDoers(
        staff,
        { name: 'Chang qoqish', leg: 'before_wash' },
        curtain,
        lines,
      ),
    ).toEqual([w]);
    // Ruxsat buyum turiga: choyshab dazmoli pardaga o'tmaydi.
    w.workshopWorks = ['choyshab|dazmol'];
    expect(workDoers(staff, iron, curtain, lines)).toEqual([p]);
    w.workshopWorks = ['parda|dazmol'];
    expect(workDoers(staff, iron, curtain, lines)).toEqual([w]);
  });
});

describe('Qo‘shimcha ish buyumga (2026-12-10)', () => {
  const order = { ...workshop, serviceAddons: [picked] };

  it('buyumning o‘z ro‘yxati kelishuv o‘rniga turadi', () => {
    // Kelishuvda «Ilish» bor, lekin shu buyumga aytilmagan.
    expect(
      requiredWorks('s', [hang, iron], order, []).map((w) => w.id),
    ).toEqual(['i']);
    expect(
      requiredWorks('s', [hang, iron], order, [picked]).map((w) => w.id),
    ).toEqual(['h', 'i']);
  });

  it('NULL — eski yo‘l, kelishuvga ergashadi', () => {
    expect(
      requiredWorks('s', [hang, iron], order, null).map((w) => w.id),
    ).toEqual(['h', 'i']);
  });

  it('haydovchi haqi faqat ish aytilgan buyumdan', () => {
    const items = [
      {
        serviceId: 's',
        quantity: 1,
        addons: [picked],
        service: { addons: [hang] },
      },
      { serviceId: 's', quantity: 1, addons: [], service: { addons: [hang] } },
    ];
    expect(homeWorkPay('delivery', items, order)).toEqual({
      amount: 4000,
      names: ['Ilish'],
    });
  });
});
