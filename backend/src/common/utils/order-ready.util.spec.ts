import * as fs from 'fs';
import * as path from 'path';
import { OrderFulfillmentMode, OrderLifecycleStatus as S } from '../enums';
import { effectiveDeadline } from './deadline-urgency.util';
import { nextReadyAt } from './order-ready.util';
import { OrderPromiseService } from '../services/order-promise.service';

/**
 * Tayyor bo'lish muddati sexning ishini o'lchaydi: buyurtma tayyor bo'lgach
 * muddat BAJARILGAN. Ilgari muddat yopilish bilan solishtirilardi va
 * omborda mijozni kutayotgan buyurtma har kuni «muddati o'tgan» edi.
 */
describe('buyurtma tayyorligi (ready_at)', () => {
  const now = new Date('2026-03-05T10:00:00.000Z');
  const items = (...s: S[]) => s.map((itemStatus) => ({ itemStatus }));
  const workshop = OrderFulfillmentMode.WORKSHOP;

  it('hamma buyum qadoqlangan — tayyor', () => {
    expect(
      nextReadyAt(
        {
          fulfillmentMode: workshop,
          readyAt: null,
          items: items(S.PACKAGED, S.IN_STORAGE),
        },
        now,
      ),
    ).toEqual(now);
  });

  it('birinchi tayyor bo‘lgan payt o‘zgarmaydi', () => {
    const first = new Date('2026-03-03T10:00:00.000Z');
    expect(
      nextReadyAt(
        {
          fulfillmentMode: workshop,
          readyAt: first,
          items: items(S.READY_FOR_DELIVERY),
        },
        now,
      ),
    ).toEqual(first);
  });

  it('biri hali yuvilmoqda — tayyor emas', () => {
    expect(
      nextReadyAt(
        {
          fulfillmentMode: workshop,
          readyAt: null,
          items: items(S.PACKAGED, S.WASHING),
        },
        now,
      ),
    ).toBeNull();
  });

  it('qayta yuvishga qaytdi — tayyorlik bekor', () => {
    expect(
      nextReadyAt(
        {
          fulfillmentMode: workshop,
          readyAt: new Date('2026-03-03T10:00:00.000Z'),
          items: items(S.QUEUED),
        },
        now,
      ),
    ).toBeNull();
  });

  it('mijoz qabul qilmay qaytgan (qabul kutilmoqda) — tayyorligicha qoladi', () => {
    const first = new Date('2026-03-03T10:00:00.000Z');
    expect(
      nextReadyAt(
        {
          fulfillmentMode: workshop,
          readyAt: first,
          items: items(S.PENDING_INTAKE),
        },
        now,
      ),
    ).toEqual(first);
  });

  it('chiqib ketgan buyum hisobga olinmaydi', () => {
    expect(
      nextReadyAt(
        {
          fulfillmentMode: workshop,
          readyAt: null,
          items: items(S.PACKAGED, S.CANCELLED, S.LOST),
        },
        now,
      ),
    ).toEqual(now);
  });

  it('joyida yuvishda tayyorlik yo‘q', () => {
    expect(
      nextReadyAt(
        {
          fulfillmentMode: OrderFulfillmentMode.ON_SITE,
          readyAt: null,
          items: items(S.COMPLETED),
        },
        now,
      ),
    ).toBeNull();
  });
});

describe('amaldagi muddat (effectiveDeadline)', () => {
  const promisedAt = new Date('2026-03-04T13:00:00.000Z');

  it('tayyor emas — tayyor bo‘lish muddati', () => {
    expect(
      effectiveDeadline({ fulfillmentMode: 'workshop', promisedAt }),
    ).toEqual(promisedAt);
  });

  it('tayyor, yetkazish rejasi yo‘q — muddat yo‘q', () => {
    expect(
      effectiveDeadline({
        fulfillmentMode: 'workshop',
        promisedAt,
        readyAt: new Date('2026-03-03T10:00:00.000Z'),
      }),
    ).toBeNull();
  });

  it('tayyor — yetkazish oralig‘ining OXIRI', () => {
    const end = new Date('2026-03-06T12:00:00.000Z');
    expect(
      effectiveDeadline({
        fulfillmentMode: 'workshop',
        promisedAt,
        readyAt: new Date('2026-03-03T10:00:00.000Z'),
        deliveryScheduledAt: new Date('2026-03-06T09:00:00.000Z'),
        deliveryWindowEnd: end,
        deliveryWindowKind: 'range',
      }),
    ).toEqual(end);
  });

  it('SQL aksi ham ready_at va oraliq oxiriga qaraydi', () => {
    const src = fs.readFileSync(
      path.join(__dirname, '../../modules/orders/order-query.service.ts'),
      'utf8',
    );
    const fn = src.slice(
      src.indexOf('effectiveDeadlineSql(alias'),
      src.indexOf('effectiveDeadlineSql(alias') + 800,
    );
    expect(fn).toMatch(/ready_at IS NOT NULL/);
    expect(fn).toMatch(/windowDeadlineSqlFor\(alias, 'delivery'\)/);
    expect(fn).not.toMatch(/COALESCE\(\$\{alias\}\.delivery_scheduled_at/);
  });

  it('muddat eslatmasi tayyor buyurtmaga ketmaydi', () => {
    const src = fs.readFileSync(
      path.join(
        __dirname,
        '../../modules/notifications/notification-scheduler.service.ts',
      ),
      'utf8',
    );
    const fn = src.slice(src.indexOf('private async promiseDeadlineReminders'));
    expect(fn.slice(0, 600)).toMatch(/readyAt: IsNull\(\)/);
  });
});

describe('tayyor buyurtmada muddat qayta hisoblanmaydi', () => {
  it('OrderPromiseService.refresh — readyAt bo‘lsa tegmaydi', async () => {
    const repo = { findOne: jest.fn() };
    const service = new OrderPromiseService(
      repo as unknown as ConstructorParameters<typeof OrderPromiseService>[0],
    );
    const promisedAt = new Date('2026-03-04T13:00:00Z');
    const order = {
      companyId: 'c',
      orderType: 'express',
      fulfillmentMode: 'workshop',
      pickedUpAt: new Date('2026-03-01T06:00:00Z'),
      promisedAt,
      promiseManual: false,
      readyAt: new Date('2026-03-03T10:00:00Z'),
    };
    expect(await service.refresh(order)).toBeNull();
    expect(order.promisedAt).toBe(promisedAt);
    expect(repo.findOne).not.toHaveBeenCalled();
  });
});
