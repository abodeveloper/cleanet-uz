import { join } from 'path';
import { DataSource } from 'typeorm';
import { PlatformOutboxService } from './platform-outbox.service';
import { OutboxConsumer } from '../../common/outbox/outbox-consumer';
import { EventOutbox } from '../../entities/event-outbox.entity';
import { OrderActivityLog } from '../../entities/order-activity-log.entity';
import { Company } from '../../entities/company.entity';
import { Customer } from '../../entities/customer.entity';
import { Order } from '../../entities/order.entity';
import {
  OrderActivityType,
  OrderLifecycleStatus,
  OutboxStatus,
} from '../../common/enums';

/**
 * Navbat holati sahifasining ma'lumot qatlami.
 *
 * Bu testlar SODDA ko'rinadi, lekin ular bo'lmaganda haqiqiy xato o'tib
 * ketgan edi: `orderBy` da ustun nomi (`created_at`) yozilgan edi va
 * TypeORM query builder entity property (`createdAt`) kutadi — endpoint
 * 500 qaytarardi. Unit test emas, HAQIQIY so'rov kerak.
 */
const DB = {
  host: process.env.DB_HOST ?? '127.0.0.1',
  port: Number(process.env.DB_PORT ?? 5433),
  username: process.env.DB_USERNAME ?? 'postgres',
  password: process.env.DB_PASSWORD ?? 'postgres',
  // Har int-testning O'Z bazasi: hammasi `dropSchema` bilan ishlaydi va bitta
  // bazani ulashganda parallel yugurishda bir-birining sxemasini o'chirardi.
  database: `${process.env.TEST_DB_NAME ?? 'cleanet_erp_test'}_platform_outbox`,
};

const COMPANY = '11111111-1111-1111-1111-111111111111';
const CUSTOMER = '55555555-5555-5555-5555-555555555555';

let ds: DataSource;
let service: PlatformOutboxService;
let logId: string;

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

async function makeRow(
  status: OutboxStatus,
  consumer = OutboxConsumer.NOTIFICATIONS,
  lastError: string | null = null,
): Promise<EventOutbox> {
  const repo = ds.getRepository(EventOutbox);
  return repo.save(
    repo.create({
      companyId: COMPANY,
      activityLogId: logId,
      consumer,
      status,
      attempts: status === OutboxStatus.FAILED ? 5 : 0,
      nextAttemptAt: new Date(),
      lastError,
      deliveredAt: status === OutboxStatus.DELIVERED ? new Date() : null,
    }),
  );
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
  service = new PlatformOutboxService(ds.getRepository(EventOutbox));

  await ds
    .getRepository(Company)
    .save(ds.getRepository(Company).create({ id: COMPANY, name: 'Test' }));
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
      orderNumber: 900,
      customerId: CUSTOMER,
      status: OrderLifecycleStatus.PENDING,
      subtotalAmount: '0.00',
      totalAmount: '0.00',
      paidAmount: '0.00',
    }),
  );
  const log = await ds.getRepository(OrderActivityLog).save(
    ds.getRepository(OrderActivityLog).create({
      companyId: COMPANY,
      orderId: order.id,
      activityType: OrderActivityType.ORDER_CREATED,
    }),
  );
  logId = log.id;
}, 60000);

afterAll(async () => {
  if (ds?.isInitialized) await ds.destroy();
});

beforeEach(async () => {
  // TypeORM bo'sh shartli `delete` ni rad etadi — query builder ishlatamiz.
  await ds.getRepository(EventOutbox).createQueryBuilder().delete().execute();
});

describe('Navbat holati', () => {
  it('bajarilmagan qatorlarni holat bo‘yicha sanaydi', async () => {
    await makeRow(OutboxStatus.PENDING);
    await makeRow(OutboxStatus.FAILED, OutboxConsumer.QUALITY_FOLLOW_UP);
    await makeRow(OutboxStatus.DELIVERED, OutboxConsumer.SALES_FOLLOW_UP);

    const health = await service.health();
    expect(health.pending).toBe(1);
    expect(health.failed).toBe(1);
    // Bajarilgan qator hisobga kirmaydi — u muammo emas.
    expect(health.processing).toBe(0);
  });

  it('eng eski bajarilmagan qatorning yoshini beradi', async () => {
    const row = await makeRow(OutboxStatus.PENDING);
    await ds
      .getRepository(EventOutbox)
      .update(
        { id: row.id },
        { createdAt: new Date(Date.now() - 90 * 60_000) },
      );

    const health = await service.health();
    expect(health.oldestPendingMinutes).toBeGreaterThanOrEqual(89);
  });

  it('qator bo‘lmasa yoshi null', async () => {
    expect((await service.health()).oldestPendingMinutes).toBeNull();
  });
});

describe('Bajarilmagan qatorlar ro‘yxati', () => {
  it('eng eskisi tepada va bajarilgan qatorlar chiqmaydi', async () => {
    // Har juft (jurnal yozuvi + iste'molchi) unikal — shuning uchun ikkinchi
    // qator boshqa iste'molchiga tegishli.
    await makeRow(OutboxStatus.DELIVERED, OutboxConsumer.NOTIFICATIONS);
    const failed = await makeRow(
      OutboxStatus.FAILED,
      OutboxConsumer.QUALITY_FOLLOW_UP,
      'xato',
    );

    const result = await service.findUnresolved({ page: 1, limit: 10 });
    expect(result.meta.total).toBe(1);
    expect(result.data[0].id).toBe(failed.id);
    expect(result.data[0].lastError).toBe('xato');
  });

  it('holat va iste’molchi bo‘yicha filtrlaydi', async () => {
    await makeRow(OutboxStatus.PENDING, OutboxConsumer.NOTIFICATIONS);
    await makeRow(OutboxStatus.FAILED, OutboxConsumer.QUALITY_FOLLOW_UP);

    const failedOnly = await service.findUnresolved({
      page: 1,
      limit: 10,
      status: OutboxStatus.FAILED,
    });
    expect(failedOnly.meta.total).toBe(1);

    const qualityOnly = await service.findUnresolved({
      page: 1,
      limit: 10,
      consumer: OutboxConsumer.QUALITY_FOLLOW_UP,
    });
    expect(qualityOnly.meta.total).toBe(1);
  });
});

describe('Qayta urinishga qo‘yish', () => {
  it('xato qatorni navbatga qaytaradi va hisobni tozalaydi', async () => {
    const failed = await makeRow(
      OutboxStatus.FAILED,
      undefined,
      'Telegram 502',
    );

    expect(await service.retry([failed.id])).toEqual({ retried: 1 });

    const after = await ds
      .getRepository(EventOutbox)
      .findOneOrFail({ where: { id: failed.id } });
    expect(after.status).toBe(OutboxStatus.PENDING);
    expect(after.attempts).toBe(0);
    expect(after.lastError).toBeNull();
  });

  it('bajarilgan qatorga tegmaydi', async () => {
    const delivered = await makeRow(OutboxStatus.DELIVERED);
    expect(await service.retry([delivered.id])).toEqual({ retried: 0 });
    expect(
      (
        await ds
          .getRepository(EventOutbox)
          .findOneOrFail({ where: { id: delivered.id } })
      ).status,
    ).toBe(OutboxStatus.DELIVERED);
  });

  it('bo‘sh ro‘yxatda hech narsa qilmaydi', async () => {
    expect(await service.retry([])).toEqual({ retried: 0 });
  });
});
