import { join } from 'path';
import { DataSource } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { OutboxService } from './outbox.service';
import { OutboxEventsListener } from './outbox-events.listener';
import {
  OutboxConsumer,
  consumersFor,
  type OutboxHandler,
} from './outbox-consumer';
import {
  ORDER_ACTIVITY_EVENT,
  type OrderActivityEvent,
} from '../events/order-activity.event';
import { OrderActivityLogService } from '../services/order-activity-log.service';
import { TenantService } from '../services/tenant.service';
import { TenantContext } from '../context/tenant.context';
import { EventOutbox } from '../../entities/event-outbox.entity';
import { OrderActivityLog } from '../../entities/order-activity-log.entity';
import { Notification } from '../../entities/notification.entity';
import { NotificationsService } from '../../modules/notifications/notifications.service';
import { RealtimeStreamService } from '../services/realtime-stream.service';
import { Company } from '../../entities/company.entity';
import { Customer } from '../../entities/customer.entity';
import { Order } from '../../entities/order.entity';
import { User } from '../../entities/user.entity';
import {
  NotificationCategory,
  OrderActivityType,
  OrderLifecycleStatus,
  OutboxStatus,
  UserRole,
} from '../enums';

/**
 * Hodisa navbati (transactional outbox) — YETKAZISH KAFOLATI testlari.
 *
 * Tekshiriladigan va'da: jurnalga hodisa yozilgan bo'lsa, undan chiqadigan
 * ish YO bajariladi, YO navbatda ko'rinib turadi. Jimgina yo'qolish —
 * ilgari shunday bo'lardi — endi bo'lmasligi kerak.
 *
 * Handler'lar ATAYLAB stub: mavzu — navbat mexanikasi, ish mazmuni emas
 * (uning o'z testlari bor).
 */
const DB = {
  host: process.env.DB_HOST ?? '127.0.0.1',
  port: Number(process.env.DB_PORT ?? 5433),
  username: process.env.DB_USERNAME ?? 'postgres',
  password: process.env.DB_PASSWORD ?? 'postgres',
  // Har int-testning O'Z bazasi: hammasi `dropSchema` bilan ishlaydi va bitta
  // bazani ulashganda parallel yugurishda bir-birining sxemasini o'chirardi.
  database: `${process.env.TEST_DB_NAME ?? 'cleanet_erp_test'}_outbox`,
};

const COMPANY = '11111111-1111-1111-1111-111111111111';
const ACTOR = '22222222-2222-2222-2222-222222222222';
const RECIPIENT = '33333333-3333-3333-3333-333333333333';
const CUSTOMER = '55555555-5555-5555-5555-555555555555';

let ds: DataSource;
let outbox: OutboxService;
let activityLog: OrderActivityLogService;
let emitter: EventEmitter2;
let orderId: string;
let orderSeq = 700;

/** Har bir iste'molchining bajarilgan ishi — testda kuzatiladi. */
let handled: Record<OutboxConsumer, jest.Mock>;
/** Tez yo'l ATAYLAB test bo'yicha yoqiladi (aks holda nazorat yo'qoladi). */
let fastPath = false;
let pendingListener: Promise<void> | null = null;

function asActor<T>(fn: () => Promise<T>): Promise<T> {
  return TenantContext.run(
    { companyId: COMPANY, userId: ACTOR, role: UserRole.OPERATOR },
    fn,
  );
}

async function ensureTestDatabase(): Promise<void> {
  const admin = new DataSource({
    type: 'postgres',
    host: DB.host,
    port: DB.port,
    username: DB.username,
    password: DB.password,
    database: 'postgres',
  });
  await admin.initialize();
  const exists = await admin.query(
    'SELECT 1 FROM pg_database WHERE datname = $1',
    [DB.database],
  );
  if (exists.length === 0) {
    await admin.query(`CREATE DATABASE "${DB.database}"`);
  }
  await admin.destroy();
}

/** Jurnalga yozadi va yaratilgan navbat qatorlarini qaytaradi. */
async function logActivity(
  activityType = OrderActivityType.ORDER_CREATED,
): Promise<EventOutbox[]> {
  const saved = await asActor(() =>
    activityLog.log({
      orderId,
      activityType,
      performedById: ACTOR,
      performedByRole: UserRole.OPERATOR,
    }),
  );
  return ds
    .getRepository(EventOutbox)
    .find({ where: { activityLogId: saved.id }, order: { consumer: 'ASC' } });
}

async function readRow(id: string): Promise<EventOutbox> {
  const row = await ds.getRepository(EventOutbox).findOne({ where: { id } });
  if (!row) throw new Error('Qator topilmadi');
  return row;
}

/** Qatorni «muddati keldi» holatiga keltiradi (backoff kutmaslik uchun). */
async function makeDue(id: string): Promise<void> {
  await ds
    .getRepository(EventOutbox)
    .update({ id }, { nextAttemptAt: new Date(Date.now() - 60_000) });
}

function stubHandler(consumer: OutboxConsumer): OutboxHandler {
  return {
    consumer,
    handle: (event: OrderActivityEvent) =>
      handled[consumer](event) as Promise<void>,
  };
}

beforeAll(async () => {
  await ensureTestDatabase();
  ds = new DataSource({
    type: 'postgres',
    host: DB.host,
    port: DB.port,
    username: DB.username,
    password: DB.password,
    database: DB.database,
    entities: [join(__dirname, '../../entities/*.entity.{ts,js}')],
    synchronize: true,
    dropSchema: true,
  });
  await ds.initialize();

  handled = {
    [OutboxConsumer.NOTIFICATIONS]: jest.fn(),
    [OutboxConsumer.QUALITY_FOLLOW_UP]: jest.fn(),
    [OutboxConsumer.SALES_FOLLOW_UP]: jest.fn(),
  };

  emitter = new EventEmitter2();
  activityLog = new OrderActivityLogService(
    ds.getRepository(OrderActivityLog),
    ds.getRepository(EventOutbox),
    new TenantService(),
    emitter,
  );

  outbox = new OutboxService(
    ds.getRepository(EventOutbox),
    ds.getRepository(OrderActivityLog),
    Object.values(OutboxConsumer).map(stubHandler),
  );

  const listener = new OutboxEventsListener(outbox);
  emitter.on(ORDER_ACTIVITY_EVENT, (e: OrderActivityEvent) => {
    if (!fastPath) return;
    pendingListener = listener.handleOrderActivity(e);
  });

  await ds
    .getRepository(Company)
    .save(ds.getRepository(Company).create({ id: COMPANY, name: 'Test' }));
  await ds.getRepository(User).save([
    ds.getRepository(User).create({
      id: ACTOR,
      companyId: COMPANY,
      fullName: 'Operator',
      phone: '+998900000001',
      passwordHash: 'x',
      role: UserRole.OPERATOR,
    }),
    ds.getRepository(User).create({
      id: RECIPIENT,
      companyId: COMPANY,
      fullName: 'Rahbar',
      phone: '+998900000002',
      passwordHash: 'x',
      role: UserRole.COMPANY_ADMIN,
    }),
  ]);
  await ds.getRepository(Customer).save(
    ds.getRepository(Customer).create({
      id: CUSTOMER,
      companyId: COMPANY,
      fullName: 'Mijoz',
      phoneNumber: '+998911111111',
    }),
  );
  const order = await ds.getRepository(Order).save(
    ds.getRepository(Order).create({
      companyId: COMPANY,
      orderNumber: orderSeq++,
      customerId: CUSTOMER,
      status: OrderLifecycleStatus.PENDING,
      subtotalAmount: '0.00',
      totalAmount: '0.00',
      paidAmount: '0.00',
    }),
  );
  orderId = order.id;
}, 60000);

afterAll(async () => {
  if (ds?.isInitialized) await ds.destroy();
});

beforeEach(() => {
  fastPath = false;
  pendingListener = null;
  for (const fn of Object.values(handled)) {
    fn.mockReset().mockResolvedValue(undefined);
  }
});

// ===========================================================================

describe('Iste’molchi tanlash', () => {
  it('bildirishnoma har hodisada qator oladi', () => {
    expect(consumersFor(OrderActivityType.ITEM_STATUS_CHANGED)).toEqual([
      OutboxConsumer.NOTIFICATIONS,
    ]);
  });

  it('sifat qo‘ng‘irog‘i faqat yetkazish hodisalarida', () => {
    expect(consumersFor(OrderActivityType.DELIVERY_COMPLETED)).toContain(
      OutboxConsumer.QUALITY_FOLLOW_UP,
    );
    expect(consumersFor(OrderActivityType.ORDER_CLOSED)).toContain(
      OutboxConsumer.QUALITY_FOLLOW_UP,
    );
    expect(consumersFor(OrderActivityType.ORDER_CREATED)).not.toContain(
      OutboxConsumer.QUALITY_FOLLOW_UP,
    );
  });

  it('sotuv konversiyasi faqat buyurtma ochilganda', () => {
    expect(consumersFor(OrderActivityType.ORDER_CREATED)).toContain(
      OutboxConsumer.SALES_FOLLOW_UP,
    );
    expect(consumersFor(OrderActivityType.DELIVERY_COMPLETED)).not.toContain(
      OutboxConsumer.SALES_FOLLOW_UP,
    );
  });
});

describe('Navbatga tushish', () => {
  it('jurnal yozuvi qiziquvchi iste’molchilarga qator qo‘yadi', async () => {
    const rows = await logActivity(OrderActivityType.ORDER_CREATED);
    expect(rows.map((r) => r.consumer).sort()).toEqual(
      [OutboxConsumer.NOTIFICATIONS, OutboxConsumer.SALES_FOLLOW_UP].sort(),
    );
    for (const row of rows) {
      expect(row.status).toBe(OutboxStatus.PENDING);
      expect(row.attempts).toBe(0);
    }
  });

  it('qiziqmagan iste’molchiga qator yozilmaydi', async () => {
    const rows = await logActivity(OrderActivityType.ITEM_STATUS_CHANGED);
    expect(rows).toHaveLength(1);
    expect(rows[0].consumer).toBe(OutboxConsumer.NOTIFICATIONS);
  });

  it('tranzaksiya orqaga qaytsa navbatga ham tushmaydi', async () => {
    const before = await ds.getRepository(EventOutbox).count();
    await expect(
      asActor(() =>
        ds.transaction(async (manager) => {
          await activityLog.log(
            {
              orderId,
              activityType: OrderActivityType.ORDER_CREATED,
              performedById: ACTOR,
              performedByRole: UserRole.OPERATOR,
            },
            manager,
          );
          throw new Error('biznes xatosi');
        }),
      ),
    ).rejects.toThrow('biznes xatosi');
    expect(await ds.getRepository(EventOutbox).count()).toBe(before);
  });
});

describe('Bajarish', () => {
  it('muvaffaqiyatli bajarish qatorni yopadi', async () => {
    const [row] = await logActivity(OrderActivityType.ITEM_STATUS_CHANGED);
    await outbox.processByActivityId(row.activityLogId);

    const after = await readRow(row.id);
    expect(after.status).toBe(OutboxStatus.DELIVERED);
    expect(after.deliveredAt).not.toBeNull();
    expect(after.attempts).toBe(1);
    expect(handled[OutboxConsumer.NOTIFICATIONS]).toHaveBeenCalledTimes(1);
  });

  it('handler jurnal yozuvidan tiklangan hodisani oladi', async () => {
    const [row] = await logActivity(OrderActivityType.ITEM_STATUS_CHANGED);
    await outbox.processByActivityId(row.activityLogId);

    const [event] = handled[OutboxConsumer.NOTIFICATIONS].mock
      .calls[0] as OrderActivityEvent[];
    expect(event.activityLogId).toBe(row.activityLogId);
    expect(event.orderId).toBe(orderId);
    expect(event.performedById).toBe(ACTOR);
  });
});

describe('Iste’molchilar bir-biridan ajratilgan', () => {
  it('bittasi yiqilsa boshqasi baribir bajariladi', async () => {
    handled[OutboxConsumer.NOTIFICATIONS].mockRejectedValue(
      new Error('bildirishnoma yiqildi'),
    );
    const rows = await logActivity(OrderActivityType.ORDER_CREATED);
    await outbox.processByActivityId(rows[0].activityLogId);

    const byConsumer = new Map(
      (
        await ds
          .getRepository(EventOutbox)
          .find({ where: { activityLogId: rows[0].activityLogId } })
      ).map((r) => [r.consumer, r]),
    );

    // Sotuv konversiyasi bildirishnomaning xatosidan zarar ko'rmaydi.
    expect(byConsumer.get(OutboxConsumer.SALES_FOLLOW_UP)?.status).toBe(
      OutboxStatus.DELIVERED,
    );
    expect(byConsumer.get(OutboxConsumer.NOTIFICATIONS)?.status).toBe(
      OutboxStatus.PENDING,
    );
    expect(handled[OutboxConsumer.SALES_FOLLOW_UP]).toHaveBeenCalledTimes(1);
  });
});

describe('Xatolik va qayta urinish', () => {
  it('bajarish uzilsa ish YO‘QOLMAYDI — navbatda qoladi', async () => {
    handled[OutboxConsumer.NOTIFICATIONS].mockRejectedValue(
      new Error('kanal ishlamadi'),
    );
    const [row] = await logActivity(OrderActivityType.ITEM_STATUS_CHANGED);
    await outbox.processByActivityId(row.activityLogId);

    const after = await readRow(row.id);
    expect(after.status).toBe(OutboxStatus.PENDING);
    expect(after.attempts).toBe(1);
    expect(after.lastError).toContain('kanal ishlamadi');
    expect(after.nextAttemptAt.getTime()).toBeGreaterThan(Date.now());
  });

  it('zaxira yo‘l (cron) bajarilmagan qatorni qayta uradi', async () => {
    handled[OutboxConsumer.NOTIFICATIONS].mockRejectedValueOnce(
      new Error('vaqtinchalik uzilish'),
    );
    const [row] = await logActivity(OrderActivityType.ITEM_STATUS_CHANGED);
    await outbox.processByActivityId(row.activityLogId);
    expect((await readRow(row.id)).status).toBe(OutboxStatus.PENDING);

    await makeDue(row.id);
    await outbox.drainDue();

    const after = await readRow(row.id);
    expect(after.status).toBe(OutboxStatus.DELIVERED);
    expect(after.attempts).toBe(2);
  });

  it('urinishlar tugagach qator FAILED bo‘ladi — jimgina yo‘qolmaydi', async () => {
    handled[OutboxConsumer.NOTIFICATIONS].mockRejectedValue(
      new Error('doimiy xato'),
    );
    const [row] = await logActivity(OrderActivityType.ITEM_STATUS_CHANGED);
    for (let i = 0; i < 6; i++) {
      await makeDue(row.id);
      await outbox.drainDue();
    }

    const after = await readRow(row.id);
    expect(after.status).toBe(OutboxStatus.FAILED);
    expect(after.lastError).toContain('doimiy xato');
    expect(after.attempts).toBeGreaterThanOrEqual(5);
  });

  it('FAILED qator qayta olinmaydi', async () => {
    handled[OutboxConsumer.NOTIFICATIONS].mockRejectedValue(
      new Error('doimiy xato'),
    );
    const [row] = await logActivity(OrderActivityType.ITEM_STATUS_CHANGED);
    for (let i = 0; i < 6; i++) {
      await makeDue(row.id);
      await outbox.drainDue();
    }
    const attemptsAtFailure = (await readRow(row.id)).attempts;

    handled[OutboxConsumer.NOTIFICATIONS].mockResolvedValue(undefined);
    await makeDue(row.id);
    await outbox.drainDue();

    const after = await readRow(row.id);
    expect(after.status).toBe(OutboxStatus.FAILED);
    expect(after.attempts).toBe(attemptsAtFailure);
  });
});

describe('Takrorlanmaslik', () => {
  it('ikki yo‘l bir vaqtda kelsa faqat bittasi bajaradi', async () => {
    const [row] = await logActivity(OrderActivityType.ITEM_STATUS_CHANGED);
    await Promise.all([
      outbox.processByActivityId(row.activityLogId),
      outbox.processByActivityId(row.activityLogId),
      outbox.processByActivityId(row.activityLogId),
    ]);

    expect(handled[OutboxConsumer.NOTIFICATIONS]).toHaveBeenCalledTimes(1);
    expect((await readRow(row.id)).status).toBe(OutboxStatus.DELIVERED);
  });

  it('bajarilgan qator qayta ishlanmaydi', async () => {
    const [row] = await logActivity(OrderActivityType.ITEM_STATUS_CHANGED);
    await outbox.processByActivityId(row.activityLogId);
    await outbox.processByActivityId(row.activityLogId);
    await outbox.drainDue();

    expect(handled[OutboxConsumer.NOTIFICATIONS]).toHaveBeenCalledTimes(1);
  });

  it('bir xil hodisadan bir odamga ikkinchi ichki xabar yozilmaydi', async () => {
    // Bildirishnoma handler'ining qayta urinishi xavfsiz bo‘lishining asosi —
    // bazadagi qisman unikal indeks.
    const repo = ds.getRepository(Notification);
    const [row] = await logActivity(OrderActivityType.ITEM_STATUS_CHANGED);
    const base = {
      companyId: COMPANY,
      recipientId: RECIPIENT,
      category: NotificationCategory.ORDER,
      type: 'test_event',
      title: 'Sinov',
      sourceActivityId: row.activityLogId,
    };
    await repo.save(repo.create(base));
    await expect(repo.save(repo.create(base))).rejects.toThrow();
    expect(
      await repo.count({ where: { sourceActivityId: row.activityLogId } }),
    ).toBe(1);
  });
});

describe('Tez yo‘l (tinglovchi)', () => {
  it('jurnalga yozish o‘zi bajarishni ishga tushiradi', async () => {
    fastPath = true;
    const [row] = await logActivity(OrderActivityType.ITEM_STATUS_CHANGED);
    await pendingListener;

    expect((await readRow(row.id)).status).toBe(OutboxStatus.DELIVERED);
    expect(handled[OutboxConsumer.NOTIFICATIONS]).toHaveBeenCalledTimes(1);
  });

  it('tinglovchi ishlamasa qator navbatda qoladi va cron uni oladi', async () => {
    handled[OutboxConsumer.NOTIFICATIONS].mockRejectedValueOnce(
      new Error('tinglovchi yiqildi'),
    );
    fastPath = true;
    const [row] = await logActivity(OrderActivityType.ITEM_STATUS_CHANGED);
    await pendingListener;
    expect((await readRow(row.id)).status).toBe(OutboxStatus.PENDING);

    await makeDue(row.id);
    await outbox.drainDue();
    expect((await readRow(row.id)).status).toBe(OutboxStatus.DELIVERED);
  });
});

describe('Tozalash', () => {
  it('bajarilgan eski qatorlar o‘chadi, FAILED qoladi', async () => {
    const [delivered] = await logActivity(
      OrderActivityType.ITEM_STATUS_CHANGED,
    );
    await outbox.processByActivityId(delivered.activityLogId);

    handled[OutboxConsumer.NOTIFICATIONS].mockRejectedValue(
      new Error('doimiy xato'),
    );
    const [failed] = await logActivity(OrderActivityType.ITEM_STATUS_CHANGED);
    for (let i = 0; i < 6; i++) {
      await makeDue(failed.id);
      await outbox.drainDue();
    }

    await ds
      .getRepository(EventOutbox)
      .update(
        { id: delivered.id },
        { deliveredAt: new Date(Date.now() - 30 * 24 * 3600_000) },
      );
    await outbox.pruneDelivered();

    expect(
      await ds
        .getRepository(EventOutbox)
        .findOne({ where: { id: delivered.id } }),
    ).toBeNull();
    expect((await readRow(failed.id)).status).toBe(OutboxStatus.FAILED);
  });
});


// ===========================================================================
// ICHKI XABAR YOZISH — takrorlanmaslik yo'li
// ===========================================================================

describe('Ichki xabar yozish (idempotent yo‘l)', () => {
  /**
   * Regressiya: `sourceActivityId` bilan yozishda `returning('*')` ning XOM
   * qatori ishlatilardi. Xom qatorda ustun nomlari bazadagidek
   * (`created_at`) va sana STRING bo'lib keladi, shuning uchun DTO yasashda
   * `createdAt.toISOString()` yiqilardi.
   *
   * Oqibati jimgina emas edi, lekin ko'rinmasdi: xabar bazaga YOZILARDI,
   * so'ng ekranga uzatish va push yiqilardi — navbat qatori esa «pending»
   * bo'lib qolib, har urinishda yana bitta oluvchiga yozib, yana yiqilardi.
   */
  function makeService(): {
    service: NotificationsService;
    pushed: unknown[];
  } {
    const pushed: unknown[] = [];
    const stream = {
      pushToUser: (_id: string, payload: unknown) => pushed.push(payload),
    } as unknown as RealtimeStreamService;

    const service = new NotificationsService(
      ds.getRepository(Notification),
      ds.getRepository(User),
      ds.getRepository(Company),
      stream,
      // Tashqi kanal va push — bu to'plamning mavzusi emas.
      { dispatch: () => Promise.resolve(undefined) } as never,
      // Mavzu sozlamasi: hammasi yoqilgan.
      {
        isTypeEnabled: () => Promise.resolve(true),
        isEnabled: () => Promise.resolve(false),
      } as never,
      { sendToUser: () => Promise.resolve(undefined) } as never,
      // Shaxsiy sozlama: hech kim o'zgartirmagan.
      { forRecipients: () => Promise.resolve(new Map()) } as never,
    );
    return { service, pushed };
  }

  it('manba bog‘lanishi bilan yozganda YIQILMAYDI va ekranga uzatadi', async () => {
    const { service, pushed } = makeService();
    const logId = (await logActivity())[0].activityLogId;

    await service.deliver(
      COMPANY,
      [
        {
          recipientId: RECIPIENT,
          category: NotificationCategory.ORDER,
          type: 'regress_check',
          title: 'Sinov',
          body: null,
          data: null,
        },
      ],
      [],
      null,
      logId,
    );

    const rows = await ds
      .getRepository(Notification)
      .find({ where: { sourceActivityId: logId } });
    expect(rows).toHaveLength(1);
    // Eng muhimi: uzatish ham ishladi (ilgari shu yerda yiqilardi).
    expect(pushed).toHaveLength(1);
  });

  it('qayta urinishda takror yozmaydi va takror uzatmaydi', async () => {
    const { service, pushed } = makeService();
    const logId = (await logActivity())[0].activityLogId;
    const routed = [
      {
        recipientId: RECIPIENT,
        category: NotificationCategory.ORDER,
        type: 'regress_retry',
        title: 'Sinov',
        body: null,
        data: null,
      },
    ];

    await service.deliver(COMPANY, routed, [], null, logId);
    await service.deliver(COMPANY, routed, [], null, logId);

    expect(
      await ds
        .getRepository(Notification)
        .count({ where: { sourceActivityId: logId } }),
    ).toBe(1);
    expect(pushed).toHaveLength(1);
  });
});
