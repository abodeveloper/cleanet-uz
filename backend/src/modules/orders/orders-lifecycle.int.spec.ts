import { Payment } from '../../entities/payment.entity';
import {
  PaymentMethod,
  PaymentStatus,
  PaymentType,
} from '../../common/enums';
import { PayrollService } from '../payroll/payroll.service';
import { WashLinesService } from '../services/wash-lines.service';
import { PlaceAreasService } from '../services/place-areas.service';
import { serviceGroupKey } from '../../common/settings/service-catalog';
import { workshopRecipients } from '../../common/utils/workshop-worker';
import { OrderQueryService } from './order-query.service';
import { ItemWorksService } from './item-works.service';
import { WorkshopLinesService } from './workshop-lines.service';
import { WorkshopTodayService } from './workshop-today.service';
import { NotificationReminder } from '../../entities/notification-reminder.entity';
import { NotificationSchedulerService } from '../notifications/notification-scheduler.service';
import type { RoutedNotification } from '../notifications/notification.types';
import { businessDateKey } from '../../common/utils/business-time.util';
import { OrderItemWork } from '../../entities/order-item-work.entity';
import { PromotionsService } from '../promotions/promotions.service';
import { ReferralRewardsService } from '../promotions/referral-rewards.service';
import {
  pendingFriendInvite,
  recordReferralVisit,
  referralCodeFor,
  referrerSummary,
} from '../promotions/referral-rule';
import { Promotion } from '../../entities/promotion.entity';
import { join } from 'path';
import { DataSource, In } from 'typeorm';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { OrdersService } from './orders.service';
import { forgetWorkshopPace } from '../../common/utils/workshop-pace.query';
import { TenantService } from '../../common/services/tenant.service';
import { TenantContext } from '../../common/context/tenant.context';
import { CompanyPermissionsService } from '../../common/services/company-permissions.service';
import { CompanyFieldRulesService } from '../../common/services/company-field-rules.service';
import { CompanyTimingsService } from '../../common/services/company-timings.service';
import { OrderPromiseService } from '../../common/services/order-promise.service';
import { OrderNumberService } from '../../common/services/order-number.service';
import { OrderLifecycleService } from '../../common/services/order-lifecycle.service';
import { OrderActivityLogService } from '../../common/services/order-activity-log.service';
import { OrderSupportService } from './order-support.service';
import { OperationsService } from '../operations/operations.service';
import { OrderOnSiteService } from './order-on-site.service';
import { OrderWorkshopService } from './order-workshop.service';
import { OrderIntakeService } from './order-intake.service';
import { OrderDeliveryService } from './order-delivery.service';
import { OrderLabelService } from './order-label.service';
import { ItemLabelEvent } from '../../entities/item-label-event.entity';
import { OrderActivityLog } from '../../entities/order-activity-log.entity';
import { EventOutbox } from '../../entities/event-outbox.entity';
import { ORDER_ACTIVITY_EVENT } from '../../common/events/order-activity.event';
import { Company } from '../../entities/company.entity';
import { Customer } from '../../entities/customer.entity';
import { Order } from '../../entities/order.entity';
import { OrderVisit } from '../../entities/order-visit.entity';
import { OrderItem } from '../../entities/order-item.entity';
import { OrderItemWasher } from '../../entities/order-item-washer.entity';
import { OrderItemPackager } from '../../entities/order-item-packager.entity';
import { OrderItemWorkLog } from '../../entities/order-item-work-log.entity';
import { OrderItemLossCase } from '../../entities/order-item-loss-case.entity';
import { LossCaseService } from '../losses/loss-case.service';
import { LossesService } from '../losses/losses.service';
import { Service } from '../../entities/service.entity';
import {
  ITEM_STEPS,
  ITEM_STEP_SQL,
  type ItemStep,
} from '../../common/utils/item-step.util';
import { pendingWorkSql } from '../../common/utils/item-works.util';
import { pieceWorksSql } from '../../common/utils/service-addons.util';
import { User } from '../../entities/user.entity';
import {
  CancelReasonCategory,
  LossCaseKind,
  LossCaseOutcome,
  LossCaseStatus,
  OrderActivityType,
  OrderIntakeReason,
  OrderLifecycleStatus,
  OrderLogisticsMode,
  ServiceUnitType,
  UserRole,
} from '../../common/enums';
import { AuthUser } from '../../common/interfaces/auth.interface';

/**
 * `OrdersService` — PUL va HOLAT o'tishlari uchun integration testlar.
 *
 * Nega aynan shu ikkisi: buyurtma summasi mijoz bilan nizoda dalil bo'ladi,
 * buyurtma holati esa butun sexning navbatini boshqaradi. Ikkalasi ham
 * `orders.service.ts` ning PRIVATE metodlarida hisoblanadi
 * (`recalculateOrderTotal`, `syncOrderStatus`), shuning uchun ular haqiqiy
 * kirish nuqtalari orqali — foydalanuvchi bosadigan amallar bilan —
 * tekshiriladi. Mock emas, haqiqiy Postgres.
 */
const DB = {
  host: process.env.DB_HOST ?? '127.0.0.1',
  port: Number(process.env.DB_PORT ?? 5433),
  username: process.env.DB_USERNAME ?? 'postgres',
  password: process.env.DB_PASSWORD ?? 'postgres',
  // Har int-testning O'Z bazasi: hammasi `dropSchema` bilan ishlaydi va bitta
  // bazani ulashganda parallel yugurishda bir-birining sxemasini o'chirardi.
  database: `${process.env.TEST_DB_NAME ?? 'cleanet_erp_test'}_orders_lifecycle`,
};

const COMPANY = '11111111-1111-1111-1111-111111111111';
const ADMIN_ID = '22222222-2222-2222-2222-222222222222';
const OPERATOR_ID = '33333333-3333-3333-3333-333333333333';
const WASHER_ID = '44444444-4444-4444-4444-444444444444';
const CUSTOMER = '55555555-5555-5555-5555-555555555555';
const SQM_SERVICE = '66666666-6666-6666-6666-666666666666';
const PIECE_SERVICE = '77777777-7777-7777-7777-777777777777';

const admin: AuthUser = {
  sub: ADMIN_ID,
  userId: ADMIN_ID,
  companyId: COMPANY,
  role: UserRole.COMPANY_ADMIN,
  fullName: 'Rahbar',
};
const operator: AuthUser = {
  sub: OPERATOR_ID,
  userId: OPERATOR_ID,
  companyId: COMPANY,
  role: UserRole.OPERATOR,
  fullName: 'Operator',
};
const washer: AuthUser = {
  sub: WASHER_ID,
  userId: WASHER_ID,
  companyId: COMPANY,
  role: UserRole.WASHER,
  fullName: 'Yuvuvchi',
};

let ds: DataSource;
let service: OrdersService;
/** Buyum bosqichlari sex servisida — holat o'tishlari shu orqali sinaladi. */
let workshop: OrderWorkshopService;
/** Qabul oqimi — «kelmadi» shu servisda. */
let intake: OrderIntakeService;
/** Yig'ish qoidasini to'g'ridan-to'g'ri sinash uchun. */
let support: OrderSupportService;
let activityLog: OrderActivityLogService;
/** Commitdan keyin chiqqan hodisalar (bildirishnoma manbai). */
let emittedEvents: unknown[] = [];

/**
 * Amalni haqiqiy tenant konteksti ichida bajaradi.
 *
 * Stub `requireCompanyId` o'rniga ATAYLAB haqiqiy `TenantContext` —
 * shunda `TenantSubscriber` ning ikkinchi himoya qatlami (begona
 * korxona satrini yuklashda 403) ham test ostida qoladi.
 */
function asUser<T>(user: AuthUser, fn: () => Promise<T>): Promise<T> {
  return TenantContext.run(
    {
      companyId: COMPANY,
      userId: user.userId,
      role: user.role,
      ipAddress: '127.0.0.1',
      userAgent: 'jest',
    },
    fn,
  );
}

async function ensureTestDatabase(): Promise<void> {
  const adminDs = new DataSource({
    type: 'postgres',
    host: DB.host,
    port: DB.port,
    username: DB.username,
    password: DB.password,
    database: 'postgres',
  });
  await adminDs.initialize();
  const exists = await adminDs.query(
    'SELECT 1 FROM pg_database WHERE datname = $1',
    [DB.database],
  );
  if (exists.length === 0) {
    await adminDs.query(`CREATE DATABASE "${DB.database}"`);
  }
  await adminDs.destroy();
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
    subscribers: [
      join(__dirname, '../../common/subscribers/*.subscriber.{ts,js}'),
    ],
    synchronize: true,
    dropSchema: true,
  });
  await ds.initialize();

  const tenantService = new TenantService();
  const companyRepo = ds.getRepository(Company);

  // Haqiqiy emitter — hodisa faqat COMMITDAN KEYIN chiqishi kerak.
  const emitter = new EventEmitter2();
  emitter.on(ORDER_ACTIVITY_EVENT, (e) => emittedEvents.push(e));

  activityLog = new OrderActivityLogService(
    ds.getRepository(OrderActivityLog),
    ds.getRepository(EventOutbox),
    tenantService,
    emitter,
  );
  // Ish haqi — bu to'plamning mavzusi emas (o'z testlari bor).
  const payrollStub = {
    getResolvedRatesForWorker: () => Promise.resolve(null),
    getSettings: () => Promise.resolve(null),
    freezeOrderDeliveryPercent: () => Promise.resolve(undefined),
    reverseWorkPayForReturn: () => Promise.resolve(new Map()),
    // Tarif HAQIQIY funksiyadan: qaysi ish uchun qaysi narx muzlashi sinaladi.
    snapshotWorkCompletionRates: (
      ...args: Parameters<PayrollService['snapshotWorkCompletionRates']>
    ) =>
      (
        Object.create(PayrollService.prototype) as PayrollService
      ).snapshotWorkCompletionRates(...args),
  } as never;

  const rewashPenaltyStub = {
    chargeForItemReturn: () => Promise.resolve([]),
  } as never;

  // Sohalar orasidagi yordamchilar — HAQIQIY servis (stub emas): buyurtma
  // summasi va holati aynan shu yerda hisoblanadi.
  support = new OrderSupportService(
    ds.getRepository(Order),
    ds.getRepository(OrderItem),
    ds.getRepository(OrderItemWasher),
    ds.getRepository(Service),
    ds.getRepository(User),
    ds.getRepository(Customer),
    tenantService,
    new OrderNumberService(ds),
    activityLog,
    payrollStub,
    // Qayta yuvish jarimasi — bu to'plamda sinalmaydi (o'z spec'i bor),
    // lekin konstruktor uni talab qiladi.
    rewashPenaltyStub,
  );

  // Ish haqi tayyorligi — bu to'plamning mavzusi emas (o'z spec'i bor).
  const payReadinessStub = {
    assertCanWork: () => Promise.resolve(undefined),
  } as never;
  // Davomat to'sig'i — o'z spec'i bor (`attendance-rules.spec.ts`).
  const attendanceStub = {
    assertCanStartWork: () => Promise.resolve(undefined),
  } as never;
  const tripStub = {
    ensureStarted: () => Promise.resolve(undefined),
    endIfVanEmpty: () => Promise.resolve(undefined),
  } as never;

  // Joyida yuvish — bu to'plamda sinalmaydi, lekin OrdersService uni
  // haydovchi ro'yxatida chaqiradi, shuning uchun haqiqiy nusxa beriladi.
  const onSite = new OrderOnSiteService(
    ds.getRepository(Order),
    ds.getRepository(OrderItem),
    ds.getRepository(OrderItemWasher),
    ds.getRepository(OrderItemWorkLog),
    ds.getRepository(User),
    tenantService,
    activityLog,
    { syncCustomerDebt: () => Promise.resolve(undefined) } as never,
    ds,
    support,
    {
      getConfigForCompany: () => Promise.resolve(null),
      buildPaymentUrl: () => null,
    } as never,
    { get: () => undefined } as never,
    payReadinessStub,
    attendanceStub,
  );

  intake = new OrderIntakeService(
    ds.getRepository(Order),
    ds.getRepository(OrderItem),
    tenantService,
    new CompanyPermissionsService(companyRepo),
    new CompanyFieldRulesService(companyRepo),
    new OrderPromiseService(companyRepo),
    activityLog,
    payrollStub,
    ds,
    support,
    // Yo'qotish ISHI — HAQIQIY servis: «kelmadi» belgilanganda tergov
    // ochilishi ham shu to'plamda sinaladi.
    new LossCaseService(ds.getRepository(OrderItemLossCase)),
    payReadinessStub,
    attendanceStub,
    // Reys tartibi bu to'plamda chaqirilmaydi.
    {} as never,
    // Haydovchi safari — o'z spec'i bor (`trip-rules.spec.ts`).
    tripStub,
    {
      assertIntakeReady: () => Promise.resolve(),
      assertPickupReady: () => Promise.resolve(),
      clearIntakeScans: () => Promise.resolve(),
    } as never,
    // Shartnoma rasmi — o'z spec'i bor (`order-contract.spec.ts`).
    { assertPickupReady: () => Promise.resolve() } as never,
  );

  workshop = new OrderWorkshopService(
    ds.getRepository(Order),
    ds.getRepository(OrderItem),
    ds.getRepository(OrderItemWasher),
    ds.getRepository(OrderItemPackager),
    ds.getRepository(User),
    tenantService,
    new CompanyPermissionsService(companyRepo),
    new CompanyFieldRulesService(companyRepo),
    new CompanyTimingsService(companyRepo),
    new OrderLifecycleService(),
    activityLog,
    ds,
    support,
    payReadinessStub,
    attendanceStub,
    {
      assertItemProof: () => Promise.resolve(),
      assertReleaseProof: () => Promise.resolve(),
      assertOrderProof: () => Promise.resolve(),
      consume: () => Promise.resolve(),
    } as never,
  );

  service = new OrdersService(
    ds.getRepository(Order),
    ds.getRepository(OrderItem),
    ds.getRepository(OrderItemWasher),
    ds.getRepository(OrderItemPackager),
    ds.getRepository(OrderItemWorkLog),
    ds.getRepository(Customer),
    ds.getRepository(Service),
    ds.getRepository(User),
    tenantService,
    new CompanyPermissionsService(companyRepo),
    new CompanyFieldRulesService(companyRepo),
    new CompanyTimingsService(companyRepo),
    new OrderPromiseService(companyRepo),
    new OrderNumberService(ds),
    new OrderLifecycleService(),
    activityLog,
    // Pul yig'ish/qarz — bu to'plamning mavzusi emas (payments int testlari bor).
    { syncCustomerDebt: () => Promise.resolve(undefined) } as never,
    payrollStub,
    ds,
    support,
    onSite,
    new LossCaseService(ds.getRepository(OrderItemLossCase)),
    payReadinessStub,
    new PromotionsService(),
  );

  await companyRepo.save(companyRepo.create({ id: COMPANY, name: 'Test' }));

  const userRepo = ds.getRepository(User);
  await userRepo.save([
    userRepo.create({
      id: ADMIN_ID,
      companyId: COMPANY,
      fullName: 'Rahbar',
      phone: '+998900000001',
      passwordHash: 'x',
      role: UserRole.COMPANY_ADMIN,
    }),
    userRepo.create({
      id: OPERATOR_ID,
      companyId: COMPANY,
      fullName: 'Operator',
      phone: '+998900000002',
      passwordHash: 'x',
      role: UserRole.OPERATOR,
    }),
    userRepo.create({
      id: WASHER_ID,
      companyId: COMPANY,
      fullName: 'Yuvuvchi',
      phone: '+998900000003',
      passwordHash: 'x',
      role: UserRole.WASHER,
    }),
    // Faol haydovchisiz korxona «haydovchi olib keladi» buyurtmasini
    // ocholmaydi (`company-readiness.ts`) — to'plam shu odatiy oqimda.
    userRepo.create({
      id: 'd0d0d0d0-0000-4000-8000-000000000006',
      companyId: COMPANY,
      fullName: 'Haydovchi',
      phone: '+998900000006',
      passwordHash: 'x',
      role: UserRole.DRIVER,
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

  const serviceRepo = ds.getRepository(Service);
  await serviceRepo.save([
    serviceRepo.create({
      id: SQM_SERVICE,
      companyId: COMPANY,
      name: 'Gilam yuvish',
      unitType: ServiceUnitType.SQ_METER,
      pricePerUnit: '20000.00',
      isActive: true,
    }),
    serviceRepo.create({
      id: PIECE_SERVICE,
      companyId: COMPANY,
      name: 'Kursi tozalash',
      unitType: ServiceUnitType.PIECE,
      pricePerUnit: '50000.00',
      isActive: true,
    }),
  ]);
}, 60000);

afterAll(async () => {
  if (ds?.isInitialized) await ds.destroy();
});

/** Buyurtma yaratadi va uning ID sini qaytaradi. */
async function newOrder(
  items: Array<{
    serviceId?: string;
    area?: number;
    quantity?: number;
    unitPrice?: number;
  }>,
  extra: Record<string, unknown> = {},
): Promise<string> {
  const created = await asUser(operator, () =>
    service.create(
      {
        customerId: CUSTOMER,
        items: items.map((i) => ({
          serviceId: i.serviceId ?? SQM_SERVICE,
          area: i.area,
          quantity: i.quantity,
          unitPrice: i.unitPrice,
        })),
        ...extra,
      } as any,
      operator,
    ),
  );
  return created.id;
}

/** Buyurtmani bazadan xom holda o'qiydi (servis formatlashisiz). */
async function readOrder(id: string): Promise<Order> {
  const row = await ds.getRepository(Order).findOne({ where: { id } });
  if (!row) throw new Error('Buyurtma topilmadi');
  return row;
}

async function itemsOf(orderId: string): Promise<OrderItem[]> {
  return ds.getRepository(OrderItem).find({
    where: { orderId },
    order: { shortId: 'ASC' },
  });
}

/** Buyumni bir qadam oldinga suradi (haqiqiy o'tish tekshiruvi bilan). */
async function moveItem(
  itemId: string,
  status: OrderLifecycleStatus,
  user: AuthUser = admin,
): Promise<void> {
  await asUser(user, () => workshop.updateItemStatus(itemId, { status }, user));
}

// ===========================================================================
// ISHGA TAYYORLIK — bajarib bo'lmaydigan buyurtma ochilmaydi
// ===========================================================================

describe('Buyurtma ochishda ishga tayyorlik', () => {
  const DRIVER_ID = 'd0d0d0d0-0000-4000-8000-000000000006';
  const users = () => ds.getRepository(User);
  const services = () => ds.getRepository(Service);

  it('faol haydovchi bo‘lmasa «haydovchi olib keladi» ochilmaydi, mijoz o‘zi keltirsa ochiladi', async () => {
    await users().update({ id: DRIVER_ID }, { isActive: false });
    try {
      await expect(newOrder([{ area: 2 }])).rejects.toThrow(
        /Faol haydovchi yo'q/,
      );
      await expect(
        newOrder([{ area: 2 }], { pickupMode: OrderLogisticsMode.CUSTOMER }),
      ).resolves.toBeTruthy();
    } finally {
      await users().update({ id: DRIVER_ID }, { isActive: true });
    }
  });

  it('narxli faol xizmat bo‘lmasa buyurtma ochilmaydi', async () => {
    await services().update({ companyId: COMPANY }, { isActive: false });
    try {
      await expect(newOrder([])).rejects.toThrow(/narxi belgilangan faol xizmat/);
    } finally {
      await services().update({ companyId: COMPANY }, { isActive: true });
    }
  });
});

// ===========================================================================
// PUL — buyurtma summasi
// ===========================================================================

describe('Buyurtma summasi', () => {
  it('m² xizmatida narx maydonga ko‘paytiriladi', async () => {
    const id = await newOrder([{ area: 6 }, { area: 4 }]);
    const order = await readOrder(id);

    // (6 + 4) m² × 20 000
    expect(Number(order.subtotalAmount)).toBe(200000);
    expect(Number(order.totalAmount)).toBe(200000);
    expect(Number(order.paidAmount)).toBe(0);
  });

  it('dona xizmatida narx sonta ko‘paytiriladi', async () => {
    const id = await newOrder([{ serviceId: PIECE_SERVICE, quantity: 3 }]);
    expect(Number((await readOrder(id)).totalAmount)).toBe(150000);
  });

  it('foiz va summa chegirmasi ketma-ket qo‘llanadi', async () => {
    // 200 000 → −10% = 180 000 → −30 000 = 150 000
    const id = await newOrder([{ area: 10 }], {
      discountPercent: 10,
      discountValue: 30000,
    });
    const order = await readOrder(id);

    expect(Number(order.subtotalAmount)).toBe(200000);
    expect(Number(order.totalAmount)).toBe(150000);
  });

  it('chegirma buyum o‘chirilgandan keyin ham saqlanadi', async () => {
    // Regressiya: `recalculateOrderTotal` chegirmani buyurtma qatoridan qayta
    // o'qiydi. Agar u e'tibordan chetda qolsa, buyum o'chirilishi bilan
    // mijozga aytilgan chegirma jimgina yo'qolardi.
    const id = await newOrder([{ area: 10 }, { area: 5 }], {
      discountPercent: 10,
    });
    expect(Number((await readOrder(id)).totalAmount)).toBe(270000);

    const [first] = await itemsOf(id);
    await asUser(admin, () => service.deleteOrderItem(first.id, admin));

    const after = await readOrder(id);
    expect(Number(after.subtotalAmount)).toBe(100000);
    expect(Number(after.totalAmount)).toBe(90000); // chegirma joyida
  });

  it('buyum qo‘shilsa summa oshadi', async () => {
    const id = await newOrder([{ area: 5 }]);
    await asUser(admin, () =>
      service.addOrderItems(
        id,
        {
          lines: [{ serviceId: SQM_SERVICE, quantity: 1, width: 1, length: 5 }],
        } as any,
        admin,
      ),
    );
    expect(Number((await readOrder(id)).totalAmount)).toBe(200000);
  });

  it('oxirgi buyumni o‘chirib bo‘lmaydi', async () => {
    const id = await newOrder([{ area: 5 }]);
    const [only] = await itemsOf(id);
    await expect(
      asUser(admin, () => service.deleteOrderItem(only.id, admin)),
    ).rejects.toBeInstanceOf(BadRequestException);
  });
});

// ===========================================================================
// PUL — narx muzlatish (mavjud xatti-harakatni qayd etuvchi test)
// ===========================================================================

describe('Mijoz aytgan taxminiy buyumlar', () => {
  const said = [
    { name: 'Gilam', kind: 'carpet', count: 3 },
    { name: 'Parda', kind: 'curtain', count: 1 },
  ];

  it('buyurtmaga yoziladi, lekin buyum ham, summa ham bo‘lmaydi', async () => {
    const id = await newOrder([], { expectedItems: said });
    const order = await readOrder(id);
    expect(order.expectedItems).toEqual(said);
    expect(Number(order.totalAmount)).toBe(0);
    expect(await itemsOf(id)).toHaveLength(0);
  });

  it('operator o‘zgartiradi va tozalaydi, tarixda ko‘rinadi', async () => {
    const id = await newOrder([], { expectedItems: said });
    const edit = (expectedItems: object[]) =>
      asUser(admin, () =>
        service.updateOrderByAdmin(id, { expectedItems } as never, admin),
      );
    await edit([{ name: 'Gilam', kind: 'carpet', count: 4 }]);
    expect((await readOrder(id)).expectedItems).toEqual([
      { name: 'Gilam', kind: 'carpet', count: 4 },
    ]);
    const [log] = await ds.query(
      `SELECT metadata FROM order_activity_logs WHERE order_id = $1
        AND metadata->'changes' ? 'expectedItems'`,
      [id],
    );
    expect(log.metadata.changes.expectedItems).toEqual({
      from: 'Gilam: 3, Parda: 1',
      to: 'Gilam: 4',
    });
    await edit([]);
    expect((await readOrder(id)).expectedItems).toBeNull();
  });
});

describe('Aksiya (promokod)', () => {
  // Qoida: docs/agents/orders/promotions.md. Har testda o'z kodi — mijoz
  // bitta, «bir mijozga bir marta» limiti testlarni bir-biriga bog'lamasin.
  async function promo(code: string, over: Record<string, unknown> = {}) {
    const repo = ds.getRepository(Promotion);
    await repo.save(
      repo.create({
        companyId: COMPANY,
        name: code,
        kind: 'code',
        code,
        rewardType: 'percent',
        rewardValue: '20',
        perCustomerLimit: null,
        ...over,
      }),
    );
  }

  it('yaratishda kod — 20% tushadi, maosh bazasi aksiyasiz', async () => {
    await promo('PROMO_A');
    const id = await newOrder([{ area: 10 }], { promoCode: 'promo_a' });
    const order = await readOrder(id);
    expect(Number(order.subtotalAmount)).toBe(200000);
    expect(Number(order.totalAmount)).toBe(160000);
    expect(Number(order.promoDiscountAmount)).toBe(40000);
    expect(Number(order.prePromoTotal)).toBe(200000);
  });

  it('operator kodni saqlashdan oldin tekshiradi — hech narsa band bo‘lmaydi', async () => {
    await promo('PROMO_OLD', { totalLimit: 1, minOrderAmount: '100000.00' });
    const ask = (code: string, customerId: string | null = CUSTOMER) =>
      asUser(operator, () => service.checkPromo(code, customerId));
    const good = {
      ok: true,
      offer: { code: 'PROMO_OLD', name: 'PROMO_OLD', rewardType: 'percent' },
    };
    expect(await ask('promo_old')).toMatchObject(good);
    // Yangi mijoz hali bazada yo'q.
    expect(await ask('PROMO_OLD', null)).toMatchObject(good);
    expect(await ask('YOQ_KOD')).toEqual({ ok: false, reason: 'not_found' });
    await newOrder([{ area: 10 }], { promoCode: 'PROMO_OLD' });
    expect(await ask('PROMO_OLD')).toEqual({
      ok: false,
      reason: 'limit_reached',
    });
    await expect(
      asUser(operator, () => service.assertPromoUsable('PROMO_OLD', null)),
    ).rejects.toMatchObject({
      response: { code: 'promo_rejected', reason: 'limit_reached' },
    });
  });

  it('noto‘g‘ri kod bilan buyurtma OCHILMAYDI', async () => {
    const before = await ds.getRepository(Order).count();
    await expect(
      newOrder([{ area: 10 }], { promoCode: 'YOQ_KOD' }),
    ).rejects.toMatchObject({ response: { reason: 'not_found' } });
    expect(await ds.getRepository(Order).count()).toBe(before);
  });

  it('qo‘lda chegirma katta bo‘lsa aksiya qo‘llanmaydi, ko‘rinishda sababi', async () => {
    await promo('PROMO_B');
    const id = await newOrder([{ area: 10 }], { discountValue: 50000 });
    await asUser(operator, () =>
      service.applyPromoCode(id, 'PROMO_B', operator),
    );
    const order = await readOrder(id);
    expect(Number(order.totalAmount)).toBe(150000);
    expect(Number(order.promoDiscountAmount)).toBe(0);
    const view = (await asUser(operator, () => support.findOne(id))) as {
      promotion: { notAppliedReason: string; potentialAmount: number };
    };
    expect(view.promotion).toMatchObject({
      notAppliedReason: 'manual_bigger',
      potentialAmount: 40000,
    });
  });

  it('olib tashlansa summa qaytadi va tarixga yoziladi', async () => {
    await promo('PROMO_C');
    const id = await newOrder([{ area: 10 }]);
    await asUser(operator, () =>
      service.applyPromoCode(id, 'PROMO_C', operator),
    );
    expect(Number((await readOrder(id)).totalAmount)).toBe(160000);
    await asUser(operator, () => service.removePromo(id, operator));
    expect(Number((await readOrder(id)).totalAmount)).toBe(200000);
    const logs = await ds.query(
      `SELECT metadata FROM order_activity_logs WHERE order_id = $1 AND activity_type = 'order_updated' ORDER BY created_at`,
      [id],
    );
    expect(
      logs.map(
        (l: { metadata: { changes: { promoCode: unknown } } }) =>
          l.metadata.changes.promoCode,
      ),
    ).toEqual([
      { from: null, to: 'PROMO_C' },
      { from: 'PROMO_C', to: null },
    ]);
  });

  it('buyum o‘lchansa eng kam summa sharti qayta tekshiriladi', async () => {
    await promo('PROMO_D', { minOrderAmount: '150000' });
    const id = await newOrder([{ area: 5 }]);
    await asUser(operator, () =>
      service.applyPromoCode(id, 'PROMO_D', operator),
    );
    // 100 000 < 150 000 — chegirma 0.
    expect(Number((await readOrder(id)).promoDiscountAmount)).toBe(0);
    await asUser(admin, () =>
      service.addOrderItems(
        id,
        {
          lines: [{ serviceId: SQM_SERVICE, quantity: 1, width: 1, length: 5 }],
        } as any,
        admin,
      ),
    );
    // 200 000 — shart bajarildi, 20%.
    const order = await readOrder(id);
    expect(Number(order.promoDiscountAmount)).toBe(40000);
    expect(Number(order.totalAmount)).toBe(160000);
  });

  it('o‘chirilgan buyurtma ushlab turgan bonus mijozga qaytadi', async () => {
    const id = await newOrder([{ area: 5 }]);
    const [lot] = await ds.query<{ id: string }[]>(
      `INSERT INTO bonus_lots (company_id, customer_id, kind, amount, remaining, expires_at)
       VALUES ($1, $2, 'manual', 20000, 5000, now() + interval '1 year') RETURNING id`,
      [COMPANY, CUSTOMER],
    );
    await ds.query(
      `INSERT INTO bonus_redemptions (company_id, customer_id, order_id, lot_id, amount)
       VALUES ($1, $2, $3, $4, 15000)`,
      [COMPANY, CUSTOMER, id, lot.id],
    );
    await ds.query(`UPDATE orders SET status = 'pending' WHERE id = $1`, [id]);
    await asUser(admin, () => service.remove(id));
    const [after] = await ds.query<{ remaining: string }[]>(
      `SELECT remaining FROM bonus_lots WHERE id = $1`,
      [lot.id],
    );
    expect(Number(after.remaining)).toBe(20000);
    await ds.query(`DELETE FROM bonus_lots WHERE id = $1`, [lot.id]);
  });

  /** Bot/Kabinet murojaati shu buyurtmaga bog'langan (konversiya natijasi). */
  async function convertedRequest(
    orderId: string,
    via: 'bot' | 'app' | 'ai',
    promoCode: string | null = null,
  ) {
    await ds.query(
      `INSERT INTO customer_order_requests
         (company_id, customer_id, source, via, status, order_id, promo_code)
       VALUES ($1, $2, 'telegram', $3, 'converted', $4, $5)`,
      [COMPANY, CUSTOMER, via, orderId, promoCode],
    );
  }
  const rowsOf = (orderId: string) =>
    ds.query<{ kind: string; wins: boolean }[]>(
      `SELECT p.kind, op.wins FROM order_promotions op
         JOIN promotions p ON p.id = op.promotion_id
        WHERE op.order_id = $1 AND op.removed_at IS NULL ORDER BY p.kind`,
      [orderId],
    );

  it('murojaatdan: kod va kanal bonusi qo‘shilmaydi — kattasi; yutqazgan limitni yemaydi; bonus faqat birinchi bot buyurtmasiga', async () => {
    await promo('PROMO_E');
    const repo = ds.getRepository(Promotion);
    const bonus = await repo.save(
      repo.create({
        companyId: COMPANY,
        name: 'Bot bonusi',
        kind: 'channel',
        code: null,
        channels: ['bot'],
        rewardType: 'amount',
        rewardValue: '30000',
        perCustomerLimit: null,
      }),
    );
    const first = await newOrder([{ area: 10 }]);
    await convertedRequest(first, 'ai', 'promo_e');
    await service.applyRequestPromotions({ id: first, companyId: COMPANY });

    // 200 000 dan: kod 40 000, bonus 30 000 — kod yutadi.
    const order = await readOrder(first);
    expect(Number(order.promoDiscountAmount)).toBe(40000);
    expect(Number(order.totalAmount)).toBe(160000);
    expect(await rowsOf(first)).toEqual([
      { kind: 'channel', wins: false },
      { kind: 'code', wins: true },
    ]);
    const view = (await asUser(operator, () => support.findOne(first))) as {
      promotion: { code: string };
      otherPromotions: { notAppliedReason: string; potentialAmount: number }[];
    };
    expect(view.promotion.code).toBe('PROMO_E');
    expect(view.otherPromotions).toEqual([
      expect.objectContaining({
        notAppliedReason: 'other_bigger',
        potentialAmount: 30000,
      }),
    ]);

    // Yopilgan buyurtmada qo'llanmagan bonus mijozning limitiga kirmaydi.
    await ds.query(`UPDATE orders SET status = 'completed' WHERE id = $1`, [
      first,
    ]);
    const usage = await new PromotionsService().usage(ds.manager, bonus.id, {
      id: null,
      companyId: COMPANY,
      customerId: CUSTOMER,
    });
    expect(usage.byCustomer).toBe(0);

    // Ikkinchi bot buyurtmasi (AI suhbati ham bot) — bonus yo'q.
    const second = await newOrder([{ area: 10 }]);
    await convertedRequest(second, 'bot');
    await service.applyRequestPromotions({ id: second, companyId: COMPANY });
    expect(await rowsOf(second)).toEqual([]);
    expect(Number((await readOrder(second)).totalAmount)).toBe(200000);
  });
});

describe('Do‘st tavsiyasi', () => {
  // Qoida: docs/agents/orders/promotions.md («Referral»).
  it('havola → do‘stga birinchi buyurtmaga chegirma; yakunlanganda taklif qilganga keyingi buyurtmaga; bekor qilinsa mukofot qaytadi', async () => {
    const promos = ds.getRepository(Promotion);
    const program = await promos.save(
      promos.create({
        companyId: COMPANY,
        name: 'Do‘st tavsiyasi',
        kind: 'referral',
        code: null,
        rewardType: 'amount',
        rewardValue: '20000',
        referrerRewardAmount: '30000',
        referrerValidDays: 90,
        perCustomerLimit: null,
      }),
    );
    const customers = ds.getRepository(Customer);
    const friend = await customers.save(
      customers.create({
        companyId: COMPANY,
        fullName: 'Dilnoza Karimova',
        phoneNumber: '+998901119001',
        telegramChatId: 'ref-friend-1',
      }),
    );
    const code = await referralCodeFor(ds.manager, COMPANY, CUSTOMER);
    expect(code).toMatch(/^[A-Z2-9]{6}$/);
    // O'z havolasi va buyurtmasi bor odam — taklif emas.
    await customers.update({ id: CUSTOMER }, { telegramChatId: 'ref-self' });
    expect(
      await recordReferralVisit(ds.manager, { companyId: COMPANY, code, chatId: 'ref-self' }),
    ).toBeNull();
    const invite = await recordReferralVisit(ds.manager, {
      companyId: COMPANY,
      code,
      chatId: 'ref-friend-1',
    });
    expect(invite?.program.id).toBe(program.id);
    // Kabinet ham biladi: chat orqali (karta hali bog'lanmagan bo'lsa ham).
    const pending = await pendingFriendInvite(ds.manager, {
      companyId: COMPANY,
      customerId: friend.id,
      chatIds: ['ref-friend-1'],
    });
    expect(pending?.program.id).toBe(program.id);
    // Taklif qilganning o'zida — yo'q.
    expect(
      await pendingFriendInvite(ds.manager, { companyId: COMPANY, customerId: CUSTOMER, chatIds: ['ref-self'] }),
    ).toBeNull();

    // Do'stning birinchi buyurtmasi.
    const friendOrder = await asUser(operator, () =>
      service.create(
        { customerId: friend.id, items: [{ serviceId: SQM_SERVICE, area: 10 }] } as any,
        operator,
      ),
    );
    await service.applyRequestPromotions({ id: friendOrder.id, companyId: COMPANY });
    expect(Number((await readOrder(friendOrder.id)).totalAmount)).toBe(180000);
    // Buyurtma ochildi — Kabinet endi «sovg'a kutmoqda» demaydi.
    expect(
      await pendingFriendInvite(ds.manager, {
        companyId: COMPANY,
        customerId: friend.id,
        chatIds: ['ref-friend-1'],
      }),
    ).toBeNull();
    // Navbat qayta yetkazsa — ikkinchi marta qo'shilmaydi.
    await service.applyRequestPromotions({ id: friendOrder.id, companyId: COMPANY });
    expect(Number((await readOrder(friendOrder.id)).totalAmount)).toBe(180000);

    const deliver = jest.fn();
    const rewards = new ReferralRewardsService(ds, { deliver } as never);
    // Hali yakunlanmagan — mukofot yo'q.
    expect(await rewards.sweep()).toBe(0);
    await ds.query(`UPDATE orders SET status = 'completed' WHERE id = $1`, [friendOrder.id]);
    expect(await rewards.sweep()).toBe(1);
    expect(await rewards.sweep()).toBe(0);
    expect(deliver).toHaveBeenCalledTimes(1);
    const [, , outbound] = deliver.mock.calls[0];
    expect(outbound[0]).toMatchObject({ to: 'ref-self' });
    expect(outbound[0].text).toContain('Dilnoza');
    expect(outbound[0].text).toContain('30 000');
    // Kabinet kartasi: mukofot bor, do'st faqat ismi bilan.
    const summary = await referrerSummary(ds.manager, COMPANY, CUSTOMER);
    expect(summary.reward?.amount).toBe('30000.00');
    expect(summary.friends).toEqual([{ name: 'Dilnoza', status: 'rewarded' }]);
    expect(summary.visited).toBe(0);

    // Taklif qilganning keyingi buyurtmasi — 30 000 so'm.
    const next = await newOrder([{ area: 10 }]);
    await service.applyRequestPromotions({ id: next, companyId: COMPANY });
    expect(Number((await readOrder(next)).totalAmount)).toBe(170000);
    // Ochiq buyurtmaga bog'langan — kartada «Sizda chegirma bor» endi yo'q.
    expect((await referrerSummary(ds.manager, COMPANY, CUSTOMER)).reward).toBeNull();
    // Mukofot band — keyingisiga yo'q.
    const another = await newOrder([{ area: 10 }]);
    await service.applyRequestPromotions({ id: another, companyId: COMPANY });
    expect(Number((await readOrder(another)).totalAmount)).toBe(200000);
    // Band qilgan buyurtma bekor bo'ldi — mukofot qaytadi.
    await ds.query(`UPDATE orders SET status = 'cancelled' WHERE id = $1`, [next]);
    const third = await newOrder([{ area: 10 }]);
    await service.applyRequestPromotions({ id: third, companyId: COMPANY });
    expect(Number((await readOrder(third)).totalAmount)).toBe(170000);

    const view = (await asUser(operator, () => support.findOne(third))) as {
      promotion: { referral: unknown; rewardValue: string };
    };
    expect(view.promotion.referral).toEqual({ role: 'referrer', personName: 'Dilnoza Karimova' });
    await customers.update({ id: CUSTOMER }, { telegramChatId: null });
  });
});

describe('Narx muzlatish', () => {
  it('buyum narxi kiritilgan bo‘lsa xizmat narxi o‘zgarishi ta’sir qilmaydi', async () => {
    const id = await newOrder([{ area: 5, unitPrice: 20000 }]);
    expect(Number((await readOrder(id)).totalAmount)).toBe(100000);

    await ds
      .getRepository(Service)
      .update({ id: SQM_SERVICE }, { pricePerUnit: '30000.00' });
    try {
      // Qayta hisoblashni majburlaymiz.
      await asUser(admin, () =>
        service.addOrderItems(
          id,
          { lines: [{ serviceId: PIECE_SERVICE, quantity: 1 }] } as any,
          admin,
        ),
      );
      // 5 m² × muzlatilgan 20 000 + 1 dona × 50 000
      expect(Number((await readOrder(id)).totalAmount)).toBe(150000);
    } finally {
      await ds
        .getRepository(Service)
        .update({ id: SQM_SERVICE }, { pricePerUnit: '20000.00' });
    }
  });

  it('narx kiritilmasa ham katalog narxi qabulda MUZLATILADI', async () => {
    // Asosiy himoya: operator narx kiritmasa buyum katalog narxini oladi va
    // shu narx bazaga YOZILADI. Ilgari u null qolardi va buyum har qayta
    // hisoblashda joriy prayslistdan baholanardi — prayslist ko'tarilsa
    // yopilmagan eski buyurtma ham qimmatlashardi.
    const id = await newOrder([{ area: 5 }]);
    const [item] = await itemsOf(id);
    expect(item.unitPrice).not.toBeNull();
    expect(Number(item.unitPrice)).toBe(20000);
    expect(Number((await readOrder(id)).totalAmount)).toBe(100000);

    await ds
      .getRepository(Service)
      .update({ id: SQM_SERVICE }, { pricePerUnit: '30000.00' });
    try {
      await asUser(admin, () =>
        service.addOrderItems(
          id,
          { lines: [{ serviceId: PIECE_SERVICE, quantity: 1 }] } as any,
          admin,
        ),
      );
      // 5 m² × MUZLATILGAN 20 000 + 50 000 = 150 000 (200 000 emas).
      expect(Number((await readOrder(id)).totalAmount)).toBe(150000);
    } finally {
      await ds
        .getRepository(Service)
        .update({ id: SQM_SERVICE }, { pricePerUnit: '20000.00' });
    }
  });

  it('m² buyumda maydon keyin o‘lchansa ham birlik narxi qabuldan qoladi', async () => {
    // Maydon yuvuvchi tomonidan keyin o'lchanadi, lekin BIRLIK narxi qabulda
    // ma'lum — muzlatiladigan ham o'sha.
    const id = await newOrder([{ area: 3 }]);
    const [item] = await itemsOf(id);
    expect(Number(item.unitPrice)).toBe(20000);

    await ds
      .getRepository(Service)
      .update({ id: SQM_SERVICE }, { pricePerUnit: '45000.00' });
    try {
      // Maydon qayta o'lchandi (5 m²) — narx o'zgarmasligi kerak.
      await asUser(admin, () =>
        service.correctOrderItem(
          item.id,
          { area: 5, note: 'qayta o‘lchandi' } as any,
          admin,
        ),
      );
      expect(Number((await readOrder(id)).totalAmount)).toBe(100000);
    } finally {
      await ds
        .getRepository(Service)
        .update({ id: SQM_SERVICE }, { pricePerUnit: '20000.00' });
    }
  });

  it('kelishilgan narx (override) yaratishdayoq summaga tushadi', async () => {
    // Ilgari yaratishdagi summa override'ni e'tiborsiz qoldirar, u faqat
    // birinchi qayta hisoblashda qo'llanardi — ya'ni operator kelishgan
    // narxni ekranda ko'rmasdi.
    const id = await newOrder([{ area: 5 }], {
      servicePriceOverrides: [{ serviceId: SQM_SERVICE, unitPrice: 15000 }],
    });
    // 5 m² × kelishilgan 15 000
    expect(Number((await readOrder(id)).subtotalAmount)).toBe(75000);
    expect(Number((await readOrder(id)).totalAmount)).toBe(75000);
  });
});

// ===========================================================================
// HOLAT — buyumlardan buyurtma holatini yig'ish
// ===========================================================================

describe('Qo‘shimcha xizmat (yig‘ib olish, solib berish)', () => {
  const COLLECT = 'aaaaaaaa-0000-4000-8000-000000000001';
  const LAY = 'aaaaaaaa-0000-4000-8000-000000000002';
  const services = () => ds.getRepository(Service);
  const both = [COLLECT, LAY].map((addonId) => ({
    serviceId: SQM_SERVICE,
    addonId,
  }));
  const pickup = (id: string, lines: Record<string, unknown>[]) =>
    asUser(admin, () =>
      service.addOrderItems(id, { lines } as never, admin),
    );
  const edit = (id: string, dto: Record<string, unknown>) =>
    asUser(admin, () => service.updateOrderByAdmin(id, dto as never, admin));
  const money = async (id: string) => ({
    unit: (await itemsOf(id)).map((i) => Number(i.unitPrice)),
    total: Number((await readOrder(id)).totalAmount),
  });

  beforeEach(() =>
    services().update(
      { id: SQM_SERVICE },
      {
        expressPricePerUnit: '30000.00',
        addons: [
          { id: COLLECT, name: 'Yig‘ib olish', price: 2000, leg: 'pickup' },
          { id: LAY, name: 'Solib berish', price: 3000, leg: 'delivery' },
        ],
      },
    ),
  );
  afterAll(() =>
    services().update(
      { id: SQM_SERVICE },
      { expressPricePerUnit: null, addons: [] },
    ),
  );

  it('buyumni KEYIN haydovchi yozsa ham narxga kiradi; boshqa xizmatga tegmaydi', async () => {
    const id = await newOrder([], { serviceAddons: both });
    await pickup(id, [
      { serviceId: SQM_SERVICE, quantity: 1, width: 2, length: 3 },
      { serviceId: PIECE_SERVICE, quantity: 1 },
    ]);
    // 6 m² × (20 000 + 2 000 + 3 000) + 50 000
    expect(await money(id)).toEqual({ unit: [25000, 50000], total: 200000 });
  });

  it('mijoz o‘zi olib kelsa/ketsa uydagi ish kelishuvga yozilmaydi', async () => {
    const legs = async (dto: object) =>
      (
        await readOrder(await newOrder([], { serviceAddons: both, ...dto }))
      ).serviceAddons?.map((a) => a.leg);
    expect(await legs({})).toEqual(['pickup', 'delivery']);
    expect(await legs({ pickupMode: 'customer' })).toEqual(['delivery']);
    expect(await legs({ deliveryMode: 'customer' })).toEqual(['pickup']);
  });

  it('operator hamma ishni olib tashlagani «so‘ralmagan»dan farq qiladi', async () => {
    const agreedOf = async (dto: object) =>
      (await readOrder(await newOrder([], dto))).serviceAddons;
    expect(await agreedOf({})).toBeNull();
    expect(await agreedOf({ serviceAddons: [] })).toEqual([]);
  });

  it('ish BUYUMGA: 2 gilamdan 1 tasiga yig‘ib olish va solib berish', async () => {
    // Kelishuvda ikkala ish bor, kelishilgan narx 15 000 (+5 000 ish = 20 000).
    const id = await newOrder([], {
      serviceAddons: both,
      servicePriceOverrides: [{ serviceId: SQM_SERVICE, unitPrice: 15000 }],
    });
    await pickup(id, [
      {
        serviceId: SQM_SERVICE,
        quantity: 2,
        width: 2,
        length: 3,
        addons: [
          { addonId: COLLECT, count: 1 },
          { addonId: LAY, count: 1 },
        ],
      },
    ]);
    const [first, second] = await itemsOf(id);
    expect(first.addons?.map((a) => a.addonId)).toEqual([COLLECT, LAY]);
    expect(second.addons).toEqual([]);
    // 6 m² × 20 000 + 6 m² × 15 000; qayta hisoblash ham shuni beradi.
    expect(await money(id)).toEqual({ unit: [20000, 15000], total: 210000 });
    await asUser(admin, () => support.recalculateOrderTotal(id));
    expect(await money(id)).toEqual({ unit: [20000, 15000], total: 210000 });
  });

  it('shartli chegirma buyumga yopishmaydi: hajm tushsa — katalog + o‘z ishi', async () => {
    // «10 m² dan — 15 000», ish kelishuvda; ikkala gilam 6 m², birinchisiga ish.
    const id = await newOrder([], {
      serviceAddons: both.slice(0, 1),
      servicePriceOverrides: [
        { serviceId: SQM_SERVICE, unitPrice: 15000, minQuantity: 10 },
      ],
    });
    await pickup(id, [
      {
        serviceId: SQM_SERVICE,
        quantity: 2,
        width: 2,
        length: 3,
        addons: [{ addonId: COLLECT, count: 1 }],
      },
    ]);
    // 12 m² ≥ 10: 6 × (15 000 + 2 000) + 6 × 15 000.
    expect((await money(id)).total).toBe(192000);
    const [, second] = await itemsOf(id);
    await ds
      .getRepository(OrderItem)
      .update({ id: second.id }, { itemStatus: OrderLifecycleStatus.CANCELLED });
    await asUser(admin, () => support.recalculateOrderTotal(id));
    // 6 m² < 10: katalog 20 000 + o‘z ishi 2 000.
    expect((await money(id)).total).toBe(132000);
  });

  it('sex qabulida ortiqcha buyum o‘z ishi bilan; narx katalogdan (2026-12-12)', async () => {
    const id = await newOrder([{ area: 5 }]);
    await ds
      .getRepository(Order)
      .update({ id }, { status: OrderLifecycleStatus.PENDING_INTAKE });
    await asUser(admin, () =>
      intake.addItemsAtIntake(
        id,
        {
          lines: [
            {
              serviceId: SQM_SERVICE,
              quantity: 2,
              width: 2,
              length: 3,
              addons: [{ addonId: COLLECT, count: 1 }],
            },
          ],
          note: 'haydovchi 1 ta dedi, 3 ta keldi',
        } as never,
        admin,
      ),
    );
    const [, first, second] = await itemsOf(id);
    expect(first.addons?.map((a) => a.addonId)).toEqual([COLLECT]);
    expect(second.addons).toEqual([]);
    // 5 × 20 000 + 6 × (20 000 + 2 000) + 6 × 20 000.
    expect(await money(id)).toEqual({ unit: [20000, 22000, 20000], total: 352000 });
  });

  it('sex navbati buyumning o‘z ishini ko‘radi (pendingWorkSql)', async () => {
    const IRON = 'aaaaaaaa-0000-4000-8000-000000000003';
    await services().update(
      { id: SQM_SERVICE },
      {
        addons: [
          { id: IRON, name: 'Dazmol', price: 1000, leg: 'after_wash' },
        ],
      },
    );
    const id = await newOrder([], {
      serviceAddons: [{ serviceId: SQM_SERVICE, addonId: IRON }],
    });
    await pickup(id, [
      { serviceId: SQM_SERVICE, quantity: 2, addons: [{ addonId: IRON, count: 1 }] },
      { serviceId: SQM_SERVICE, quantity: 1 },
    ]);
    const pending = async (itemId: string) =>
      (
        await ds.query(
          `SELECT ${pendingWorkSql('after_wash')} AS p FROM order_items item WHERE item.id = $1`,
          [itemId],
        )
      )[0].p;
    const [withWork, without, legacy] = await itemsOf(id);
    expect(await pending(withWork.id)).toBe(true);
    // O'z ro'yxati bo'sh — kelishuvda ish bo'lsa ham navbatdan yashirilmaydi.
    expect(await pending(without.id)).toBe(false);
    expect(legacy.addons).toBeNull();
    expect(await pending(legacy.id)).toBe(true);
  });

  it('haydovchi kg buyum vaznini kiritsa — summa chiqadi, tahrirda qoladi; bo‘sh — sex tortadi', async () => {
    const KG_SERVICE = '78787878-7878-4878-8878-787878787878';
    await services().save({
      id: KG_SERVICE,
      companyId: COMPANY,
      name: 'Parda yuvish',
      unitType: ServiceUnitType.KG,
      pricePerUnit: '15000.00',
      isActive: true,
    });
    const id = await newOrder([]);
    await ds.getRepository(Order).update({ id }, { status: OrderLifecycleStatus.IN_TRANSIT });
    const record = (lines: Record<string, unknown>[]) =>
      asUser(admin, () => intake.recordPickupItems(id, { lines } as never, admin));

    await record([
      { serviceId: KG_SERVICE, quantity: 1, weight: 3.5 },
      { serviceId: KG_SERVICE, quantity: 1 },
      // m² buyumda vazn e'tiborsiz — maydon bo'lib qolmasin.
      { serviceId: SQM_SERVICE, quantity: 1, weight: 9 },
    ]);
    const [weighed, later, carpet] = await itemsOf(id);
    expect(Number(weighed.area)).toBe(3.5);
    expect(later.area).toBeNull();
    expect(carpet.area).toBeNull();
    expect((await money(id)).total).toBe(52500);

    await record([{ itemId: weighed.id, serviceId: KG_SERVICE, quantity: 1, weight: 4 }]);
    const [kept] = await itemsOf(id);
    expect([kept.id, Number(kept.area)]).toEqual([weighed.id, 4]);
    expect((await money(id)).total).toBe(60000);
  });

  it('haydovchi buyum ishini belgilasa — tarixga yoziladi', async () => {
    const id = await newOrder([], { serviceAddons: both });
    await ds.getRepository(Order).update({ id }, { status: OrderLifecycleStatus.IN_TRANSIT });
    await asUser(admin, () =>
      intake.recordPickupItems(
        id,
        {
          lines: [
            {
              serviceId: SQM_SERVICE,
              quantity: 2,
              addons: [
                { addonId: COLLECT, count: 1 },
                { addonId: LAY, count: 0 },
              ],
            },
          ],
        },
        admin,
      ),
    );
    const [first] = await itemsOf(id);
    const no = first.shortId.split('-')[0];
    const logs = await ds.query(
      `SELECT metadata FROM order_activity_logs WHERE order_id = $1 AND activity_type = 'order_updated'`,
      [id],
    );
    expect(logs.map((l: { metadata: { changes: unknown } }) => l.metadata.changes)).toContainEqual({
      itemAddons: { from: null, to: `${no}-1: Yig‘ib olish; ${no}-2: —` },
    });
  });

  it('ish berilmagan qator — eski yo‘l, kelishuvga ergashadi (addons NULL)', async () => {
    const id = await newOrder([], { serviceAddons: both });
    await pickup(id, [{ serviceId: SQM_SERVICE, quantity: 1, width: 1, length: 1 }]);
    const [item] = await itemsOf(id);
    expect(item.addons).toBeNull();
    expect((await money(id)).unit).toEqual([25000]);
  });

  it('noma’lum ish — rad, «doim» ish ham tanlanmaydi', async () => {
    const id = await newOrder([]);
    await expect(
      pickup(id, [
        {
          serviceId: SQM_SERVICE,
          quantity: 1,
          addons: [{ addonId: 'aaaaaaaa-0000-4000-8000-0000000000ff', count: 1 }],
        },
      ]),
    ).rejects.toThrow('Qo‘shimcha xizmat topilmadi');
  });

  it('narx buyurtmada muzlatiladi — katalog ko‘tarilsa kelishilgani qoladi', async () => {
    const id = await newOrder([], { serviceAddons: both.slice(1) });
    await services().update(
      { id: SQM_SERVICE },
      { addons: [{ id: LAY, name: 'Solib berish', price: 9000, leg: 'delivery' }] },
    );
    // Tahrirda o'sha qo'shimcha qayta yuborilsa ham eski narxi.
    await edit(id, { serviceAddons: both.slice(1) });
    await pickup(id, [{ serviceId: SQM_SERVICE, quantity: 1, width: 1, length: 1 }]);
    expect((await money(id)).unit).toEqual([23000]);
  });

  it('kelishilgan narx USTIGA qo‘shiladi va qayta hisoblashda ko‘paymaydi', async () => {
    const id = await newOrder([{ area: 5 }], {
      serviceAddons: both,
      servicePriceOverrides: [{ serviceId: SQM_SERVICE, unitPrice: 15000 }],
    });
    expect((await money(id)).total).toBe(100000);
    await asUser(admin, () => support.recalculateOrderTotal(id));
    await asUser(admin, () => support.recalculateOrderTotal(id));
    expect((await money(id)).total).toBe(100000);
    // Eski ilova amaldagi narxni (20 000) chegarasiz qayta yuboradi — o'zgarish emas.
    await edit(id, {
      notes: 'x',
      servicePriceOverrides: [{ serviceId: SQM_SERVICE, unitPrice: 20000 }],
    });
    expect((await money(id)).total).toBe(100000);
    // Veb formada ataylab 20 000 yozilgani esa yangi kelishuv.
    await edit(id, {
      servicePriceOverrides: [
        { serviceId: SQM_SERVICE, unitPrice: 20000, minQuantity: null },
      ],
    });
    expect((await money(id)).total).toBe(125000);
  });

  it('tezkorga o‘tish va tahrir: buyum narxi va summa birga o‘zgaradi', async () => {
    const id = await newOrder([{ area: 2 }], { serviceAddons: both });
    expect(await money(id)).toEqual({ unit: [25000], total: 50000 });
    await edit(id, { orderType: 'express' });
    expect(await money(id)).toEqual({ unit: [35000], total: 70000 });
    await edit(id, { serviceAddons: both.slice(0, 1) });
    expect(await money(id)).toEqual({ unit: [32000], total: 64000 });
    await edit(id, { serviceAddons: [] });
    expect(await money(id)).toEqual({ unit: [30000], total: 60000 });
    expect((await readOrder(id)).serviceAddons).toEqual([]);
  });

  it('buyurtma bo‘linsa ikkala yarmida ham bir martadan', async () => {
    const id = await newOrder([{ area: 2 }, { area: 4 }], {
      serviceAddons: both,
      servicePriceOverrides: [{ serviceId: SQM_SERVICE, unitPrice: 15000 }],
    });
    const order = await ds.getRepository(Order).findOneOrFail({
      where: { id },
      relations: ['items', 'items.service'],
    });
    const delivery = Object.assign(Object.create(OrderDeliveryService.prototype), {
      tenantService: { requireCompanyId: () => COMPANY },
      orderNumberService: new OrderNumberService(ds),
      dataSource: ds,
    }) as OrderDeliveryService;
    const sub = await asUser(admin, () =>
      delivery.splitItemsIntoSubOrder(
        order,
        order.items.filter((i) => Number(i.area) === 4),
      ),
    );
    await asUser(admin, () => support.recalculateOrderTotal(id));
    await asUser(admin, () => support.recalculateOrderTotal(sub.id));
    expect((await money(id)).total).toBe(40000);
    expect((await money(sub.id)).total).toBe(80000);
    expect((await readOrder(sub.id)).serviceAddons).toHaveLength(2);
  });

  /**
   * Butun yo'l (`splitOrder`), faqat ichki qism emas: 2026-12-23 da chegirma,
   * avans va manzil bo'linmasligi aynan shu yerda ko'rinmay kelgan.
   */
  it('bo‘lish: chegirma, avans va «boshqa manzil» ajratilgan buyurtmaga ham o‘tadi', async () => {
    const id = await newOrder([{ area: 6 }, { area: 4 }], {
      servicePriceOverrides: [{ serviceId: SQM_SERVICE, unitPrice: 10000 }],
    });
    const orders = ds.getRepository(Order);
    await orders.update(
      { id },
      {
        discountValue: '10000.00',
        paidAmount: '70000.00',
        serviceAddress: 'Chilonzor 5',
        serviceLocationLat: '41.2800000',
        serviceLocationLng: '69.2000000',
        operatorPerOrder: '5000.00',
        operatorCommissionPercent: '1.000',
        operatorMinOrderAmount: '50000.00',
        driverPickupPercent: '10.000',
      },
    );
    await asUser(admin, () => support.recalculateOrderTotal(id));
    await ds.getRepository(Payment).save({
      companyId: COMPANY,
      orderId: id,
      amount: '70000.00',
      paymentMethod: PaymentMethod.CASH,
      status: PaymentStatus.PENDING,
      type: PaymentType.ADVANCE,
    });
    const [big] = (await itemsOf(id)).filter((i) => Number(i.area) === 6);
    await ds
      .getRepository(OrderItem)
      .update({ id: big.id }, { itemStatus: OrderLifecycleStatus.PACKAGED });

    const delivery = Object.assign(
      Object.create(OrderDeliveryService.prototype),
      {
        tenantService: { requireCompanyId: () => COMPANY },
        orderNumberService: new OrderNumberService(ds),
        dataSource: ds,
        orderRepo: orders,
        support,
        activityLogService: { log: () => Promise.resolve(undefined) },
      },
    ) as OrderDeliveryService;
    const { subOrder } = await asUser(admin, () =>
      delivery.splitOrder(id, { readyItemIds: [big.id] }, admin),
    );

    const parent = await readOrder(id);
    const child = await readOrder(subOrder.id);
    expect(await itemsOf(id)).toHaveLength(1);
    expect((await itemsOf(child.id)).map((i) => i.id)).toEqual([big.id]);
    // 100 000 − 10 000: 60 % va 40 %.
    expect(Number(child.totalAmount)).toBe(54000);
    expect(Number(parent.totalAmount)).toBe(36000);
    // Hozir topshiriladigan qism avval qoplanadi, jami o'sha 70 000.
    expect(Number(child.paidAmount)).toBe(54000);
    expect(Number(parent.paidAmount)).toBe(16000);
    expect(child.serviceAddress).toBe('Chilonzor 5');
    expect(Number(child.serviceLocationLat)).toBe(41.28);
    expect(Number(child.driverPickupPercent)).toBe(10);
    // «Har buyurtma uchun» haq bitta; eng kam summa bo'lishdan oldin bajarilgan.
    expect(Number(child.operatorPerOrder)).toBe(0);
    expect(Number(parent.operatorPerOrder)).toBe(5000);
    expect(Number(child.operatorMinOrderAmount)).toBe(0);
    expect(Number(parent.operatorMinOrderAmount)).toBe(0);
  });

  describe('«alohida qator» hisobi', () => {
    const company = () => ds.getRepository(Company);
    const separate = { mode: 'separate', discount: false, staffPercent: false };
    const setMode = (addonPricing: unknown) =>
      company().update({ id: COMPANY }, { addonPricing } as never);
    const row = async (id: string) => {
      const o = await readOrder(id);
      return {
        subtotal: Number(o.subtotalAmount),
        works: Number(o.addonsAmount),
        total: Number(o.totalAmount),
        payBase: Number(o.prePromoTotal),
      };
    };
    afterEach(() => setMode(null));

    it('foiz faqat yuvishdan; sozlama keyin o‘zgarsa ochiq buyurtma sakramaydi', async () => {
      const ten = { serviceAddons: both, discountPercent: 10 };
      await setMode(separate);
      const apart = await newOrder([{ area: 10 }], ten);
      await setMode(null);
      const inside = await newOrder([{ area: 10 }], ten);
      // 10 m² × 20 000 yuvish + 10 × 5 000 ish.
      const apartRow = { subtotal: 250000, works: 50000, total: 230000, payBase: 180000 };
      const insideRow = { subtotal: 250000, works: 0, total: 225000, payBase: 225000 };
      expect(await row(apart)).toEqual(apartRow);
      expect(await row(inside)).toEqual(insideRow);
      await setMode(separate);
      for (const id of [apart, inside]) {
        await asUser(admin, () => support.recalculateOrderTotal(id));
      }
      expect(await row(apart)).toEqual(apartRow);
      expect(await row(inside)).toEqual(insideRow);
    });

    it('donasiga narx: har buyumga bir marta, SQL hisobot ham shu summani beradi', async () => {
      await services().update(
        { id: SQM_SERVICE },
        {
          addons: [
            { id: COLLECT, name: 'Yig‘ib olish', price: 2000, leg: 'pickup' },
            { id: LAY, name: 'Solib berish', price: 15000, leg: 'delivery', per: 'piece' },
          ],
        },
      );
      await setMode(separate);
      const id = await newOrder([], { serviceAddons: both });
      await pickup(id, [
        { serviceId: SQM_SERVICE, quantity: 1, width: 2, length: 3 },
        {
          serviceId: SQM_SERVICE,
          quantity: 1,
          width: 2,
          length: 2,
          addons: [
            { addonId: COLLECT, count: 0 },
            { addonId: LAY, count: 1 },
          ],
        },
        // O'lchanmagan gilam — ishi ham hali sanalmaydi.
        { serviceId: SQM_SERVICE, quantity: 1 },
      ]);
      // 6 × 22 000 + 15 000; 4 × 20 000 + 15 000. Birlik narxida dona narxi yo'q.
      expect((await money(id)).unit).toEqual([22000, 20000, 22000]);
      const expected = { subtotal: 242000, works: 42000, total: 242000, payBase: 200000 };
      expect(await row(id)).toEqual(expected);
      const [sql] = await ds.query(
        `SELECT SUM(COALESCE(i.area, 0) * i.unit_price + ${pieceWorksSql()}) AS total
           FROM order_items i JOIN orders o ON o.id = i.order_id
           JOIN services s ON s.id = i.service_id WHERE o.id = $1`,
        [id],
      );
      expect(Number(sql.total)).toBe(242000);
    });

    it('bo‘lingan buyurtma ota-buyurtma hisobida qoladi', async () => {
      await setMode(separate);
      const id = await newOrder([{ area: 2 }, { area: 4 }], {
        serviceAddons: both,
        discountPercent: 10,
      });
      await setMode(null);
      const order = await ds.getRepository(Order).findOneOrFail({
        where: { id },
        relations: ['items', 'items.service'],
      });
      const delivery = Object.assign(Object.create(OrderDeliveryService.prototype), {
        tenantService: { requireCompanyId: () => COMPANY },
        orderNumberService: new OrderNumberService(ds),
        dataSource: ds,
      }) as OrderDeliveryService;
      const before = (await row(id)).total;
      const sub = await asUser(admin, () =>
        delivery.splitItemsIntoSubOrder(
          order,
          order.items.filter((i) => Number(i.area) === 4),
        ),
      );
      await asUser(admin, () => support.recalculateOrderTotal(id));
      await asUser(admin, () => support.recalculateOrderTotal(sub.id));
      // 150 000 − 10% × 120 000 = 138 000, bo'linganda ham.
      expect(before).toBe(138000);
      expect((await row(id)).total + (await row(sub.id)).total).toBe(138000);
    });
  });

  it('noma’lum qo‘shimcha rad etiladi', async () => {
    await expect(
      newOrder([], {
        serviceAddons: [{ serviceId: PIECE_SERVICE, addonId: LAY }],
      }),
    ).rejects.toThrow(/Qo‘shimcha xizmat topilmadi/);
  });
});

describe('Buyurtma holati buyumlardan hisoblanadi', () => {
  it('eng orqada qolgan buyum buyurtma holatini belgilaydi', async () => {
    const id = await newOrder([{ area: 5 }, { area: 5 }]);
    const [a, b] = await itemsOf(id);

    // Birinchi buyum yuvishgacha yetdi, ikkinchisi hali yo'lda.
    await moveItem(a.id, OrderLifecycleStatus.IN_TRANSIT);
    await moveItem(a.id, OrderLifecycleStatus.QUEUED);
    await moveItem(a.id, OrderLifecycleStatus.WASHING);
    expect((await readOrder(id)).status).toBe(OrderLifecycleStatus.PENDING);

    // Ikkinchisi ham qo'zg'aldi — endi eng orqadagisi IN_TRANSIT.
    await moveItem(b.id, OrderLifecycleStatus.IN_TRANSIT);
    expect((await readOrder(id)).status).toBe(OrderLifecycleStatus.IN_TRANSIT);

    // Ikkalasi ham yuvilmoqda.
    await moveItem(b.id, OrderLifecycleStatus.QUEUED);
    await moveItem(b.id, OrderLifecycleStatus.WASHING);
    expect((await readOrder(id)).status).toBe(OrderLifecycleStatus.WASHING);
  });

  it('barcha buyum yakunlanganda buyurtma yopiladi va sanalar qo‘yiladi', async () => {
    const id = await newOrder([{ area: 5 }]);
    const [item] = await itemsOf(id);

    for (const status of [
      OrderLifecycleStatus.IN_TRANSIT,
      OrderLifecycleStatus.QUEUED,
      OrderLifecycleStatus.WASHING,
      OrderLifecycleStatus.WASHED,
      OrderLifecycleStatus.PACKAGING,
      OrderLifecycleStatus.PACKAGED,
      OrderLifecycleStatus.READY_FOR_DELIVERY,
      OrderLifecycleStatus.OUT_FOR_DELIVERY,
      OrderLifecycleStatus.COMPLETED,
    ]) {
      await moveItem(item.id, status);
    }

    const order = await readOrder(id);
    expect(order.status).toBe(OrderLifecycleStatus.COMPLETED);
    expect(order.completedAt).toBeTruthy();
    expect(order.deliveredAt).toBeTruthy();
  });

  it('holat o‘zgarishi jurnalga «nimadan nimaga» bo‘lib yoziladi', async () => {
    const id = await newOrder([{ area: 5 }]);
    const [item] = await itemsOf(id);
    await moveItem(item.id, OrderLifecycleStatus.IN_TRANSIT);

    const logs = await ds.getRepository(OrderActivityLog).find({
      where: {
        orderId: id,
        activityType: OrderActivityType.ORDER_STATUS_CHANGED,
      },
    });

    expect(logs).toHaveLength(1);
    expect(logs[0].fromStatus).toBe(OrderLifecycleStatus.PENDING);
    expect(logs[0].toStatus).toBe(OrderLifecycleStatus.IN_TRANSIT);
    // Aktyor yozilgan bo'lsin — «kim» noma'lum qolmasin.
    expect(logs[0].performedById).toBe(ADMIN_ID);
  });
});

// ===========================================================================
// HOLAT — o'tish qoidalari
// ===========================================================================

describe('Holat o‘tish qoidalari', () => {
  it('bosqichdan sakrab o‘tib bo‘lmaydi', async () => {
    const id = await newOrder([{ area: 5 }]);
    const [item] = await itemsOf(id);

    await expect(
      moveItem(item.id, OrderLifecycleStatus.WASHING),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rol o‘z bosqichidan tashqariga o‘tkaza olmaydi', async () => {
    const id = await newOrder([{ area: 5 }]);
    const [item] = await itemsOf(id);

    // Yuvuvchi buyumni yo'lga chiqara olmaydi — bu haydovchi ishi.
    await expect(
      moveItem(item.id, OrderLifecycleStatus.IN_TRANSIT, washer),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });
});

// ===========================================================================
// BEKOR QILISH — terminal holat va pul invarianti
// ===========================================================================

describe('Bekor qilish', () => {
  it('bekor qilingan buyurtma buyumlari ham bekor bo‘ladi', async () => {
    const id = await newOrder([{ area: 5 }, { area: 5 }]);
    await asUser(operator, () =>
      service.cancelOrder(
        id,
        {
          category: CancelReasonCategory.CUSTOMER_REFUSED,
          reason: 'Mijoz voz kechdi',
        } as any,
        operator,
      ),
    );

    expect((await readOrder(id)).status).toBe(OrderLifecycleStatus.CANCELLED);
    for (const item of await itemsOf(id)) {
      expect(item.itemStatus).toBe(OrderLifecycleStatus.CANCELLED);
    }
  });

  it('izohsiz bekor qilib bo‘lmaydi', async () => {
    const id = await newOrder([{ area: 5 }]);
    await expect(
      asUser(operator, () =>
        service.cancelOrder(
          id,
          { category: CancelReasonCategory.OTHER, reason: '   ' } as any,
          operator,
        ),
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('to‘lov qabul qilingan buyurtmani bekor qilib bo‘lmaydi', async () => {
    // Pul "osilib" qolmasligi uchun: avval refund, keyin bekor qilish.
    const id = await newOrder([{ area: 5 }]);
    await ds.getRepository(Order).update({ id }, { paidAmount: '50000.00' });

    await expect(
      asUser(operator, () =>
        service.cancelOrder(
          id,
          { category: CancelReasonCategory.OTHER, reason: 'Sinov' } as any,
          operator,
        ),
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('bekor qilingan buyurtma terminal — buyum qo‘shish uni tiklamaydi', async () => {
    const id = await newOrder([{ area: 5 }]);
    await asUser(operator, () =>
      service.cancelOrder(
        id,
        { category: CancelReasonCategory.OTHER, reason: 'Sinov' } as any,
        operator,
      ),
    );

    // `syncOrderStatus` bekor qilingan buyurtmani qayta hisoblamasligi kerak.
    await expect(
      asUser(admin, () =>
        service.addOrderItems(
          id,
          {
            lines: [
              { serviceId: SQM_SERVICE, quantity: 1, width: 1, length: 1 },
            ],
          } as any,
          admin,
        ),
      ),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect((await readOrder(id)).status).toBe(OrderLifecycleStatus.CANCELLED);
  });
});

// ===========================================================================
// TERMINAL BUYUM — buyurtmadan chiqib ketgan (bekor qilingan / yo'qolgan)
// ===========================================================================

describe('Buyurtmadan chiqib ketgan buyum', () => {
  for (const [nomi, chiqar] of [
    [
      'bekor qilingan',
      (id: string) => service.cancelOrderItem(id, { reason: 'sinov' }, admin),
    ],
    [
      'yo‘qolgan',
      (id: string) => service.markItemLost(id, { reason: 'sinov' }, admin),
    ],
  ] as const) {
    it(`${nomi} buyum buyurtmaning yopilishini TO‘SMAYDI`, async () => {
      // Regressiya: ilgari `every(s => COMPLETED)` edi va bitta chiqib ketgan
      // buyum buyurtmani abadiy ochiq qoldirardi.
      const id = await newOrder([{ area: 5 }, { area: 5 }]);
      const [a, b] = await itemsOf(id);

      await asUser(admin, () => chiqar(a.id));
      // Qolgan buyum to'liq oqimdan o'tadi.
      for (const status of [
        OrderLifecycleStatus.IN_TRANSIT,
        OrderLifecycleStatus.QUEUED,
        OrderLifecycleStatus.WASHING,
        OrderLifecycleStatus.WASHED,
        OrderLifecycleStatus.PACKAGING,
        OrderLifecycleStatus.PACKAGED,
        OrderLifecycleStatus.READY_FOR_DELIVERY,
        OrderLifecycleStatus.OUT_FOR_DELIVERY,
        OrderLifecycleStatus.COMPLETED,
      ]) {
        await moveItem(b.id, status);
      }

      expect((await readOrder(id)).status).toBe(OrderLifecycleStatus.COMPLETED);
    });

    it(`${nomi} buyum uchun mijoz TO‘LAMAYDI`, async () => {
      const id = await newOrder([{ area: 5 }, { area: 5 }]);
      expect(Number((await readOrder(id)).totalAmount)).toBe(200000);

      const [a] = await itemsOf(id);
      await asUser(admin, () => chiqar(a.id));

      // Faqat tirik buyum: 5 m² × 20 000
      expect(Number((await readOrder(id)).subtotalAmount)).toBe(100000);
    });
  }

  it('barcha buyum chiqib ketsa buyurtmaning o‘zi bekor bo‘ladi', async () => {
    // HIMOYA shoxi: ommaviy API orqali bu holatga yetib bo'lmaydi — oxirgi
    // tirik buyumni chiqarish taqiqlangan. Shuning uchun yig'ish qoidasi
    // to'g'ridan-to'g'ri sinaladi: ma'lumot boshqa yo'l bilan shu holatga
    // tushib qolsa (eski yozuv, qo'lda tuzatish) buyurtma osilib qolmasin.
    const id = await newOrder([{ area: 5 }, { area: 5 }]);
    for (const item of await itemsOf(id)) {
      await ds
        .getRepository(OrderItem)
        .update({ id: item.id }, { itemStatus: OrderLifecycleStatus.LOST });
    }

    await asUser(admin, () => support.syncOrderStatus(id, admin));

    const order = await readOrder(id);
    expect(order.status).toBe(OrderLifecycleStatus.CANCELLED);
    expect(order.cancelledAt).toBeTruthy();
    expect(order.cancelReason).toContain('chiqarildi');
  });
});

// ===========================================================================
// HOLAT — «hold» bosqichlari chiziqli oqimdan tashqarida
// ===========================================================================

/**
 * Buyum holatlarini to'g'ridan-to'g'ri yozib, keyin qayta hisoblashni
 * ishga tushiradi.
 *
 * PENDING_INTAKE / PENDING_STORAGE / IN_STORAGE `ORDER_STATUS_FLOW` da YO'Q,
 * shuning uchun ularga `updateItemStatus` orqali yetib bo'lmaydi (bir qadam
 * oldinga qoidasi rad etadi) — ular qabul/ombor oqimlarining natijasi.
 * Bu yerda tekshirilayotgan narsa esa o'sha oqimlar emas, YIG'ISH QOIDASI:
 * «buyumlar shu holatda bo'lsa, buyurtma qaysi holatda ko'rinadi».
 * Shuning uchun holatlar qo'yib qo'yiladi va qayta hisoblash bitta ortiqcha
 * («to'ldiruvchi») buyumni o'chirish orqali chaqiriladi.
 */
async function syncWithStatuses(
  statuses: OrderLifecycleStatus[],
): Promise<Order> {
  const id = await newOrder(
    statuses.map(() => ({ area: 5 })).concat([{ area: 5 }]),
  );
  const items = await itemsOf(id);
  const filler = items[items.length - 1];

  for (let i = 0; i < statuses.length; i++) {
    await ds
      .getRepository(OrderItem)
      .update({ id: items[i].id }, { itemStatus: statuses[i] });
  }

  await asUser(admin, () => service.deleteOrderItem(filler.id, admin));
  return readOrder(id);
}

describe('«Hold» bosqichlari ustuvorligi', () => {
  it('sexga qabul kutilmoqda — eng yuqori ustuvorlik', async () => {
    const order = await syncWithStatuses([
      OrderLifecycleStatus.PENDING_INTAKE,
      OrderLifecycleStatus.WASHING,
    ]);
    expect(order.status).toBe(OrderLifecycleStatus.PENDING_INTAKE);
  });

  it('qabul kutilmoqda ombor tasdig‘idan ham ustun', async () => {
    const order = await syncWithStatuses([
      OrderLifecycleStatus.PENDING_STORAGE,
      OrderLifecycleStatus.PENDING_INTAKE,
    ]);
    expect(order.status).toBe(OrderLifecycleStatus.PENDING_INTAKE);
  });

  it('omborga qo‘yish kutilmoqda — yuvishdan ustun', async () => {
    const order = await syncWithStatuses([
      OrderLifecycleStatus.PENDING_STORAGE,
      OrderLifecycleStatus.WASHING,
    ]);
    expect(order.status).toBe(OrderLifecycleStatus.PENDING_STORAGE);
  });

  it('barcha buyum skladda bo‘lsa — buyurtma skladda', async () => {
    const order = await syncWithStatuses([
      OrderLifecycleStatus.IN_STORAGE,
      OrderLifecycleStatus.IN_STORAGE,
    ]);
    expect(order.status).toBe(OrderLifecycleStatus.IN_STORAGE);
  });

  it('bir buyum skladda, boshqasi ishda — buyurtma ishdagi bosqichda', async () => {
    // Sklad chiziqli oqimda emas, shuning uchun yig'ishda e'tiborga olinmaydi:
    // buyurtma hali tugamagan ishning bosqichini ko'rsatadi.
    const order = await syncWithStatuses([
      OrderLifecycleStatus.IN_STORAGE,
      OrderLifecycleStatus.WASHING,
    ]);
    expect(order.status).toBe(OrderLifecycleStatus.WASHING);
  });
});

// ===========================================================================
// ATOMARLIK — uzilishda hech narsa yozilmasligi
// ===========================================================================

describe('Atomarlik', () => {
  beforeEach(() => {
    emittedEvents = [];
    jest.restoreAllMocks();
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('jurnal yozuvi uzilsa buyum ham, summa ham yozilmaydi', async () => {
    const id = await newOrder([{ area: 5 }]);
    const before = await readOrder(id);
    expect(Number(before.totalAmount)).toBe(100000);

    // Tranzaksiyaning OXIRGI qadami — «buyum qo'shildi» jurnali — yiqiladi.
    // Undan oldin buyum ham, qayta hisoblangan summa ham yozilgan bo'ladi:
    // agar tranzaksiya bo'lmasa, ular bazada qolib ketardi.
    jest
      .spyOn(activityLog, 'log')
      .mockRejectedValueOnce(new Error('jurnal xatosi'));

    await expect(
      asUser(admin, () =>
        service.addOrderItems(
          id,
          {
            lines: [
              { serviceId: SQM_SERVICE, quantity: 1, width: 1, length: 5 },
            ],
          } as any,
          admin,
        ),
      ),
    ).rejects.toThrow('jurnal xatosi');

    const after = await readOrder(id);
    expect(await itemsOf(id)).toHaveLength(1); // yangi buyum yo'q
    expect(Number(after.subtotalAmount)).toBe(100000); // summa eskicha
    expect(Number(after.totalAmount)).toBe(100000);
  });

  it('uzilgan amaldan bildirishnoma hodisasi chiqmaydi', async () => {
    const id = await newOrder([{ area: 5 }]);
    emittedEvents = [];

    jest
      .spyOn(activityLog, 'log')
      .mockRejectedValueOnce(new Error('jurnal xatosi'));

    await expect(
      asUser(admin, () =>
        service.addOrderItems(
          id,
          {
            lines: [
              { serviceId: SQM_SERVICE, quantity: 1, width: 1, length: 5 },
            ],
          } as any,
          admin,
        ),
      ),
    ).rejects.toThrow('jurnal xatosi');

    // Hodisa commitdan keyin chiqadi; rollback bo'lganda navbat tozalanadi —
    // aks holda bo'lmagan o'zgarish haqida bildirishnoma ketardi.
    expect(emittedEvents).toHaveLength(0);
  });

  it('muvaffaqiyatli amalda hodisa commitdan keyin chiqadi', async () => {
    const id = await newOrder([{ area: 5 }]);
    emittedEvents = [];

    await asUser(admin, () =>
      service.addOrderItems(
        id,
        {
          lines: [{ serviceId: SQM_SERVICE, quantity: 1, width: 1, length: 5 }],
        } as any,
        admin,
      ),
    );

    expect(emittedEvents.length).toBeGreaterThan(0);
    expect(Number((await readOrder(id)).totalAmount)).toBe(200000);
  });

  it('buyurtma tahriri uzilsa maydonlar ham, summa ham eskicha qoladi', async () => {
    const id = await newOrder([{ area: 10 }]);
    expect(Number((await readOrder(id)).totalAmount)).toBe(200000);

    jest
      .spyOn(activityLog, 'log')
      .mockRejectedValueOnce(new Error('jurnal xatosi'));

    await expect(
      asUser(admin, () =>
        service.updateOrderByAdmin(
          id,
          { discountPercent: 50, notes: 'chegirma' } as any,
          admin,
        ),
      ),
    ).rejects.toThrow('jurnal xatosi');

    const after = await readOrder(id);
    expect(Number(after.discountPercent)).toBe(0);
    expect(after.notes).toBeNull();
    expect(Number(after.totalAmount)).toBe(200000);
  });
});

describe('Muddatni ko‘chirish', () => {
  it('birinchi muddat saqlanadi, bo‘lingan buyurtmaga ham o‘tadi', async () => {
    const id = await newOrder([{ area: 5 }, { area: 5 }]);
    const first = new Date('2026-12-22T13:00:00.000Z');
    const later = new Date('2026-12-24T13:00:00.000Z');
    await ds.getRepository(Order).update({ id }, { promisedAt: first });
    const move = (at: Date | null, extra = {}) =>
      asUser(admin, () =>
        service.updateOrderByAdmin(
          id,
          { promisedAt: at?.toISOString() ?? null, ...extra } as never,
          admin,
        ),
      );

    await move(later);
    let order = await readOrder(id);
    expect(order.promisedAt).toEqual(later);
    expect(order.originalPromisedAt).toEqual(first);

    const whole = await ds.getRepository(Order).findOneOrFail({
      where: { id },
      relations: ['items', 'items.service'],
    });
    const delivery = Object.assign(
      Object.create(OrderDeliveryService.prototype),
      {
        tenantService: { requireCompanyId: () => COMPANY },
        orderNumberService: new OrderNumberService(ds),
        dataSource: ds,
      },
    ) as OrderDeliveryService;
    const sub = await asUser(admin, () =>
      delivery.splitItemsIntoSubOrder(whole, [whole.items[0]]),
    );
    expect((await readOrder(sub.id)).originalPromisedAt).toEqual(first);

    // Birinchi muddatga qaytarildi — ko'chirilmagan hisoblanadi.
    await move(first);
    order = await readOrder(id);
    expect(order.promisedAt).toEqual(first);
    expect(order.originalPromisedAt).toBeNull();
  });
});

// ===========================================================================
// BUYUMNI CHIQARISH OQIMLARI — bekor qilish, yo'qotish, topish
// ===========================================================================

describe('Buyumni bekor qilish', () => {
  it('buyum chiqadi, tarixda qoladi, summa kamayadi', async () => {
    const id = await newOrder([{ area: 5 }, { area: 5 }]);
    const [a] = await itemsOf(id);

    await asUser(admin, () =>
      service.cancelOrderItem(a.id, { reason: 'Mijoz voz kechdi' }, admin),
    );

    const item = (await itemsOf(id)).find((i) => i.id === a.id)!;
    // Buyum O'CHMAYDI — tarixda qoladi, sabab bilan.
    expect(item.itemStatus).toBe(OrderLifecycleStatus.CANCELLED);
    expect(item.cancelReason).toBe('Mijoz voz kechdi');
    expect(item.cancelledFromStatus).toBe(OrderLifecycleStatus.PENDING);
    expect(item.cancelledById).toBe(ADMIN_ID);
    // Mijoz endi faqat qolgan buyum uchun to'laydi.
    expect(Number((await readOrder(id)).totalAmount)).toBe(100000);
  });

  it('izohsiz bekor qilib bo‘lmaydi', async () => {
    const id = await newOrder([{ area: 5 }, { area: 5 }]);
    const [a] = await itemsOf(id);
    await expect(
      asUser(admin, () =>
        service.cancelOrderItem(a.id, { reason: '   ' }, admin),
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('oxirgi tirik buyumni chiqarib bo‘lmaydi', async () => {
    // Buyurtmaning o'zini bekor qilish kerak — u yerda sabab TOIFASI ham
    // so'raladi, buyum darajasida esa yo'q.
    const id = await newOrder([{ area: 5 }]);
    const [only] = await itemsOf(id);
    await expect(
      asUser(admin, () =>
        service.cancelOrderItem(only.id, { reason: 'sinov' }, admin),
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('allaqachon chiqarilgan buyumni qayta chiqarib bo‘lmaydi', async () => {
    const id = await newOrder([{ area: 5 }, { area: 5 }]);
    const [a] = await itemsOf(id);
    await asUser(admin, () =>
      service.cancelOrderItem(a.id, { reason: 'sinov' }, admin),
    );
    await expect(
      asUser(admin, () =>
        service.cancelOrderItem(a.id, { reason: 'yana' }, admin),
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('ortiqcha to‘lov ko‘rsatiladi, lekin pul o‘z-o‘zidan qaytmaydi', async () => {
    const id = await newOrder([{ area: 5 }, { area: 5 }]);
    await ds.getRepository(Order).update({ id }, { paidAmount: '200000.00' });
    const [a] = await itemsOf(id);

    const result = await asUser(admin, () =>
      service.cancelOrderItem(a.id, { reason: 'Mijoz voz kechdi' }, admin),
    );

    // 200 000 to'langan, 100 000 qoldi → 100 000 ortiqcha.
    expect(Number((result as { overpaidAmount: string }).overpaidAmount)).toBe(
      100000,
    );
    // To'lov TEGILMAYDI — qaytarish admin qaroriga qoladi.
    expect(Number((await readOrder(id)).paidAmount)).toBe(200000);
  });
});

describe('Yo‘qolgan buyum', () => {
  it('yo‘qolgan buyum hisobdan chiqadi va oxirgi bosqich saqlanadi', async () => {
    const id = await newOrder([{ area: 5 }, { area: 5 }]);
    const [a, b] = await itemsOf(id);
    // Buyum sexga yetib kelgan bo'lsin.
    await ds
      .getRepository(OrderItem)
      .update({ id: a.id }, { itemStatus: OrderLifecycleStatus.PACKAGED });

    await asUser(admin, () =>
      service.markItemLost(a.id, { reason: 'Omborda topilmadi' }, admin),
    );

    const item = (await itemsOf(id)).find((i) => i.id === a.id)!;
    expect(item.itemStatus).toBe(OrderLifecycleStatus.LOST);
    expect(item.lostReason).toBe('Omborda topilmadi');
    // Qidiruvni shu bosqichdan boshlash kerak.
    expect(item.lostFromStatus).toBe(OrderLifecycleStatus.PACKAGED);
    expect(Number((await readOrder(id)).totalAmount)).toBe(100000);
    expect(b.id).toBeTruthy();
  });

  it('topilsa AYNAN oldingi bosqichiga qaytadi va summaga qo‘shiladi', async () => {
    const id = await newOrder([{ area: 5 }, { area: 5 }]);
    const [a] = await itemsOf(id);
    await ds
      .getRepository(OrderItem)
      .update({ id: a.id }, { itemStatus: OrderLifecycleStatus.WASHED });

    await asUser(admin, () =>
      service.markItemLost(a.id, { reason: 'topilmadi' }, admin),
    );
    expect(Number((await readOrder(id)).totalAmount)).toBe(100000);

    await asUser(admin, () => service.markItemFound(a.id, admin));

    const item = (await itemsOf(id)).find((i) => i.id === a.id)!;
    expect(item.itemStatus).toBe(OrderLifecycleStatus.WASHED);
    expect(item.lostFromStatus).toBeNull();
    expect(Number((await readOrder(id)).totalAmount)).toBe(200000);
  });

  it('yo‘qolmagan buyumni «topildi» qilib bo‘lmaydi', async () => {
    const id = await newOrder([{ area: 5 }, { area: 5 }]);
    const [a] = await itemsOf(id);
    await expect(
      asUser(admin, () => service.markItemFound(a.id, admin)),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('jurnalga KIM, NIMA, QAYSI BOSQICHDAN yoziladi', async () => {
    const id = await newOrder([{ area: 5 }, { area: 5 }]);
    const [a] = await itemsOf(id);
    await ds
      .getRepository(OrderItem)
      .update({ id: a.id }, { itemStatus: OrderLifecycleStatus.PACKAGED });
    await asUser(admin, () =>
      service.markItemLost(a.id, { reason: 'Omborda yo‘q' }, admin),
    );

    const [log] = await ds.getRepository(OrderActivityLog).find({
      where: { orderId: id, activityType: OrderActivityType.ORDER_ITEM_LOST },
    });
    expect(log.fromStatus).toBe(OrderLifecycleStatus.PACKAGED);
    expect(log.toStatus).toBe(OrderLifecycleStatus.LOST);
    expect(log.performedById).toBe(ADMIN_ID);
    expect(log.shortId).toBe(a.shortId);
  });
});

describe('Buyumni o‘chirish endi cheklangan', () => {
  it('ish boshlangan buyumni o‘chirib bo‘lmaydi — bekor qilish kerak', async () => {
    // Tarix soxta bo‘lib qolmasin: o‘chirish faqat «bu qator xato kiritilgan»
    // holati uchun.
    const id = await newOrder([{ area: 5 }, { area: 5 }]);
    const [a] = await itemsOf(id);
    await ds
      .getRepository(OrderItem)
      .update({ id: a.id }, { itemStatus: OrderLifecycleStatus.WASHING });

    await expect(
      asUser(admin, () => service.deleteOrderItem(a.id, admin)),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('qo‘l tegmagan (pending) buyum o‘chiriladi', async () => {
    const id = await newOrder([{ area: 5 }, { area: 5 }]);
    const [a] = await itemsOf(id);
    await asUser(admin, () => service.deleteOrderItem(a.id, admin));
    expect(await itemsOf(id)).toHaveLength(1);
  });
});

// ===========================================================================
// QABULDA «KELMADI» — nomuvofiqlikni qayd etish
// ===========================================================================

describe('Qabulda buyum kelmadi', () => {
  /** Buyumlarni qabul kutayotgan holatga keltiradi. */
  async function atIntake(orderId: string): Promise<OrderItem[]> {
    for (const item of await itemsOf(orderId)) {
      await ds
        .getRepository(OrderItem)
        .update(
          { id: item.id },
          { itemStatus: OrderLifecycleStatus.PENDING_INTAKE },
        );
    }
    return itemsOf(orderId);
  }

  it('buyum oqimdan chiqadi, lekin TARIXDA qoladi', async () => {
    const id = await newOrder([{ area: 5 }, { area: 5 }]);
    const [a] = await atIntake(id);

    await asUser(admin, () =>
      intake.reportItemNotArrived(
        a.id,
        { note: 'Haydovchi 2 ta dedi, 1 ta keldi' } as never,
        admin,
      ),
    );

    const item = (await itemsOf(id)).find((i) => i.id === a.id)!;
    // O'CHIRILMAYDI — bu nomuvofiqlik dalili.
    expect(item.itemStatus).toBe(OrderLifecycleStatus.LOST);
    expect(item.lostFromStatus).toBe(OrderLifecycleStatus.PENDING_INTAKE);
    expect(item.lostReason).toContain('Tsexga yetib kelmadi');
    expect(item.lostReason).toContain('Haydovchi 2 ta dedi');
    // Mijoz kelmagan buyum uchun to'lamaydi.
    expect(Number((await readOrder(id)).totalAmount)).toBe(100000);
  });

  it('izoh ixtiyoriy — qabul payti ortiqcha to‘siq qo‘yilmaydi', async () => {
    const id = await newOrder([{ area: 5 }, { area: 5 }]);
    const [a] = await atIntake(id);

    await asUser(admin, () =>
      intake.reportItemNotArrived(a.id, {} as never, admin),
    );

    const item = (await itemsOf(id)).find((i) => i.id === a.id)!;
    expect(item.lostReason).toBe('Tsexga yetib kelmadi (qabulda aniqlandi)');
  });

  it('jurnalga alohida hodisa turi bilan yoziladi', async () => {
    // `order_item_lost` dan ATAYLAB alohida: bu yo'qotish emas,
    // nomuvofiqlik — va xabar haydovchiga ketadi.
    const id = await newOrder([{ area: 5 }, { area: 5 }]);
    const [a] = await atIntake(id);
    await asUser(admin, () =>
      intake.reportItemNotArrived(a.id, {} as never, admin),
    );

    const [log] = await ds.getRepository(OrderActivityLog).find({
      where: {
        orderId: id,
        activityType: OrderActivityType.ORDER_ITEM_NOT_ARRIVED,
      },
    });
    expect(log.fromStatus).toBe(OrderLifecycleStatus.PENDING_INTAKE);
    expect(log.toStatus).toBe(OrderLifecycleStatus.LOST);
    expect(log.shortId).toBe(a.shortId);
  });

  it('faqat qabul kutayotgan buyumda ishlaydi', async () => {
    const id = await newOrder([{ area: 5 }, { area: 5 }]);
    const [a] = await itemsOf(id); // hali `pending`
    await expect(
      asUser(admin, () =>
        intake.reportItemNotArrived(a.id, {} as never, admin),
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('oxirgi buyumni «kelmadi» qilib bo‘lmaydi', async () => {
    // Hech narsa kelmagan bo'lsa bu boshqa hodisa — buyurtma bilan ishlash
    // kerak, qabul qiluvchi uni o'zi hal qilmaydi.
    const id = await newOrder([{ area: 5 }]);
    const [only] = await atIntake(id);
    await expect(
      asUser(admin, () =>
        intake.reportItemNotArrived(only.id, {} as never, admin),
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rahbar «xato yozuv edi» deb bekor qila oladi', async () => {
    // Yo'qotish bo'yicha IKKINCHI yechim: buyum topilmadi, chunki u umuman
    // bo'lmagan (haydovchi noto'g'ri yozgan). Aks holda xato yozuv abadiy
    // «yo'qolgan» bo'lib qolib, yo'qotish hisobotini ifloslantirardi.
    const id = await newOrder([{ area: 5 }, { area: 5 }]);
    const [a] = await atIntake(id);
    await asUser(admin, () =>
      intake.reportItemNotArrived(a.id, {} as never, admin),
    );

    await asUser(admin, () =>
      service.cancelOrderItem(
        a.id,
        { reason: 'Haydovchi xato yozgan, bunday buyum bo‘lmagan' } as never,
        admin,
      ),
    );

    const item = (await itemsOf(id)).find((i) => i.id === a.id)!;
    expect(item.itemStatus).toBe(OrderLifecycleStatus.CANCELLED);
    // Yo'qotish izlari tozalanadi — bu endi yo'qotish emas.
    expect(item.lostFromStatus).toBeNull();
    expect(item.lostReason).toBeNull();
    // Haqiqiy bosqich tarixda qoladi («lost» emas).
    expect(item.cancelledFromStatus).toBe(OrderLifecycleStatus.PENDING_INTAKE);
    expect(item.cancelReason).toContain('xato yozgan');
  });

  it('yo‘qolgan buyumni bekor qilishda «oxirgi buyum» qoidasi qo‘llanmaydi', async () => {
    // Yo'qolgan buyum allaqachon oqimdan tashqarida — uni bekor qilish tirik
    // buyumlar sonini kamaytirmaydi.
    const id = await newOrder([{ area: 5 }, { area: 5 }]);
    const [a] = await atIntake(id);
    await asUser(admin, () =>
      intake.reportItemNotArrived(a.id, {} as never, admin),
    );
    // Endi faqat 1 ta tirik buyum qoldi — lekin yo'qolganini bekor qilish
    // baribir ishlaydi.
    await asUser(admin, () =>
      service.cancelOrderItem(a.id, { reason: 'xato' } as never, admin),
    );
    expect(
      (await itemsOf(id)).find((i) => i.id === a.id)!.itemStatus,
    ).toBe(OrderLifecycleStatus.CANCELLED);
  });

  it('haydovchi mashinasidan topilsa qabul kutish holatiga qaytadi', async () => {
    const id = await newOrder([{ area: 5 }, { area: 5 }]);
    const [a] = await atIntake(id);
    await asUser(admin, () =>
      intake.reportItemNotArrived(a.id, {} as never, admin),
    );

    await asUser(admin, () => service.markItemFound(a.id, admin));

    const item = (await itemsOf(id)).find((i) => i.id === a.id)!;
    expect(item.itemStatus).toBe(OrderLifecycleStatus.PENDING_INTAKE);
    expect(Number((await readOrder(id)).totalAmount)).toBe(200000);
  });
});

// ===========================================================================
// LOGISTIKA — dual topshirish qulfi va haydovchi tayinlash
// ===========================================================================
describe('Logistika', () => {
  const DRIVER_ID = 'd0d0d0d0-0000-4000-8000-000000000006';
  const driver: AuthUser = {
    sub: DRIVER_ID,
    userId: DRIVER_ID,
    companyId: COMPANY,
    role: UserRole.DRIVER,
    fullName: 'Haydovchi',
  };

  it('sex va haydovchi bir vaqtda bossa ham buyurtma sexdan to‘liq chiqadi', async () => {
    const id = await newOrder([{ area: 4 }]);
    // Qadoqlangan va yetkazish rejalashtirilgan holat — dual topshirish oldi.
    await ds.getRepository(Order).update(id, {
      status: OrderLifecycleStatus.READY_FOR_DELIVERY,
      deliveryMode: OrderLogisticsMode.DRIVER,
      deliveryDriverId: DRIVER_ID,
    });
    await ds
      .getRepository(OrderItem)
      .update(
        { orderId: id },
        { itemStatus: OrderLifecycleStatus.READY_FOR_DELIVERY },
      );

    // Qulfsiz ikkalasi ham ikkinchi tomonni bo'sh ko'rib, buyurtma
    // «ikkala belgi bor, lekin chiqmagan» holatida qotardi.
    await Promise.all([
      asUser(admin, () => workshop.releaseWorkshop(id, admin)),
      asUser(driver, () => workshop.releaseWorkshop(id, driver)),
    ]);

    const row = await readOrder(id);
    expect(row.workshopDispatchStaffAt).not.toBeNull();
    expect(row.workshopDispatchDriverAt).not.toBeNull();
    expect(row.workshopReleasedAt).not.toBeNull();
  });

  it('haydovchida bir vaqtda bitta «Yo‘lda» — ikkinchisi birinchisi mashinaga olingach', async () => {
    const first = await newOrder([{ area: 4 }]);
    const second = await newOrder([{ area: 4 }]);
    for (const id of [first, second]) {
      await ds
        .getRepository(Order)
        .update(id, { status: OrderLifecycleStatus.PENDING, driverId: DRIVER_ID });
    }
    await asUser(driver, () => intake.confirmEnRoute(first, driver));
    await expect(
      asUser(driver, () => intake.confirmEnRoute(second, driver)),
    ).rejects.toThrow(/№\s\d+/);
    expect((await readOrder(second)).status).toBe(OrderLifecycleStatus.PENDING);

    // Birinchi mijozdan gilam olindi — endi keyingisiga yo'l.
    await ds.getRepository(Order).update(first, { pickupInVanAt: new Date() });
    await asUser(driver, () => intake.confirmEnRoute(second, driver));
    expect((await readOrder(second)).status).toBe(
      OrderLifecycleStatus.IN_TRANSIT,
    );
  });

  describe('haydovchi vaqtni ko‘chirdi', () => {
    const inHours = (h: number) => new Date(Date.now() + h * 3600_000);
    const visits = () => ds.getRepository(OrderVisit);
    let delivery: OrderDeliveryService;

    beforeEach(async () => {
      // Oldingi testlarning ochiq ishi «bitta mijoz» qoidasiga aralashmasin.
      await ds.query(
        `UPDATE orders SET driver_id = NULL, delivery_driver_id = NULL
          WHERE driver_id = $1 OR delivery_driver_id = $1`,
        [DRIVER_ID],
      );
      const deps = intake as unknown as Record<string, unknown>;
      delivery = Object.assign(Object.create(OrderDeliveryService.prototype), {
        orderRepo: ds.getRepository(Order),
        itemRepo: ds.getRepository(OrderItem),
        dataSource: ds,
        tenantService: deps.tenantService,
        support: deps.support,
        activityLogService: deps.activityLogService,
      }) as OrderDeliveryService;
    });

    async function onTheWay(leg: 'pickup' | 'delivery') {
      const id = await newOrder([{ area: 4 }]);
      const status =
        leg === 'pickup'
          ? OrderLifecycleStatus.IN_TRANSIT
          : OrderLifecycleStatus.OUT_FOR_DELIVERY;
      await ds.getRepository(Order).update(
        id,
        leg === 'pickup'
          ? { status, driverId: DRIVER_ID, pickupEnRouteAt: new Date() }
          : {
              status,
              deliveryMode: OrderLogisticsMode.DRIVER,
              deliveryDriverId: DRIVER_ID,
              deliveryEnRouteAt: new Date(),
              workshopReleasedAt: new Date(),
            },
      );
      if (leg === 'delivery') {
        await ds.getRepository(OrderItem).update({ orderId: id }, { itemStatus: status });
      }
      await visits().insert({ companyId: COMPANY, orderId: id, leg, driverId: DRIVER_ID, buttonAt: new Date() });
      return id;
    }
    const nextCustomer = async () => {
      const id = await newOrder([{ area: 4 }]);
      await ds
        .getRepository(Order)
        .update(id, { status: OrderLifecycleStatus.PENDING, driverId: DRIVER_ID });
      return asUser(driver, () => intake.confirmEnRoute(id, driver));
    };

    it('ertaga surilgan yetkazish keyingi mijozga yo‘lni to‘smaydi, gilam mashinada qoladi', async () => {
      const id = await onTheWay('delivery');
      const at = inHours(26);
      await asUser(driver, () =>
        delivery.rescheduleByDriver(id, driver, { scheduledAt: at.toISOString(), windowKind: 'exact' }),
      );
      const row = await readOrder(id);
      expect(row.status).toBe(OrderLifecycleStatus.READY_FOR_DELIVERY);
      expect(row.deliveryDriverId).toBe(DRIVER_ID);
      expect(row.workshopReleasedAt).not.toBeNull();
      expect(row.deliveryEnRouteAt).toBeNull();
      expect(row.deliveryScheduledAt).toEqual(at);
      expect((await itemsOf(id)).map((i) => i.itemStatus)).toEqual([
        OrderLifecycleStatus.READY_FOR_DELIVERY,
      ]);
      await expect(nextCustomer()).resolves.toBeDefined();
    });

    it('oldingi yetib kelish belgisi keyingi borishga o‘tmaydi', async () => {
      const id = await onTheWay('pickup');
      await asUser(driver, () => intake.failPickupVisit(id, driver, { reason: 'not_home' }));
      // Ofis qaror qilguncha dalil turadi: haydovchi haqiqatan borgan.
      expect(await visits().countBy({ orderId: id })).toBe(1);
      await ds.getRepository(Order).update(id, { driverId: DRIVER_ID, visitFailedAt: null });
      await asUser(driver, () => intake.confirmEnRoute(id, driver));
      expect(await visits().countBy({ orderId: id })).toBe(0);
    });

    it('ertaga surilgan olib kelish ham yo‘lni to‘smaydi', async () => {
      const id = await onTheWay('pickup');
      await asUser(driver, () =>
        intake.rescheduleByDriver(id, driver, {
          scheduledAt: inHours(26).toISOString(),
          windowKind: 'exact',
        }),
      );
      const row = await readOrder(id);
      expect(row.status).toBe(OrderLifecycleStatus.PENDING);
      expect(row.driverId).toBe(DRIVER_ID);
      await expect(nextCustomer()).resolves.toBeDefined();
    });

    it('ofis surganda ham haydovchi bo‘shaydi — ikkala turda', async () => {
      const window = { scheduledAt: inHours(26).toISOString(), kind: 'exact' as const };
      const drop = await onTheWay('delivery');
      await asUser(operator, () =>
        delivery.assignDeliveryDriver(
          drop,
          { deliveryScheduledAt: window.scheduledAt, deliveryWindowKind: window.kind },
          operator,
        ),
      );
      expect(await readOrder(drop)).toMatchObject({
        status: OrderLifecycleStatus.READY_FOR_DELIVERY,
        deliveryDriverId: DRIVER_ID,
        deliveryEnRouteAt: null,
      });

      const take = await onTheWay('pickup');
      await asUser(admin, () =>
        service.updateOrderByAdmin(
          take,
          { pickupScheduledAt: window.scheduledAt, pickupWindowKind: window.kind } as never,
          admin,
        ),
      );
      expect(await readOrder(take)).toMatchObject({
        status: OrderLifecycleStatus.PENDING,
        driverId: DRIVER_ID,
        pickupEnRouteAt: null,
      });
      await expect(nextCustomer()).resolves.toBeDefined();
    });

    it('yo‘ldagi yetkazishda ofis haydovchini almashtira olmaydi', async () => {
      const id = await onTheWay('delivery');
      await expect(
        asUser(operator, () =>
          delivery.assignDeliveryDriver(
            id,
            { deliveryDriverId: null, deliveryScheduledAt: inHours(26).toISOString() },
            operator,
          ),
        ),
      ).rejects.toBeInstanceOf(BadRequestException);
    });

    it('yaqin vaqtga surilsa haydovchi yo‘lda qoladi', async () => {
      const id = await onTheWay('delivery');
      await asUser(driver, () =>
        delivery.rescheduleByDriver(id, driver, {
          scheduledAt: inHours(0.5).toISOString(),
          windowKind: 'exact',
        }),
      );
      expect((await readOrder(id)).status).toBe(OrderLifecycleStatus.OUT_FOR_DELIVERY);
      expect(await visits().countBy({ orderId: id })).toBe(1);
    });

    it('«Tsexga qaytarish» bekor qilinsa kelishilgan vaqt tiklanadi', async () => {
      const id = await onTheWay('delivery');
      const at = inHours(1);
      const end = inHours(3);
      await ds.getRepository(Order).update(id, {
        deliveryScheduledAt: at,
        deliveryWindowEnd: end,
        deliveryWindowKind: 'range',
      });
      const left = (await readOrder(id)).deliveryEnRouteAt;
      await asUser(driver, () => delivery.returnToStorage(id, {} as never, driver));
      expect((await readOrder(id)).deliveryScheduledAt).toBeNull();
      await asUser(driver, () => delivery.undoReturnHandover(id, driver));
      const row = await readOrder(id);
      expect(row.status).toBe(OrderLifecycleStatus.OUT_FOR_DELIVERY);
      expect([row.deliveryScheduledAt, row.deliveryWindowEnd, row.deliveryWindowKind]).toEqual([
        at,
        end,
        'range',
      ]);
      expect(row.deliveryEnRouteAt).toEqual(left);
    });
  });

  it('haydovchi bo‘lmagan odamga olib kelish tayinlanmaydi', async () => {
    const id = await newOrder([{ area: 4 }]);
    await expect(
      asUser(operator, () =>
        intake.assignDriver(id, { driverId: WASHER_ID }, operator),
      ),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect((await readOrder(id)).driverId).not.toBe(WASHER_ID);

    await asUser(operator, () =>
      intake.assignDriver(id, { driverId: DRIVER_ID }, operator),
    );
    expect((await readOrder(id)).driverId).toBe(DRIVER_ID);
  });
});

// ===========================================================================
// BUYUM YORLIG'I — har bosqichda skaner, isbot BIR MARTALIK
// ===========================================================================

/**
 * Haqiqiy `OrderLabelService` va u ulangan sex servisi bilan: qabul (o'qish ≠
 * qabul), yuvish/qadoqlash (buyum bo'yicha) va ombor/sexdan berish/topshirish
 * (buyurtma bo'yicha). Asosiy qoida — isbot bir martalik: amal bekor qilinib
 * qayta bosilsa YOKI boshqa buyum uchun skanersiz o'tib bo'lmaydi
 * (foydalanuvchi topgan xato).
 */
describe('Buyum yorlig‘i — skaner har bosqichda', () => {
  let labels: OrderLabelService;
  let labeledWorkshop: OrderWorkshopService;

  beforeAll(async () => {
    const companyRepo = ds.getRepository(Company);
    await companyRepo.update(
      { id: COMPANY },
      { itemLabelsEnabled: true, itemLabelsEnabledAt: new Date('2020-01-01') },
    );
    labels = new OrderLabelService(
      ds.getRepository(Order),
      ds.getRepository(OrderItem),
      companyRepo,
      ds.getRepository(ItemLabelEvent),
      new TenantService(),
      new CompanyPermissionsService(companyRepo),
    );
    labeledWorkshop = new OrderWorkshopService(
      ds.getRepository(Order),
      ds.getRepository(OrderItem),
      ds.getRepository(OrderItemWasher),
      ds.getRepository(OrderItemPackager),
      ds.getRepository(User),
      new TenantService(),
      new CompanyPermissionsService(companyRepo),
      new CompanyFieldRulesService(companyRepo),
      new CompanyTimingsService(companyRepo),
      new OrderLifecycleService(),
      activityLog,
      ds,
      support,
      { assertCanWork: () => Promise.resolve(undefined) } as never,
      { assertCanStartWork: () => Promise.resolve(undefined) } as never,
      labels,
    );
  });

  afterAll(async () => {
    await ds
      .getRepository(Company)
      .update({ id: COMPANY }, { itemLabelsEnabled: false, itemLabelsEnabledAt: null });
  });

  /** Ikki buyumli buyurtma, yorliqlari chop etilgan; kodlar qaytadi. */
  async function labeledOrder() {
    const id = await newOrder([{ area: 5 }, { area: 6 }]);
    const printed = await asUser(admin, () => labels.print(id, admin));
    const items = await itemsOf(id);
    const code = (itemId: string) => printed.labels.find((l) => l.itemId === itemId)!.code;
    return { id, a: items[0], b: items[1], codeA: code(items[0].id), codeB: code(items[1].id) };
  }

  // Isbot skanerlaganning o'ziniki, `move` esa rahbar nomidan — shuning uchun admin.
  const proof = (
    orderId: string,
    code: string,
    step: any,
    itemId?: string,
    by = admin,
  ) =>
    asUser(by, () =>
      labels.proof(orderId, { code, method: 'scan', step, itemId }, by),
    );
  const proofsOf = async (itemId: string) =>
    (await ds.getRepository(OrderItem).findOneByOrFail({ id: itemId })).labelProofs ?? {};
  const toQueued = async (itemId: string) => {
    await moveItem(itemId, OrderLifecycleStatus.IN_TRANSIT);
    await moveItem(itemId, OrderLifecycleStatus.QUEUED);
  };
  const move = (itemId: string, status: OrderLifecycleStatus) =>
    asUser(admin, () => labeledWorkshop.updateItemStatus(itemId, { status }, admin));

  it('qabul: o‘qish yozmaydi, «Ha» qabul qiladi, qayta o‘qish — «allaqachon»', async () => {
    const { id, a, codeA } = await labeledOrder();
    const check = await asUser(admin, () => labels.intakeCheck(id, codeA, admin));
    expect(check.status).toBe('ok');
    expect((await ds.getRepository(OrderItem).findOneByOrFail({ id: a.id })).intakeScannedAt).toBeNull();

    await asUser(admin, () => labels.intakeScan(id, codeA, 'scan', admin));
    expect((await ds.getRepository(OrderItem).findOneByOrFail({ id: a.id })).intakeScannedAt).toBeTruthy();
    expect((await asUser(admin, () => labels.intakeCheck(id, codeA, admin))).status).toBe('already');
  });

  it('haydovchi qatorlarni qayta saqlasa — yopishtirilgan yorliqlar o‘lmaydi', async () => {
    const id = await newOrder([]);
    await ds.getRepository(Order).update({ id }, { status: OrderLifecycleStatus.IN_TRANSIT });
    const save = (lines: any[]) =>
      asUser(admin, () => intake.recordPickupItems(id, { lines }, admin));

    await save([{ serviceId: SQM_SERVICE, quantity: 3 }]);
    await asUser(admin, () => labels.print(id, admin));
    const [a, b, c] = await itemsOf(id);
    const orderNo = a.shortId.split('-')[0];

    await save([
      { itemId: a.id, serviceId: SQM_SERVICE, quantity: 1, width: 2, length: 3 },
      { itemId: c.id, serviceId: SQM_SERVICE, quantity: 1 },
      { serviceId: PIECE_SERVICE, quantity: 1 },
    ]);

    const after = await itemsOf(id);
    const byId = new Map(after.map((i) => [i.id, i]));
    expect(byId.has(b.id)).toBe(false);
    expect(byId.get(a.id)).toMatchObject({ labelCode: a.labelCode, shortId: a.shortId });
    expect(Number(byId.get(a.id)!.area)).toBe(6);
    expect(byId.get(c.id)).toMatchObject({ labelCode: c.labelCode, shortId: c.shortId });
    const added = after.filter((i) => i.id !== a.id && i.id !== c.id);
    // O'rtadagi 2-buyum o'chdi — yangisi 3 ni takrorlamaydi.
    expect(added.map((i) => i.shortId)).toEqual([`${orderNo}-4`]);
    expect(added[0]!.labelPrintedAt).toBeNull();

    // O'lchami o'zgargan buyum yorlig'i ESKIRDI, o'zgarmaganiniki — yo'q.
    const list = async () =>
      new Map(
        (await asUser(admin, () => labels.checklist(id, admin))).items.map((i) => [i.id, i]),
      );
    expect((await list()).get(a.id)).toMatchObject({ printed: false, stale: true });
    expect((await list()).get(c.id)).toMatchObject({ printed: true, stale: false });
    expect((await list()).get(added[0]!.id)).toMatchObject({ printed: false, stale: false });
    await expect(
      asUser(admin, async () => labels.assertPickupReady(id, await itemsOf(id))),
    ).rejects.toThrow(/2 ta buyumga/);
    await asUser(admin, () => labels.reissue(a.id, undefined, admin));
    expect((await list()).get(a.id)).toMatchObject({ printed: true, stale: false });

    // Yorlig'i bor buyumning xizmati o'zgarsa — buyum va raqami qoladi, yorlig'i eskiradi.
    await save([
      { itemId: a.id, serviceId: PIECE_SERVICE, quantity: 1 },
      { itemId: c.id, serviceId: SQM_SERVICE, quantity: 1 },
      { itemId: added[0]!.id, serviceId: PIECE_SERVICE, quantity: 1 },
    ]);
    const final = await itemsOf(id);
    expect(final.find((i) => i.id === a.id)).toMatchObject({
      shortId: a.shortId,
      serviceId: PIECE_SERVICE,
    });
    expect((await list()).get(a.id)).toMatchObject({ printed: false, stale: true });
    expect(final.find((i) => i.id === c.id)?.labelCode).toBe(c.labelCode);
  });

  it('sex qabulida (mijoz o‘zi olib keldi) qayta saqlash ham yorliqni saqlaydi', async () => {
    const id = await newOrder([], { pickupMode: 'customer' });
    const save = (lines: any[]) =>
      asUser(admin, () => intake.receiveCustomerAtIntake(id, { lines }, admin));

    await save([{ serviceId: SQM_SERVICE, quantity: 2 }]);
    await asUser(admin, () => labels.print(id, admin));
    const [a, b] = await itemsOf(id);
    const orderNo = a.shortId.split('-')[0];

    await save([
      { itemId: b.id, serviceId: SQM_SERVICE, quantity: 1, width: 1, length: 2 },
      { serviceId: SQM_SERVICE, quantity: 1 },
    ]);

    const after = await itemsOf(id);
    expect(after.some((i) => i.id === a.id)).toBe(false);
    const kept = after.find((i) => i.id === b.id);
    expect(kept).toMatchObject({ labelCode: b.labelCode, shortId: b.shortId });
    expect(Number(kept!.area)).toBe(2);
    expect(after.filter((i) => i.id !== b.id).map((i) => i.shortId)).toEqual([
      `${orderNo}-3`,
    ]);
  });

  it('qabul: boshqa buyurtma yorlig‘i holati bilan, «Mos emas» qabul qilmaydi', async () => {
    const first = await labeledOrder();
    const second = await labeledOrder();
    await toQueued(second.a.id);
    const other = await asUser(admin, () => labels.intakeCheck(first.id, second.codeA, admin));
    expect(other).toMatchObject({
      status: 'other_order',
      awaitingIntake: false,
      itemStatus: OrderLifecycleStatus.QUEUED,
    });

    await asUser(admin, () => labels.intakeMismatch(first.id, first.codeB, admin));
    const b = await ds.getRepository(OrderItem).findOneByOrFail({ id: first.b.id });
    expect(b.intakeScannedAt).toBeNull();
    const events = await ds.getRepository(ItemLabelEvent).findBy({ orderItemId: first.b.id, kind: 'mismatch' });
    expect(events).toHaveLength(1);
  });

  it('begona QR xato urinishga sanalmaydi', async () => {
    const { id } = await labeledOrder();
    const before = await ds.getRepository(ItemLabelEvent).countBy({ kind: 'failed' });
    await expect(
      asUser(admin, () => labels.intakeCheck(id, 'https://t.me/cleanet', admin)),
    ).rejects.toThrow(BadRequestException);
    expect(await ds.getRepository(ItemLabelEvent).countBy({ kind: 'failed' })).toBe(before);
  });

  it('yuvish → qadoqlash: boshlashda skaner, tugatishda yo‘q, isbot bir martalik', async () => {
    const { id, a, codeA } = await labeledOrder();
    await toQueued(a.id);

    // Boshlash skanersiz o'tmaydi.
    await expect(move(a.id, OrderLifecycleStatus.WASHING)).rejects.toThrow(/skanerlang/);
    await proof(id, codeA, 'wash_start', a.id);
    await move(a.id, OrderLifecycleStatus.WASHING);
    expect((await proofsOf(a.id)).wash_start).toBeUndefined();
    // Tugatish — skanersiz (buyum o'sha odamning qo'lida).
    await move(a.id, OrderLifecycleStatus.WASHED);

    await expect(move(a.id, OrderLifecycleStatus.PACKAGING)).rejects.toThrow(/skanerlang/);
    await proof(id, codeA, 'pack_start', a.id);
    await move(a.id, OrderLifecycleStatus.PACKAGING);
    expect((await proofsOf(a.id)).pack_start).toBeUndefined();
    await move(a.id, OrderLifecycleStatus.PACKAGED);
  });

  it('bekor qilinib qayta bosilsa — yana skaner kerak', async () => {
    const { id, a, codeA } = await labeledOrder();
    await toQueued(a.id);
    const item = await ds.getRepository(OrderItem).findOneByOrFail({ id: a.id });
    await proof(id, codeA, 'wash_start', a.id);
    const check = () =>
      asUser(admin, async () =>
        labels.assertItemProof(
          await ds.getRepository(OrderItem).findOneByOrFail({ id: item.id }),
          'wash_start',
          admin,
        ),
      );
    // Tekshiruvning o'zi isbotni yemaydi: forma xato bersa qayta skaner kerak emas.
    await check();
    const used = await check();
    // Amal bajarildi (keyin bekor qilinsa ham isbot ishlatilgan).
    await labels.consume(ds.manager, used);
    await expect(check()).rejects.toThrow(/skanerlang/);
  });

  it('birov skanerlagan buyumni boshqasi boshlay olmaydi', async () => {
    const { id, a, codeA } = await labeledOrder();
    await toQueued(a.id);
    await proof(id, codeA, 'wash_start', a.id, washer);
    await expect(move(a.id, OrderLifecycleStatus.WASHING)).rejects.toThrow(/skanerlang/);
    await proof(id, codeA, 'wash_start', a.id);
    await move(a.id, OrderLifecycleStatus.WASHING);
  });

  it('bir vaqtda ikki bosish: ish haqi ham, asosiy yuvuvchi ham bitta', async () => {
    const id = await newOrder([{ area: 5 }]);
    const [a] = await itemsOf(id);
    await toQueued(a.id);
    const start = () =>
      asUser(washer, () => labeledWorkshop.measureAndWash(a.id, { area: 5 }, washer));
    const started = await Promise.allSettled([start(), start(), start()]);
    expect(started.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(
      await ds.getRepository(OrderItemWasher).countBy({ orderItemId: a.id, isLead: true }),
    ).toBe(1);

    const finish = () =>
      asUser(washer, () => labeledWorkshop.completeWash(a.id, { dry: true }, washer));
    const finished = await Promise.allSettled([finish(), finish(), finish()]);
    expect(finished.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(
      await ds.getRepository(OrderItemWorkLog).countBy({ orderItemId: a.id }),
    ).toBe(1);

    // Keyinroq kelgan ikkinchi bosish ham (internet sekin) haq qo'shmaydi.
    await expect(finish()).rejects.toThrow('hozir yuvilmayapti');
    await expect(move(a.id, OrderLifecycleStatus.WASHED)).rejects.toThrow(
      'allaqachon shu bosqichda',
    );
    expect(
      await ds.getRepository(OrderItemWorkLog).countBy({ orderItemId: a.id }),
    ).toBe(1);
  });

  it('tsex «berdim» va haydovchi «oldim» ni bir paytda skanerlasa ikkalasi ham qoladi', async () => {
    const { id, a, codeA } = await labeledOrder();
    await Promise.all([proof(id, codeA, 'dispatch'), proof(id, codeA, 'load')]);
    expect(Object.keys(await proofsOf(a.id)).sort()).toEqual(['dispatch', 'load']);
  });

  it('bitta buyum skaneri boshqasini ochmaydi (9-1 ≠ 9-2)', async () => {
    const { id, a, b, codeA, codeB } = await labeledOrder();
    await toQueued(a.id);
    await toQueued(b.id);
    await proof(id, codeA, 'wash_start', a.id);
    await move(a.id, OrderLifecycleStatus.WASHING);
    await expect(move(b.id, OrderLifecycleStatus.WASHING)).rejects.toThrow(/skanerlang/);

    // Bitta buyum amalida boshqa buyumning yorlig'i — rad.
    await expect(proof(id, codeA, 'wash_start', b.id)).rejects.toThrow(BadRequestException);
    await proof(id, codeB, 'wash_start', b.id);
    await move(b.id, OrderLifecycleStatus.WASHING);
  });

  it('tekshiruv: boshqa buyum, boshqa buyurtma, allaqachon — hech narsa yozmaydi', async () => {
    const first = await labeledOrder();
    const second = await labeledOrder();
    const check = (code: string, itemId?: string) =>
      asUser(washer, () =>
        labels.proofCheck(first.id, { code, step: 'wash_start', itemId }, washer),
      );
    expect((await check(first.codeB, first.a.id)).status).toBe('wrong_item');
    expect((await check(second.codeA, first.a.id)).status).toBe('other_order');
    expect((await check(first.codeA, first.a.id)).status).toBe('ok');
    expect((await proofsOf(first.a.id)).wash_start).toBeUndefined();

    await proof(first.id, first.codeA, 'wash_start', first.a.id, washer);
    expect((await check(first.codeA, first.a.id)).status).toBe('already');
  });

  it('«Xato edi» isbotni olib tashlaydi', async () => {
    const { id, a, codeA } = await labeledOrder();
    await toQueued(a.id);
    await proof(id, codeA, 'wash_start', a.id, washer);
    await asUser(washer, () => labels.proofUndo(id, { itemId: a.id, step: 'wash_start' }, washer));
    expect((await proofsOf(a.id)).wash_start).toBeUndefined();
    await expect(move(a.id, OrderLifecycleStatus.WASHING)).rejects.toThrow(/skanerlang/);
  });

  it('buyurtma amallari (ombor, sexdan berish, yuklash, topshirish): hammasi skanerlanmaguncha yo‘q, keyin isbot o‘chadi', async () => {
    const { id, a, b, codeA, codeB } = await labeledOrder();
    for (const step of ['storage', 'dispatch', 'load', 'delivery'] as const) {
      const assert = () => asUser(admin, () => labels.assertOrderProof(id, step, admin));
      await expect(assert()).rejects.toThrow('2 ta buyum skanerlanmagan');
      await proof(id, codeA, step);
      await expect(assert()).rejects.toThrow('1 ta buyum skanerlanmagan');
      await proof(id, codeB, step);
      const used = await asUser(admin, () => labels.assertOrderProof(id, step, admin));
      await labels.consume(ds.manager, used);
      expect((await proofsOf(a.id))[step]).toBeUndefined();
      expect((await proofsOf(b.id))[step]).toBeUndefined();
      // Qayta bosish — yana skaner.
      await expect(
        asUser(admin, () => labels.assertOrderProof(id, step, admin)),
      ).rejects.toThrow('2 ta buyum skanerlanmagan');
    }
  });
});


describe('Yuvish bo‘limlari va xodim ishlari', () => {
  const NODIRA = '7a7a7a7a-0000-4000-8000-000000000001';
  const VALI = '7a7a7a7a-0000-4000-8000-000000000002';
  const nodira: AuthUser = { ...washer, sub: NODIRA, userId: NODIRA };
  const vali: AuthUser = {
    ...washer,
    sub: VALI,
    userId: VALI,
    role: UserRole.PACKAGER,
  };
  const S = OrderLifecycleStatus;
  let lines: WashLinesService;
  let query: OrderQueryService;
  let rotor = '';
  let soft = '';
  let carpet: OrderItem;
  let chair: OrderItem;

  const queue = async (
    user: AuthUser,
    department: 'wash' | 'pack',
    stage: string,
  ) => {
    const res = await asUser(user, () =>
      query.findWorkQueue(user, { department, stage, limit: 100 } as never),
    );
    const sum = await asUser(user, () =>
      query.getTasksSummary(user, department),
    );
    const counts = sum as unknown as Record<string, number>;
    const key = {
      queued: 'queuedItems',
      washing: 'washingItems',
      queue: 'queueItems',
      drying: 'dryingItems',
      packaging: 'packagingItems',
    }[stage] as string;
    // Son ro'yxat bilan bir xil.
    expect(counts[key]).toBe(res.data.length);
    return (res.data as { id: string }[]).map((i) => i.id);
  };
  const setWorker = (id: string, lineIds: string[], both: boolean) =>
    asUser(admin, () => lines.setWorker(id, {
        wash: lineIds,
        pack: both ? lineIds : [],
        works: [],
      }));
  const wash = (user: AuthUser, item: OrderItem) =>
    asUser(user, () =>
      workshop.measureAndWash(item.id, { area: 2 } as never, user),
    );

  beforeAll(async () => {
    const users = ds.getRepository(User);
    await users.save([
      users.create({
        id: NODIRA,
        companyId: COMPANY,
        fullName: 'Nodira',
        phone: '+998900000071',
        passwordHash: 'x',
        role: UserRole.WASHER,
      }),
      users.create({
        id: VALI,
        companyId: COMPANY,
        fullName: 'Vali',
        phone: '+998900000072',
        passwordHash: 'x',
        role: UserRole.PACKAGER,
      }),
    ]);
    await ds
      .getRepository(Service)
      .update(PIECE_SERVICE, { washerRate: '5000', packagerRate: '2000' });
    const companyRepo = ds.getRepository(Company);
    lines = new WashLinesService(
      ds.getRepository(Service),
      new TenantService(),
      { record: () => Promise.resolve() } as never,
    );
    query = new OrderQueryService(
      ds.getRepository(Order),
      ds.getRepository(OrderItem),
      ds.getRepository(OrderItemWasher),
      ds.getRepository(OrderItemPackager),
      ds.getRepository(OrderItemWorkLog),
      ds.getRepository(Customer),
      ds.getRepository(Service),
      ds.getRepository(User),
      new TenantService(),
      new CompanyPermissionsService(companyRepo),
      new CompanyTimingsService(companyRepo),
      new OrderPromiseService(companyRepo),
      activityLog,
      ds,
      support,
      {} as never,
      new CompanyFieldRulesService(companyRepo),
      {} as never,
      {} as never,
    );
  });

  beforeEach(async () => {
    const id = await newOrder([
      { area: 2 },
      { serviceId: PIECE_SERVICE, quantity: 1 },
    ]);
    await ds
      .getRepository(OrderItem)
      .update({ orderId: id }, { itemStatus: S.QUEUED });
    const items = await itemsOf(id);
    carpet = items.find((i) => i.serviceId === SQM_SERVICE)!;
    chair = items.find((i) => i.serviceId === PIECE_SERVICE)!;
  });

  it('bo‘lim yo‘q: hamma hammasini ko‘radi, yuvuvchi qadoqlay olmaydi', async () => {
    const seen = await queue(nodira, 'wash', 'queued');
    expect(seen).toEqual(expect.arrayContaining([carpet.id, chair.id]));
    // Qo'shimcha ishi yo'q — «qadoqlash» so'ralsa ham o'z navbati.
    await wash(nodira, chair);
    await asUser(nodira, () =>
      workshop.completeWash(chair.id, { dryingLocation: 'A' }, nodira),
    );
    await expect(
      asUser(nodira, () => workshop.startPackaging(chair.id, {}, nodira)),
    ).rejects.toThrow('Qadoqlash sizga biriktirilmagan');
    await expect(moveItem(chair.id, S.PACKAGING, nodira)).rejects.toThrow(
      'Qadoqlash sizga biriktirilmagan',
    );
    await expect(wash(vali, carpet)).rejects.toThrow(
      'Yuvish sizga biriktirilmagan',
    );
  });

  it('bo‘limlar: kategoriya bitta bo‘limda, navbat va xabar o‘z xodimiga', async () => {
    const all = await asUser(admin, () => lines.overview());
    const key = (id: string) =>
      all.categories.find((c) =>
        id === SQM_SERVICE ? /gilam/i.test(c.name) : /kursi/i.test(c.name),
      )!.key;
    const first = await asUser(admin, () =>
      lines.save(null, {
        name: 'Rotor',
        categoryKeys: [key(SQM_SERVICE), key(PIECE_SERVICE)],
      }),
    );
    rotor = first.lines[0].id;
    await expect(
      asUser(admin, () =>
        lines.save(null, { name: ' rotor ', categoryKeys: [] }),
      ),
    ).rejects.toThrow('Bunday bo‘lim bor');
    const second = await asUser(admin, () =>
      lines.save(null, { name: 'Nozik', categoryKeys: [key(PIECE_SERVICE)] }),
    );
    soft = second.lines[1].id;
    expect(
      second.categories.find((c) => c.key === key(PIECE_SERVICE))?.lineId,
    ).toBe(soft);
    expect(
      second.categories.find((c) => c.key === key(SQM_SERVICE))?.lineId,
    ).toBe(rotor);

    // Biriktirilmagan xodim (WASHER) hammasini ko'radi, Nodira — o'zinikini.
    await setWorker(NODIRA, [soft], true);
    const mine = await queue(nodira, 'wash', 'queued');
    expect(mine).toContain(chair.id);
    expect(mine).not.toContain(carpet.id);
    expect(await queue(washer, 'wash', 'queued')).toContain(carpet.id);

    // Menyu bo'lim bo'yicha: xodim faqat o'z bo'limini va o'z ishini ko'radi.
    const ok = () => Promise.resolve(undefined);
    const floor = new WorkshopLinesService(
      ds,
      new TenantService(),
      query,
      new ItemWorksService(
        ds,
        new TenantService(),
        activityLog,
        { assertCanStartWork: ok } as never,
        { assertCanWork: ok } as never,
      ),
    );
    const menu = (user: AuthUser) => asUser(user, () => floor.mine(user));
    const only = await menu(nodira);
    expect(only.map((l) => l.id)).toEqual([soft]);
    expect(only[0].steps.map((x) => x.key)).toEqual(['wash', 'pack']);
    await setWorker(NODIRA, [rotor, soft], true);
    const both = await menu(nodira);
    expect(both.map((l) => l.id)).toEqual([rotor, soft]);
    // Bosqichdagi son shu bo'lim ro'yxati bilan bir xil.
    for (const line of both) {
      for (const [step, stages] of [
        ['wash', ['queued', 'washing']],
        ['pack', ['drying', 'queue', 'packaging']],
      ] as const) {
        const shown = line.steps.find((x) => x.key === step)!;
        const lists = await Promise.all(
          stages.map((stage) =>
            asUser(nodira, () =>
              query.findWorkQueue(nodira, {
                department: step,
                stage,
                limit: 100,
                washLine: line.id,
              } as never),
            ),
          ),
        );
        const waiting =
          step === 'pack' ? lists[1].data.length : lists[0].data.length;
        const active =
          step === 'pack' ? lists[2].data.length : lists[1].data.length;
        // Quriyotgan — alohida son: navbatga qo'shilsa ro'yxatdan ko'p chiqardi.
        const drying = step === 'pack' ? lists[0].data.length : 0;
        expect([waiting, active, drying]).toEqual([
          shown.waiting,
          shown.active,
          shown.drying,
        ]);
        if (step === 'wash') {
          const ids = (lists[0].data as { id: string }[]).map((i) => i.id);
          expect(ids.includes(carpet.id)).toBe(line.id === rotor);
          expect(ids.includes(chair.id)).toBe(line.id === soft);
        }
      }
    }
    // Ofis: hamma bo'lim, hamma bosqich; ro'yxat va son bir xil.
    const office = await menu(admin);
    expect(office.map((l) => l.id)).toEqual([rotor, soft]);
    for (const line of office) {
      expect(line.steps.map((x) => x.key)).toEqual(['wash', 'pack']);
      for (const viewer of [
        admin,
        { ...admin, role: UserRole.OPERATOR } as AuthUser,
      ]) {
        const list = await asUser(viewer, () =>
          query.findWorkQueue(viewer, {
            department: 'wash',
            stage: 'queued',
            limit: 100,
            washLine: line.id,
          } as never),
        );
        expect(list.data).toHaveLength(line.steps[0].waiting);
      }
    }
    await setWorker(NODIRA, [soft], true);

    const to = (id: string) =>
      workshopRecipients(ds.manager, COMPANY, 'wash', [id]);
    expect(await to(SQM_SERVICE)).not.toContain(NODIRA);
    expect(await to(PIECE_SERVICE)).toEqual(
      expect.arrayContaining([NODIRA, WASHER_ID]),
    );

    await expect(wash(nodira, carpet)).rejects.toThrow('«Rotor» bo‘limida');
    await expect(moveItem(carpet.id, S.WASHING, nodira)).rejects.toThrow(
      '«Rotor» bo‘limida',
    );
  });

  it('rahbar doskasi va qabul kartasi bo‘limni ko‘rsatadi, filtr serverda', async () => {
    const ops = new OperationsService(
      ds.getRepository(Order),
      ds.getRepository(OrderItem),
      ds.getRepository(User),
      new TenantService(),
    );
    const card = (
      board: Awaited<ReturnType<OperationsService['getWorkshop']>>,
      id: string,
    ) => board.queues.wash.find((c) => c.itemId === id);
    const washerIds = (
      board: Awaited<ReturnType<OperationsService['getWorkshop']>>,
    ) => board.washers.map((w) => w.workerId);

    const all = await asUser(admin, () => ops.getWorkshop());
    expect(card(all, carpet.id)?.washLineName).toBe('Rotor');
    expect(card(all, chair.id)?.washLineName).toBe('Nozik');
    expect(all.washLines.map((l) => l.id)).toEqual([rotor, soft]);

    // Nozik: faqat kursi; Nodira (Nozik) ham, bo'limsiz yuvuvchi ham bor.
    const softBoard = await asUser(admin, () => ops.getWorkshop(soft));
    expect(card(softBoard, chair.id)).toBeDefined();
    expect(card(softBoard, carpet.id)).toBeUndefined();
    expect(washerIds(softBoard)).toEqual(
      expect.arrayContaining([NODIRA, WASHER_ID]),
    );
    // Rotor: gilam; Nodira Rotorni ko'rmaydi — ro'yxatda yo'q.
    const rotorBoard = await asUser(admin, () => ops.getWorkshop(rotor));
    expect(card(rotorBoard, carpet.id)).toBeDefined();
    expect(card(rotorBoard, chair.id)).toBeUndefined();
    expect(washerIds(rotorBoard)).not.toContain(NODIRA);
    expect(rotorBoard.summary.washersTotal).toBe(rotorBoard.washers.length);
    // Noma'lum filtr — hammasi.
    const unknown = await asUser(admin, () => ops.getWorkshop('nope'));
    expect(unknown.washLine).toBeNull();
    expect(card(unknown, chair.id)).toBeDefined();

    const order = await ds.getRepository(Order).findOneOrFail({
      where: { id: carpet.orderId },
      relations: { items: { service: true } },
    });
    const company = await ds.getRepository(Company).findOneByOrFail({
      id: COMPANY,
    });
    const intake = query.mapIntakeOrder(
      order,
      undefined,
      undefined,
      company.washLines,
    );
    const name = (id: string) =>
      intake.items.find((i) => i.id === id)?.washLineName;
    expect(name(carpet.id)).toBe('Rotor');
    expect(name(chair.id)).toBe('Nozik');
  });

  it('xodim bosh sahifasi: faqat o‘z bo‘limi, sonlar rahbar doskasidagi bilan bir xil, narx va telefon yo‘q', async () => {
    const ops = new OperationsService(
      ds.getRepository(Order),
      ds.getRepository(OrderItem),
      ds.getRepository(User),
      new TenantService(),
    );
    const items = ds.getRepository(OrderItem);
    const mine = () => asUser(nodira, () => ops.getMyWorkshop(nodira));
    const board = await asUser(admin, () => ops.getWorkshop(soft));
    const home = await mine();

    // Nodira Rotorda ishlamaydi — uning ko'rsatkichlari ham kelmaydi.
    expect(home.lines.map((l) => l.id)).not.toContain(rotor);
    const line = home.lines.find((l) => l.id === soft)!;
    expect(line.steps).toEqual(board.steps);
    expect(line.doneToday).toEqual(board.doneToday);
    expect(line.oldest.wash_queue).toBe(board.oldest.wash_queue);
    expect(line.mine).toEqual(['wash_queue', 'pack_queue']);
    // Bosh sahifadagi «sizni N ta … kutyapti» navbat sahifasidagi sondan.
    expect(line.todo.find((x) => x.job === 'wash')?.count).toBe(
      board.steps.wash_queue,
    );

    // Buyurtma butun ko'rinadi, lekin faqat o'z buyumi uni kutyapti.
    const order = home.orders.find((o) => o.orderId === chair.orderId)!;
    const part = (id: string) => order.items.find((i) => i.itemId === id);
    expect(order.items).toHaveLength(2);
    expect(part(chair.id)).toMatchObject({ mine: 'todo', ready: false });
    expect(part(carpet.id)).toMatchObject({
      mine: null,
      step: 'wash_queue',
      lineId: rotor,
    });

    expect(home.team.map((m) => m.id)).not.toContain(NODIRA);
    const mate = home.team.find((m) => m.id === WASHER_ID);
    expect(mate?.jobs).toEqual([]);
    expect(mate?.lineIds).toContain(soft);

    await items.update(chair.id, {
      itemStatus: S.WASHING,
      washingStartedAt: new Date(),
      workerId: WASHER_ID,
    });
    await items.update(carpet.id, { itemStatus: S.IN_STORAGE });
    const later = await mine();
    expect(later.team.find((m) => m.id === WASHER_ID)?.jobs).toEqual([
      {
        lineId: soft,
        job: 'wash',
        workName: null,
        kindName: expect.any(String) as string,
        shortId: chair.shortId,
        lineName: 'Nozik',
        count: 1,
      },
    ]);
    const moved = later.orders.find((o) => o.orderId === chair.orderId)!;
    expect(moved.ready).toBe(1);
    expect(moved.items.map((i) => i.mine)).toEqual([null, null]);

    // Serverdan yuborilmaydi — ekranda yashirish himoya emas.
    const raw = JSON.stringify(later);
    expect(raw).not.toMatch(/phone|price|amount|total|usual/i);
    expect(raw).not.toContain('+998');
    expect(later.lines.map((l) => l.oldest.washing)).not.toContain(
      expect.any(Number),
    );

    await items.update(chair.id, {
      itemStatus: S.QUEUED,
      washingStartedAt: null,
      workerId: null,
    });
    await items.update(carpet.id, { itemStatus: S.QUEUED });
  });

  it('«Umumiy» va signallar: tayyor gilamni kursi ushlab turibdi, yuvish odatdagidan uzoq', async () => {
    const ops = new OperationsService(
      ds.getRepository(Order),
      ds.getRepository(OrderItem),
      ds.getRepository(User),
      new TenantService(),
    );
    const items = ds.getRepository(OrderItem);
    const logs = ds.getRepository(OrderItemWorkLog);
    const hour = 3_600_000;
    const ago = (h: number) => new Date(Date.now() - h * hour);
    const before = await items.findBy({ id: In([carpet.id, chair.id]) });

    await items.update(carpet.id, {
      itemStatus: S.IN_STORAGE,
      packagedAt: ago(30),
      rackNumber: 'A2',
    });
    await items.update(chair.id, {
      itemStatus: S.WASHING,
      washingStartedAt: ago(1.2),
      workerId: WASHER_ID,
    });
    const history = await logs.save(
      [2, 3, 4, 5, 6].map((day) =>
        logs.create({
          companyId: COMPANY,
          orderId: chair.orderId,
          orderItemId: chair.id,
          workerId: WASHER_ID,
          role: 'washer' as never,
          status: 'counted' as never,
          share: '1',
          startedAt: ago(day * 24),
          completedAt: new Date(ago(day * 24).getTime() + 25 * 60_000),
        }),
      ),
    );
    // Tarix yo'q paytda 72 daqiqa — hali «uzoq» emas (1,5 soat); odatda 25 daqiqa
    // bo'lsa — uzoq.
    forgetWorkshopPace();
    const late = await asUser(admin, () => ops.getWorkshop(soft));
    expect(late.signals).toContainEqual(
      expect.objectContaining({
        type: 'active',
        job: 'wash',
        shortId: chair.shortId,
        usualMinutes: 25,
      }),
    );
    expect(late.late.washing).toBe(1);

    const view = await asUser(admin, () => ops.getWorkshopOverview());
    expect(view.lines.map((l) => l.id).slice(0, 2)).toEqual([rotor, soft]);
    const softRow = view.lines.find((l) => l.id === soft)!;
    expect(softRow.signals).toBe(late.signals.length);
    expect(softRow.steps).toEqual(late.steps);
    const order = view.orders.find((o) => o.orderId === carpet.orderId)!;
    expect([order.partial, order.lineCount]).toEqual([true, 2]);
    const part = (line: string) =>
      order.parts.find((c) => c.lineId === line);
    expect(part(rotor)).toMatchObject({
      count: 1,
      state: { type: 'ready', place: 'A2' },
    });
    expect(part(soft)).toMatchObject({
      count: 1,
      state: { type: 'step', step: 'washing', late: true },
    });
    expect(order.signal).toMatchObject({
      type: 'partial',
      waiting: [{ count: 1, step: 'washing' }],
    });
    // Kursi yuvilyapti: bo'lib yetkazsa bo'ladi, tayinlaydigan ish yo'q.
    expect(order.solve).toMatchObject({ canSplit: true, toStart: [] });

    // Muddat: kun, holat va signal bir-biriga zid bo'lmasin.
    const orders = ds.getRepository(Order);
    const { promisedAt } = await orders.findOneByOrFail({ id: order.orderId });
    const seen = async (at: Date | null) => {
      await orders.update(order.orderId, { promisedAt: at });
      const { orders: rows } = await asUser(admin, () =>
        ops.getWorkshopOverview(),
      );
      for (const o of rows) {
        const late = o.state.type === 'overdue' || o.state.type === 'risk';
        if (late) expect(o.signal).not.toBeNull();
        expect(o.due === 'overdue').toBe(o.state.type === 'overdue');
        expect(Boolean(o.solve)).toBe(Boolean(o.signal));
      }
      return rows.find((o) => o.orderId === order.orderId)!;
    };
    expect(await seen(ago(1))).toMatchObject({
      due: 'overdue',
      state: { type: 'overdue' },
      signal: { type: 'partial', overdue: true },
    });
    expect(await seen(null)).toMatchObject({
      due: null,
      state: { type: 'no_deadline' },
    });
    expect((await seen(ago(-24 * 5))).due).toBe('later');
    await items.update(chair.id, {
      itemStatus: S.QUEUED,
      washingStartedAt: null,
      workerId: null,
    });
    const queued = await seen(ago(1));
    expect(queued.solve!.toStart).toEqual([
      expect.objectContaining({
        itemId: chair.id,
        job: 'wash',
        workId: null,
        lineId: soft,
      }),
    ]);
    await orders.update(order.orderId, { promisedAt });

    await logs.remove(history);
    for (const old of before) {
      await items.update(old.id, {
        itemStatus: old.itemStatus,
        packagedAt: old.packagedAt,
        rackNumber: old.rackNumber,
        washingStartedAt: old.washingStartedAt,
        workerId: old.workerId,
      });
    }
    forgetWorkshopPace();
  });

  it('«Buyumlar» va «Joyini yozish»: xodimga narx va telefon yo‘q, joy bosqichiga yoziladi', async () => {
    const ops = new OperationsService(
      ds.getRepository(Order),
      ds.getRepository(OrderItem),
      ds.getRepository(User),
      new TenantService(),
    );
    const items = ds.getRepository(OrderItem);
    const orders = ds.getRepository(Order);
    const before = await items.findBy({ id: In([carpet.id, chair.id]) });
    const { storedAt, warehouseLocation, workshopReleasedAt } =
      await orders.findOneByOrFail({ id: carpet.orderId });
    const listFor = async (user: AuthUser) =>
      (await asUser(user, () => ops.getWorkshopItems(user))).items;
    const rowOf = async (id: string, user = washer) =>
      (await listFor(user)).find((i) => i.itemId === id)!;

    await orders.update(carpet.orderId, {
      storedAt: null,
      warehouseLocation: null,
      workshopReleasedAt: null,
    });
    await items.update(carpet.id, {
      itemStatus: S.WASHED,
      washedAt: new Date(),
      dryReadyAt: new Date(Date.now() + 3_600_000),
      dryingLocation: null,
      dryingAreaId: null,
      workerId: WASHER_ID,
    });
    await items.update(chair.id, {
      itemStatus: S.WASHING,
      washingStartedAt: new Date(Date.now() - 600_000),
      workerId: nodira.userId,
    });

    const wet = await rowOf(carpet.id);
    expect(wet).toMatchObject({
      group: 'drying',
      placeStage: 'drying',
      place: null,
      who: { kind: 'washed' },
    });
    expect(wet.askPlace?.length).toBeGreaterThan(0);

    // Hamkasb bitta buyumni qancha ushlab turgani xodimga aytilmaydi.
    expect((await rowOf(chair.id)).who?.since).toBeNull();
    expect((await rowOf(chair.id, admin)).who?.since).not.toBeNull();

    const card = await asUser(washer, () =>
      ops.getWorkshopItem(carpet.id, washer),
    );
    const phones = (
      (await ds.query('select phone_number from customers')) as {
        phone_number: string;
      }[]
    ).map((c) => c.phone_number.replace(/\D/g, '').slice(-9));
    expect(phones.length).toBeGreaterThan(0);
    for (const body of [await listFor(washer), card]) {
      const text = JSON.stringify(body);
      expect(text).not.toMatch(/price|total|phone|debt/i);
      // «+» siz yozilgani ham: raqamning o'zi izlanadi.
      for (const phone of phones) expect(text).not.toContain(phone);
    }
    // Boshqa korxona xodimi id ni bilsa ham buyumni ko'rmaydi va yozolmaydi.
    // `asUser` har doim shu korxonani qo'yadi, shuning uchun kontekst alohida.
    const asStranger = <T>(fn: () => Promise<T>) =>
      TenantContext.run(
        {
          companyId: '00000000-0000-4000-8000-0000000000ff',
          userId: washer.userId,
          role: washer.role,
          ipAddress: '127.0.0.1',
          userAgent: 'jest',
        },
        fn,
      );
    await expect(
      asStranger(() => ops.getWorkshopItem(carpet.id, washer)),
    ).rejects.toThrow('tsexda emas');
    await expect(
      asStranger(() =>
        workshop.setItemPlace(
          carpet.id,
          { stage: 'drying', location: 'B' } as never,
          washer,
        ),
      ),
    ).rejects.toThrow('topilmadi');
    expect(card.path.find((s) => s.state === 'now')?.kind).toBe('dry');

    const put = (stage: string, location: string, areaId?: string) =>
      asUser(washer, () =>
        workshop.setItemPlace(
          carpet.id,
          { stage, location, areaId } as never,
          washer,
        ),
      );
    // Sahifa eskirgan: odam javonni yozmoqchi, gilam esa hali quriyapti.
    await expect(put('rack', 'A1')).rejects.toThrow('qadoqlangan');
    await put('drying', 'B', wet.askPlace![0].id);
    expect(await rowOf(carpet.id)).toMatchObject({
      askPlace: null,
      place: { stage: 'drying', areaId: wet.askPlace![0].id },
    });

    // Omborga qo'yilgach javon joyi hozirgi joy emas va yozilmaydi.
    await items.update(carpet.id, {
      itemStatus: S.PACKAGED,
      packagedAt: new Date(),
      rackNumber: null,
    });
    expect(await rowOf(carpet.id)).toMatchObject({
      group: 'ready',
      placeStage: 'rack',
    });
    await orders.update(carpet.orderId, { storedAt: new Date() });
    expect(await rowOf(carpet.id)).toMatchObject({
      placeStage: 'warehouse',
      askPlace: null,
    });
    await expect(put('rack', 'A1')).rejects.toThrow('olib ketilmagan');
    await orders.update(carpet.orderId, { workshopReleasedAt: new Date() });
    expect(await rowOf(carpet.id)).toBeUndefined();
    await expect(
      asUser(washer, () => ops.getWorkshopItem(carpet.id, washer)),
    ).rejects.toThrow('tsexda emas');

    const map = await asUser(washer, () => ops.getWorkshopPlaces());
    expect(map.stages.map((s) => s.stage)).toEqual([
      'intake',
      'drying',
      'rack',
      'warehouse',
    ]);

    await orders.update(carpet.orderId, {
      storedAt,
      warehouseLocation,
      workshopReleasedAt,
    });
    for (const old of before) {
      await items.update(old.id, {
        itemStatus: old.itemStatus,
        washedAt: old.washedAt,
        dryReadyAt: old.dryReadyAt,
        dryingLocation: old.dryingLocation,
        dryingAreaId: old.dryingAreaId,
        packagedAt: old.packagedAt,
        rackNumber: old.rackNumber,
        washingStartedAt: old.washingStartedAt,
        workerId: old.workerId,
      });
    }
  });

  it('bo‘lim tahlili: navbat, odam ishda bo‘lmagan kunlar, bugun va boshqa bo‘lim kirmaydi', async () => {
    const ops = new OperationsService(
      ds.getRepository(Order),
      ds.getRepository(OrderItem),
      ds.getRepository(User),
      new TenantService(),
    );
    const items = ds.getRepository(OrderItem);
    const logs = ds.getRepository(OrderItemWorkLog);
    const companies = ds.getRepository(Company);
    const users = ds.getRepository(User);
    const company = await companies.findOneByOrFail({ id: COMPANY });
    const washer = await users.findOneByOrFail({ id: WASHER_ID });
    const source = await items.findOneByOrFail({ id: chair.id });

    // 10 kun, kuniga bitta kursi: oxirgi 5 kunda yuvuvchi ishda yo'q.
    const made = await items.save(
      Array.from({ length: 11 }, (_, i) =>
        items.create({ ...source, id: undefined, shortId: `T-${i}` }),
      ),
    );
    const dayStart = (daysAgo: number) =>
      new Date(
        Date.parse(
          `${new Date(Date.now() + 5 * 3_600_000).toISOString().slice(0, 10)}T08:00:00+05:00`,
        ) -
          daysAgo * 86_400_000,
      );
    const row = (
      itemId: string,
      role: string,
      workerId: string,
      from: Date,
      [ready, start, end]: number[],
    ) => {
      const at = (m: number) => new Date(from.getTime() + m * 60_000);
      return logs.create({
        companyId: COMPANY,
        orderId: chair.orderId,
        orderItemId: itemId,
        workerId,
        role: role as never,
        status: 'counted' as never,
        share: '1',
        readyAt: at(ready),
        startedAt: at(start),
        completedAt: at(end),
      });
    };
    const history = await logs.save(
      made.flatMap((item, daysAgo) => {
        // Yo'q kunlarda ertasiga yuvadi.
        const wait = daysAgo >= 1 && daysAgo <= 5 ? 20 * 60 : 120;
        const from = dayStart(daysAgo === 0 ? 0 : daysAgo * 2);
        return [
          row(item.id, 'washer', WASHER_ID, from, [0, wait, wait + 30]),
          row(item.id, 'packager', NODIRA, from, [
            wait + 30,
            wait + 40,
            wait + 50,
          ]),
        ];
      }),
    );
    await companies.update(COMPANY, {
      attendanceEnabled: true,
      attendanceEnabledAt: dayStart(40),
    });
    await ds.query(`UPDATE users SET created_at = $2 WHERE id = $1`, [
      WASHER_ID,
      dayStart(40),
    ]);

    const result = await asUser(admin, () => ops.getWorkshopAnalysis());
    const of = (id: string) => result.find((l) => l.id === id)!.analysis;
    expect(of(rotor)).toEqual({ status: 'thin' });
    const line = of(soft);
    if (line.status === 'thin') throw new Error('thin');
    // Bugungi buyum sanalmaydi: 11 tadan 10 tasi.
    expect(line.main.count).toBe(10);
    expect(line.queue).toEqual({
      job: { type: 'wash', workName: null },
      waitMinutes: 660,
      few: null,
    });
    expect(line.absence).toEqual({
      worker: washer.fullName,
      awayMinutes: 1200,
      otherMinutes: 120,
    });

    await logs.remove(history);
    await items.remove(made);
    await companies.update(COMPANY, {
      attendanceEnabled: company.attendanceEnabled,
      attendanceEnabledAt: company.attendanceEnabledAt,
    });
    await users.query(`UPDATE users SET created_at = $2 WHERE id = $1`, [
      WASHER_ID,
      washer.createdAt,
    ]);
    forgetWorkshopPace();
  });

  it('qabul: joy hudud bo‘yicha — umumiy hududda bitta joy, alohidasida o‘ziniki', async () => {
    const id = carpet.orderId;
    const toIntake = async () => {
      await ds
        .getRepository(OrderItem)
        .update({ orderId: id }, { itemStatus: S.PENDING_INTAKE });
      await ds.getRepository(Order).update(id, {
        status: S.PENDING_INTAKE,
        intakeReason: OrderIntakeReason.PICKUP,
      });
    };
    const confirm = (dto: Record<string, unknown>) =>
      asUser(admin, () => intake.confirmIntake(id, dto as never, admin));
    const places = new PlaceAreasService(
      ds.getRepository(Company),
      new TenantService(),
      { record: () => Promise.resolve() } as never,
    );

    // Ikkala bo'lim «Umumiy» qabulda — bitta joy buyurtmaga (bo'lim emas, hudud).
    await toIntake();
    await confirm({ intakeLocation: 'U1' });
    expect(
      (await ds.getRepository(Order).findOneByOrFail({ id })).intakeLocation,
    ).toBe('U1');
    expect((await itemsOf(id)).every((i) => i.intakeLocation === null)).toBe(
      true,
    );

    // Bitta «Umumiy» hududda har buyum o'z joyida — buyurtma joyi bo'shaydi.
    await toIntake();
    await confirm({ itemLocations: { [carpet.id]: 'U1', [chair.id]: 'U2' } });
    expect(
      (await ds.getRepository(Order).findOneByOrFail({ id })).intakeLocation,
    ).toBeNull();
    expect(
      (await itemsOf(id)).map((i) => [i.id === carpet.id, i.intakeLocation]),
    ).toEqual(expect.arrayContaining([[true, 'U1'], [false, 'U2']]));
    // Hammasi bir joyda — yana buyurtma joyi, buyum joylari tozalanadi.
    await toIntake();
    await confirm({ itemLocations: { [carpet.id]: 'U1', [chair.id]: 'U1' } });
    expect(
      (await ds.getRepository(Order).findOneByOrFail({ id })).intakeLocation,
    ).toBe('U1');
    expect((await itemsOf(id)).every((i) => i.intakeLocation === null)).toBe(
      true,
    );

    // «Nozik» o'z qabul hududida — har hududga o'z joyi.
    const made = await asUser(admin, () =>
      places.saveArea('intake', null, {
        name: 'Nozik qabuli',
        mode: 'required',
        layout: { rows: 3 },
      }),
    );
    const softIntake = made.stages.intake[1].id;
    await asUser(admin, () =>
      places.setLinePlaces(soft, { places: { intake: softIntake } }),
    );
    await ds.getRepository(Order).update(id, { intakeLocation: null });
    await toIntake();
    await expect(confirm({ areaLocations: { default: 'R1' } })).rejects.toThrow(
      '«Nozik qabuli» joyini tanlang',
    );
    await expect(
      confirm({ areaLocations: { default: 'R1', [softIntake]: 'Z' } }),
    ).rejects.toThrow('Qabul joyi');
    await confirm({ areaLocations: { default: 'R1', [softIntake]: 'b' } });

    const after = await itemsOf(id);
    const of = (itemId: string) => after.find((i) => i.id === itemId)!;
    expect(of(carpet.id)).toMatchObject({
      intakeLocation: 'R1',
      intakeAreaId: null,
    });
    expect(of(chair.id)).toMatchObject({
      intakeLocation: 'B',
      intakeAreaId: softIntake,
      itemStatus: S.QUEUED,
    });

    // Buyum bo'yicha joy (2026-12-12): bir hududda ham har buyum o'z o'rnida;
    // «Umumiy»da hammasi bir joyda bo'lsa — buyurtma joyi.
    await toIntake();
    await confirm({
      areaLocations: { default: 'R1' },
      itemLocations: { [chair.id]: 'c' },
    });
    expect((await itemsOf(id)).find((i) => i.id === chair.id)).toMatchObject({
      intakeLocation: 'C',
      intakeAreaId: softIntake,
    });
    await toIntake();
    await expect(
      confirm({ areaLocations: { default: 'R1' }, itemLocations: { [chair.id]: 'Z' } }),
    ).rejects.toThrow('Qabul joyi');
    await confirm({ areaLocations: { default: 'R1', [softIntake]: 'b' } });

    // Ekranlar kod yonida joy nomini oladi: «Nozik qabuli · B», umumiyda — faqat kod.
    // Click sozlamasi bu testning mavzusi emas — havola quruvchi bo'sh.
    jest
      .spyOn(query as never, 'clickPaymentUrlBuilder' as never)
      .mockResolvedValue((() => null) as never);
    const shown = (await asUser(admin, () => query.findOne(id))).items as (
      OrderItem & { intakeAreaName: string | null }
    )[];
    expect(shown.find((i) => i.id === chair.id)?.intakeAreaName).toBe(
      'Nozik qabuli',
    );
    expect(shown.find((i) => i.id === carpet.id)?.intakeAreaName).toBeNull();
    expect(
      (await asUser(admin, () => query.getItemDetail(chair.id, admin)))
        .intakeAreaName,
    ).toBe('Nozik qabuli');

    // Band joylar hudud bo'yicha.
    const count = (
      map: Awaited<ReturnType<OrderQueryService['getIntakeLocations']>>,
      code: string,
    ) =>
      [...map.slots, ...map.outside].find((slot) => slot.code === code)
        ?.itemCount ?? 0;
    const common = await asUser(admin, () => query.getIntakeLocations());
    const nozik = await asUser(admin, () =>
      query.getIntakeLocations(softIntake),
    );
    expect(count(common, 'R1')).toBe(1);
    expect(count(common, 'B')).toBe(0);
    expect(nozik.areaName).toBe('Nozik qabuli');
    expect(count(nozik, 'B')).toBe(1);

    // Buyurtma kartasida bitta joy — hammasi shu yerda, buyum joylari tozalanadi.
    await asUser(admin, () =>
      intake.updateIntakeLocation(id, { intakeLocation: 'Z9' }, admin),
    );
    const moved = await itemsOf(id);
    expect(
      moved.every((i) => i.intakeLocation === null && i.intakeAreaId === null),
    ).toBe(true);

    await asUser(admin, () => places.removeArea('intake', softIntake));
  });

  it('qabul: bo‘limlar yuborilmasa (mobil) — bitta joy buyurtmaga', async () => {
    const id = carpet.orderId;
    await ds
      .getRepository(OrderItem)
      .update({ orderId: id }, { itemStatus: S.PENDING_INTAKE });
    await ds.getRepository(Order).update(id, {
      status: S.PENDING_INTAKE,
      intakeReason: OrderIntakeReason.PICKUP,
    });
    await asUser(admin, () =>
      intake.confirmIntake(id, { intakeLocation: 'A5' } as never, admin),
    );
    const after = await itemsOf(id);
    expect(after.every((i) => i.intakeLocation === null)).toBe(true);
    expect(
      (await ds.getRepository(Order).findOneByOrFail({ id })).intakeLocation,
    ).toBe('A5');
  });

  it('quritish joyi bo‘lim hududida: Rotor o‘z joylari, Nozikda so‘ralmaydi', async () => {
    const places = new PlaceAreasService(
      ds.getRepository(Company),
      new TenantService(),
      { record: () => Promise.resolve() } as never,
    );
    const made = await asUser(admin, () =>
      places.saveArea('drying', null, {
        name: 'Rotor quritish',
        mode: 'required',
        layout: { rows: 2 },
      }),
    );
    const rotorDry = made.stages.drying[1].id;
    await asUser(admin, () =>
      places.setLinePlaces(rotor, { places: { drying: rotorDry } }),
    );
    await asUser(admin, () =>
      places.setLinePlaces(soft, { places: { drying: 'none' } }),
    );

    // Gilam (Rotor): joy Rotor hududidan, boshqasi rad etiladi.
    await wash(washer, carpet);
    await expect(
      asUser(washer, () =>
        workshop.completeWash(carpet.id, { dryingLocation: 'Z' }, washer),
      ),
    ).rejects.toThrow('Quritish joyi');
    await asUser(washer, () =>
      workshop.completeWash(carpet.id, { dryingLocation: 'b' }, washer),
    );
    const dried = await ds
      .getRepository(OrderItem)
      .findOneByOrFail({ id: carpet.id });
    expect(dried).toMatchObject({
      dryingLocation: 'B',
      dryingAreaId: rotorDry,
    });

    // Kursi (Nozik): korxonada majburiy bo'lsa ham bu bo'limda so'ralmaydi.
    await wash(nodira, chair);
    // Turi quriydi — «Umumiy» joyi taklif qilinadi, lekin majburiy emas.
    const nozikCard = async (stage: string) =>
      (
        await asUser(nodira, () =>
          query.findWorkQueue(nodira, {
            department: 'wash',
            stage,
            limit: 100,
          } as never),
        )
      ).data.find((i) => i.id === chair.id);
    await ds
      .getRepository(Service)
      .update({ id: chair.serviceId }, { dryingMinutes: 180 });
    expect((await nozikCard('washing'))?.dryingAreas).toEqual([
      expect.objectContaining({ id: 'default', mode: 'optional' }),
    ]);
    await asUser(nodira, () => workshop.completeWash(chair.id, {}, nodira));
    expect(
      (await ds.getRepository(OrderItem).findOneByOrFail({ id: chair.id }))
        .dryingLocation,
    ).toBeNull();

    // Quriyotgan buyum «qadoqlashga tayyor» emas.
    const progress = (
      await asUser(nodira, () =>
        query.findWorkQueue(nodira, {
          department: 'pack',
          stage: 'drying',
          limit: 100,
        } as never),
      )
    ).data.find((i) => i.id === chair.id)?.orderItemProgress;
    expect(progress?.drying).toBeGreaterThan(0);

    // Yuvuvchi shu buyumga boshqa vaqt aytdi: tur sozlamasi o'zgarmaydi.
    const dryLeft = async () => {
      const i = await ds
        .getRepository(OrderItem)
        .findOneByOrFail({ id: chair.id });
      return Math.round((i.dryReadyAt!.getTime() - Date.now()) / 60_000);
    };
    expect(await dryLeft()).toBe(180);
    await ds
      .getRepository(OrderItem)
      .update({ id: chair.id }, { itemStatus: S.WASHING });
    await asUser(nodira, () =>
      workshop.completeWash(chair.id, { dryingMinutes: 300 }, nodira),
    );
    expect(await dryLeft()).toBe(300);
    expect(
      (await ds.getRepository(Service).findOneByOrFail({ id: chair.serviceId }))
        .dryingMinutes,
    ).toBe(180);

    // Vaqti to'ldi, navbatga o'tdi, lekin hali ho'l — «+1 soat» qaytaradi.
    const stageHas = async (stage: string) =>
      (
        await asUser(nodira, () =>
          query.findWorkQueue(nodira, {
            department: 'pack',
            stage,
            limit: 100,
          } as never),
        )
      ).data.some((i) => i.id === chair.id);
    await ds.getRepository(OrderItem).update(
      { id: chair.id },
      {
        washedAt: new Date(Date.now() - 7_200_000),
        dryReadyAt: new Date(Date.now() - 60_000),
      },
    );
    expect(await stageHas('queue')).toBe(true);
    await asUser(nodira, () =>
      workshop.setDryingTime(chair.id, { minutes: 60 }, nodira),
    );
    expect(await dryLeft()).toBe(60);
    expect([await stageHas('drying'), await stageHas('queue')]).toEqual([
      true,
      false,
    ]);

    // Joyni keyin ham yozsa bo'ladi; qadoqlashga olingach — yo'q.
    await asUser(nodira, () =>
      workshop.setDryingPlace(chair.id, { dryingLocation: 'c' }, nodira),
    );
    expect(
      (await ds.getRepository(OrderItem).findOneByOrFail({ id: chair.id }))
        .dryingLocation?.toLowerCase(),
    ).toBe('c');
    await ds
      .getRepository(OrderItem)
      .update({ id: chair.id }, { itemStatus: S.PACKAGING });
    await expect(
      asUser(nodira, () =>
        workshop.setDryingPlace(chair.id, { dryingLocation: 'B' }, nodira),
      ),
    ).rejects.toThrow('qadoqlashga olinmagan');
    await expect(
      asUser(nodira, () =>
        workshop.setDryingTime(chair.id, { minutes: 60 }, nodira),
      ),
    ).rejects.toThrow('keyingi ishga olinmagan');
    await ds
      .getRepository(OrderItem)
      .update(
        { id: chair.id },
        { itemStatus: S.WASHED, dryingLocation: null, dryingAreaId: null },
      );
    await ds
      .getRepository(Service)
      .update({ id: chair.serviceId }, { dryingMinutes: null });

    // Bandlik hudud bo'yicha: «B» faqat Rotor quritishda sanaladi.
    const rotorMap = await asUser(admin, () =>
      query.getDryingLocations(rotorDry),
    );
    expect(rotorMap).toMatchObject({ areaName: 'Rotor quritish' });
    expect(rotorMap.slots).toEqual([
      { code: 'A', itemCount: 0 },
      { code: 'B', itemCount: 1 },
    ]);
    const common = await asUser(admin, () => query.getDryingLocations());
    expect(
      [...common.slots, ...common.outside].find((x) => x.code === 'B'),
    ).toBeUndefined();

    // Joyga o'z nomi berildi: ichidagi gilam ham yangi nomga o'tadi, bandlik
    // va kiritish nom bo'yicha (registr farq qilmaydi).
    await asUser(admin, () =>
      places.saveArea('drying', rotorDry, {
        name: 'Rotor quritish',
        mode: 'required',
        layout: { rows: 2, names: ['', 'Hovli'] },
      }),
    );
    expect(
      (await ds.getRepository(OrderItem).findOneByOrFail({ id: carpet.id }))
        .dryingLocation,
    ).toBe('Hovli');
    const renamed = await asUser(admin, () =>
      query.getDryingLocations(rotorDry),
    );
    expect(renamed.slots).toEqual([
      { code: 'A', itemCount: 0 },
      { code: 'Hovli', itemCount: 1 },
    ]);
    expect(renamed.outside).toEqual([]);

    // Navbat kartasi hududni biladi (qadoqlovchi uchun gilam «Qurimoqda»).
    const res = await asUser(vali, () =>
      query.findWorkQueue(vali, {
        department: 'pack',
        stage: 'drying',
        limit: 100,
      } as never),
    );
    const card = (res.data as { id: string; dryingArea: unknown }[]).find(
      (i) => i.id === carpet.id,
    );
    expect(card?.dryingArea).toEqual({
      id: rotorDry,
      name: 'Rotor quritish',
      mode: 'required',
    });

    await asUser(admin, () => places.removeArea('drying', rotorDry));
    await asUser(admin, () => places.setLinePlaces(soft, { places: {} }));
  });

  it('bo‘lim ikki quritish joyini ishlatadi; o‘chirib qo‘yilgani taklif qilinmaydi', async () => {
    const places = new PlaceAreasService(
      ds.getRepository(Company),
      new TenantService(),
      { record: () => Promise.resolve() } as never,
    );
    const area = async (name: string, rows: number) =>
      (
        await asUser(admin, () =>
          places.saveArea('drying', null, {
            name,
            mode: 'required',
            layout: { rows },
          }),
        )
      ).stages.drying.find((a) => a.name === name)!.id;
    const rotorDry = await area('Rotor quritish', 3);
    const winter = await area('Qishki quritish', 2);
    try {
      await asUser(admin, () =>
        places.setLinePlaces(rotor, { places: { drying: [rotorDry, winter] } }),
      );
      const card = async (itemId: string) =>
        (
          (
            await asUser(admin, () =>
              query.findWorkQueue(admin, {
                department: 'wash',
                stage: 'washing',
                limit: 100,
              } as never),
            )
          ).data as { id: string; dryingAreas: { id: string }[] }[]
        ).find((i) => i.id === itemId);

      // Xodim qishki joyni tanlaydi — buyumda aynan o'sha joy.
      await wash(washer, carpet);
      expect((await card(carpet.id))?.dryingAreas.map((a) => a.id)).toEqual([
        rotorDry,
        winter,
      ]);
      await asUser(washer, () =>
        workshop.completeWash(
          carpet.id,
          { dryingLocation: 'b', dryingAreaId: winter },
          washer,
        ),
      );
      expect(
        await ds.getRepository(OrderItem).findOneByOrFail({ id: carpet.id }),
      ).toMatchObject({ dryingLocation: 'B', dryingAreaId: winter });

      // Qishki o'chirib qo'yildi: tanlovda yo'q, unga yozib bo'lmaydi;
      // ichidagi buyum joyida qoladi. Bo'lim belgisi saqlanadi.
      const off = await asUser(admin, () =>
        places.saveArea('drying', winter, {
          name: 'Qishki quritish',
          mode: 'required',
          layout: { rows: 2 },
          active: false,
        }),
      );
      const winterRow = off.stages.drying.find((a) => a.id === winter)!;
      expect(winterRow).toMatchObject({ active: false, lineIds: [rotor] });
      expect(
        (await ds.getRepository(OrderItem).findOneByOrFail({ id: carpet.id }))
          .dryingAreaId,
      ).toBe(winter);

      // Ikkinchi gilam (o'sha bo'lim) — endi faqat Rotor quritish.
      const second = await newOrder([{ area: 2 }]);
      await ds
        .getRepository(OrderItem)
        .update({ orderId: second }, { itemStatus: S.QUEUED });
      const carpet2 = (await itemsOf(second))[0];
      await wash(washer, carpet2);
      expect((await card(carpet2.id))?.dryingAreas.map((a) => a.id)).toEqual(
        [rotorDry],
      );
      await expect(
        asUser(washer, () =>
          workshop.completeWash(
            carpet2.id,
            { dryingLocation: 'A', dryingAreaId: winter },
            washer,
          ),
        ),
      ).rejects.toThrow('o‘chirib qo‘yilgan');
      // Joy yuborilmasa (eski mijoz) — bo'limning birinchi joyi.
      await asUser(washer, () =>
        workshop.completeWash(carpet2.id, { dryingLocation: 'c' }, washer),
      );
      expect(
        await ds.getRepository(OrderItem).findOneByOrFail({ id: carpet2.id }),
      ).toMatchObject({ dryingLocation: 'C', dryingAreaId: rotorDry });

      // Sex xaritasi hudud tablari: o'chirilgan joy ichida buyum bor ekan
      // ko'rinadi; tabdagi son o'sha hudud ro'yxati bilan bir xil.
      const counts = await asUser(admin, () =>
        query.getWorkshopLocationCounts(),
      );
      const tab = (id: string) => counts.areas.drying.find((a) => a.id === id);
      expect(tab(winter)).toMatchObject({ active: false, itemCount: 1 });
      expect(tab(rotorDry)).toMatchObject({ active: true, itemCount: 1 });
      expect(counts.areas.drying[0].id).toBe('default');
      expect(
        counts.areas.drying.reduce((sum, a) => sum + a.itemCount, 0),
      ).toBe(counts.drying);
      for (const area of counts.areas.drying) {
        const list = await asUser(admin, () =>
          query.findWorkshopLocations({
            section: 'drying',
            areaId: area.id,
          } as never),
        );
        expect(list.meta.total).toBe(area.itemCount);
      }
      // Qishkidagi buyum olingach, bo'sh o'chirilgan joy tab bo'lmaydi.
      await ds
        .getRepository(OrderItem)
        .update({ id: carpet.id }, { itemStatus: S.PACKAGING });
      const later = await asUser(admin, () =>
        query.getWorkshopLocationCounts(),
      );
      expect(later.areas.drying.map((a) => a.id)).not.toContain(winter);
      await ds
        .getRepository(OrderItem)
        .update({ id: carpet.id }, { itemStatus: S.WASHED });

      // Bitta qabul joyi: ro'yxat rad etiladi.
      await expect(
        asUser(admin, () =>
          places.setLinePlaces(rotor, {
            places: { intake: ['default', 'default'] },
          }),
        ),
      ).rejects.toThrow('Qabulda bitta joy');
    } finally {
      await asUser(admin, () => places.removeArea('drying', winter));
      await asUser(admin, () => places.removeArea('drying', rotorDry));
    }
  });

  it('quritish vaqti buyum turida — eslatma, taqiq emas: quriyotgan buyum ham navbatda', async () => {
    // Gilamga 4 soat; kursining turida vaqt yo'q. Eski korxona soati
    // (`drying_hours`) yangi yuvishga ta'sir qilmaydi.
    await ds
      .getRepository(Service)
      .update(carpet.serviceId, { dryingMinutes: 240 });
    await ds
      .getRepository(Company)
      .update(COMPANY, { timingRules: { drying_hours: 9 } });
    try {
      await wash(washer, carpet);
      await asUser(washer, () =>
        workshop.completeWash(carpet.id, { dryingLocation: 'A' }, washer),
      );
      await wash(nodira, chair);
      await asUser(nodira, () =>
        workshop.completeWash(chair.id, { dryingLocation: 'A' }, nodira),
      );
      const rows = await itemsOf(carpet.orderId);
      const of = (id: string) => rows.find((i) => i.id === id)!;
      // Muzlatilgan vaqt: gilam +4 soat, kursi — yuvilgan payt (kutmaydi).
      expect(
        of(carpet.id).dryReadyAt!.getTime() - of(carpet.id).washedAt!.getTime(),
      ).toBe(4 * 3_600_000);
      expect(of(chair.id).dryReadyAt!.getTime()).toBe(
        of(chair.id).washedAt!.getTime(),
      );
      // Joy yozilgan — ikkalasi ham «Qurimoqda»; kursi vaqtsiz.
      expect(await queue(vali, 'pack', 'drying')).toEqual(
        expect.arrayContaining([chair.id, carpet.id]),
      );
      expect(await queue(vali, 'pack', 'queue')).not.toContain(carpet.id);
      // Qaror qadoqlovchida: hali quriyotgan buyumni ham olish mumkin.
      await asUser(vali, () => workshop.startPackaging(carpet.id, {}, vali));
      expect(await queue(vali, 'pack', 'packaging')).toContain(carpet.id);
    } finally {
      await ds.getRepository(Company).update(COMPANY, { timingRules: {} });
      await ds
        .getRepository(Service)
        .update(carpet.serviceId, { dryingMinutes: null });
    }
  });

  it('bir odam yuvib, qadoqlaydi: har ish o‘z haqi bilan yoziladi', async () => {
    await wash(nodira, chair);
    await asUser(nodira, () =>
      workshop.completeWash(chair.id, { dryingLocation: 'A' }, nodira),
    );
    expect(await queue(nodira, 'pack', 'drying')).toContain(chair.id);
    await asUser(nodira, () => workshop.startPackaging(chair.id, {}, nodira));
    expect(await queue(nodira, 'pack', 'packaging')).toContain(chair.id);
    // Jamoada bo'lmagan qadoqlovchi yakunlay olmaydi.
    await expect(moveItem(chair.id, S.PACKAGED, vali)).rejects.toThrow(
      'biriktirilgan',
    );
    await asUser(nodira, () =>
      workshop.completePackaging(
        chair.id,
        { rackNumber: 'A1' } as never,
        nodira,
      ),
    );
    const logs = await ds
      .getRepository(OrderItemWorkLog)
      .find({ where: { orderItemId: chair.id } });
    expect(
      logs
        .map((l) => [l.workerId, l.role, Number(l.unitRate)] as const)
        .sort((a, b) => a[1].localeCompare(b[1])),
    ).toEqual([
      [NODIRA, 'packager', 2000],
      [NODIRA, 'washer', 5000],
    ]);
  });

  it('yuvuvchi boshqaning qadoqlashini yakunlay olmaydi', async () => {
    await wash(nodira, chair);
    await asUser(nodira, () =>
      workshop.completeWash(chair.id, { dryingLocation: 'A' }, nodira),
    );
    await asUser(vali, () => workshop.startPackaging(chair.id, {}, vali));
    await expect(moveItem(chair.id, S.PACKAGED, nodira)).rejects.toThrow(
      'biriktirilgan',
    );
    await expect(
      asUser(nodira, () =>
        workshop.undoItemAction(chair.id, nodira, 'pack_start'),
      ),
    ).rejects.toThrow('asosiy qadoqlovchiga');
  });

  it('bo‘limda hech kim qolmasa uni hamma ko‘radi', async () => {
    await setWorker(WASHER_ID, [soft], false);
    // «Rotor» da yuvuvchi yo'q — gilam ko'rinmay qolmasin.
    expect(await queue(nodira, 'wash', 'queued')).toContain(carpet.id);
    await setWorker(WASHER_ID, [rotor], false);
    expect(await queue(nodira, 'wash', 'queued')).not.toContain(carpet.id);
  });

  it('ruxsat bo‘lim bo‘yicha: bir bo‘limda faqat yuvadi, boshqasida hammasini', async () => {
    await asUser(admin, () =>
      lines.setWorker(NODIRA, { wash: [rotor], pack: [soft], works: [] }),
    );
    await asUser(admin, () =>
      lines.setWorker(WASHER_ID, { wash: [rotor, soft], pack: [], works: [] }),
    );
    expect(await queue(nodira, 'wash', 'queued')).toContain(carpet.id);
    expect(await queue(nodira, 'wash', 'queued')).not.toContain(chair.id);
    await expect(wash(nodira, chair)).rejects.toThrow('«Nozik»');
    await wash(washer, chair);
    await asUser(washer, () =>
      workshop.completeWash(chair.id, { dryingLocation: 'A' }, washer),
    );
    expect(await queue(nodira, 'pack', 'drying')).toContain(chair.id);
    // Hammasi belgilangan — «hamma bo'lim»: keyin ochilgani ham uniki.
    const row = await ds.getRepository(User).findOneByOrFail({ id: WASHER_ID });
    expect(row.workshopJobs).toEqual({ wash: 'all' });
    await setWorker(NODIRA, [soft], true);
    await setWorker(WASHER_ID, [rotor], false);
  });

  it('«Ajratilgan»: yangi ikki ish berilmaydi, eskisi boshqa bo‘limni to‘smaydi', async () => {
    const save = (id: string, washIn: string[], packIn: string[]) =>
      asUser(admin, () =>
        lines.setWorker(id, { wash: washIn, pack: packIn, works: [] }),
      );
    const companies = ds.getRepository(Company);
    const { washLines } = await companies.findOneByOrFail({ id: COMPANY });
    await save(NODIRA, [rotor, soft], [rotor, soft]);
    await companies.update(COMPANY, {
      washLines: washLines!.map((l) =>
        l.id === soft ? { ...l, multiJobPolicy: 'separate' as const } : l,
      ),
    });
    // Rotordagi ish olindi — «Nozik» dagi eski holat saqlashni to'smaydi.
    await save(NODIRA, [rotor, soft], [soft]);
    const row = await ds.getRepository(User).findOneByOrFail({ id: NODIRA });
    expect(row.workshopJobs).toEqual({ wash: 'all', pack: [soft] });
    await expect(save(WASHER_ID, [rotor, soft], [soft])).rejects.toThrow(
      '«Nozik» bo‘limida yuvish va qadoqlash alohida',
    );
    // Bir marta tuzatilgach qaytib qo'yilmaydi.
    await save(NODIRA, [rotor, soft], []);
    await expect(save(NODIRA, [soft], [soft])).rejects.toThrow('alohida odamlarga');
    await companies.update(COMPANY, { washLines });
    await setWorker(NODIRA, [soft], true);
    await setWorker(WASHER_ID, [rotor], false);
  });

  it('bo‘lim o‘chsa kategoriya va xodim bo‘shaydi', async () => {
    await asUser(admin, () => lines.remove(rotor));
    const after = await asUser(admin, () => lines.remove(soft));
    expect(after.lines).toEqual([]);
    expect(after.categories.every((c) => c.lineId === null)).toBe(true);
    expect(after.workers.every((w) =>
        [...w.wash, ...w.pack].every((id) => id === 'all'),
      )).toBe(true);
    expect(await queue(nodira, 'wash', 'queued')).toContain(carpet.id);
  });

  describe('qo‘shimcha ishlar', () => {
    const SHAKE = 'abababab-0000-4000-8000-000000000001';
    const IRON = 'abababab-0000-4000-8000-000000000002';
    const BUTTON = 'abababab-0000-4000-8000-000000000003';
    let works: ItemWorksService;
    let kind = '';
    const act = (
      user: AuthUser,
      step: 'start' | 'complete' | 'undo',
      work: string,
    ) => asUser(user, () => works[step](chair.id, work, user));
    const mine = async (user: AuthUser) =>
      (await asUser(user, () => works.overview(user))).items
        .filter((i) => i.itemId === chair.id)
        .map((i) => i.workName);
    const rows = () =>
      ds.getRepository(OrderItemWork).count({
        where: { orderItemId: chair.id },
      });

    beforeAll(async () => {
      const ok = () => Promise.resolve(undefined);
      works = new ItemWorksService(
        ds,
        new TenantService(),
        activityLog,
        { assertCanStartWork: ok } as never,
        { assertCanWork: ok } as never,
      );
      await ds.getRepository(Service).update(PIECE_SERVICE, {
        addons: [
          {
            id: SHAKE,
            name: 'Chang qoqish',
            price: 0,
            leg: 'before_wash',
            always: true,
            pay: 700,
          },
          {
            id: IRON,
            name: 'Dazmol',
            price: 0,
            leg: 'after_wash',
            always: true,
            pay: 3000,
          },
          {
            id: BUTTON,
            name: 'Tugma qadash',
            price: 4000,
            leg: 'after_wash',
            always: false,
            pay: 1000,
          },
        ],
      });
      kind = serviceGroupKey(
        await ds
          .getRepository(Service)
          .findOneByOrFail({ id: PIECE_SERVICE }),
      );
      const view = await asUser(admin, () =>
        lines.setWorker(NODIRA, {
          wash: ['all'],
          pack: ['all'],
          // Boshqa buyum turidagi dazmol — bu ruxsatga kirmaydi, tushib qoladi.
          works: [`${kind}|dazmol`, 'gilam|dazmol', `${kind}|notanish`],
        }),
      );
      expect(view.workers.find((w) => w.id === NODIRA)?.works).toEqual([
        `${kind}|dazmol`,
      ]);
    });
    afterAll(() =>
      ds.getRepository(Service).update(PIECE_SERVICE, { addons: [] }),
    );

    it('bo‘limlar sahifasida ish qaysi buyum turida yozilgani ko‘rinadi', async () => {
      const view = await asUser(admin, () => lines.overview());
      const piece = await ds
        .getRepository(Service)
        .findOneByOrFail({ id: PIECE_SERVICE });
      const iron = view.works.find((w) => w.key === 'dazmol');
      expect(iron?.categoryKeys).toEqual([serviceGroupKey(piece)]);
      // `always: true` — mijoz tanlamasa ham qilinadi.
      expect(iron?.optionalKeys).toEqual([]);
      expect(
        view.categories.filter((c) => iron?.categoryKeys.includes(c.key)),
      ).toHaveLength(1);
    });

    it('bo‘lim sahifasida ish o‘z o‘rnida: oldin — ish — yuvish — dazmol — qadoqlash', async () => {
      const floor = new WorkshopLinesService(
        ds,
        new TenantService(),
        query,
        works,
      );
      const steps = async (user: AuthUser) => {
        const [line, ...rest] = await asUser(user, () => floor.mine(user));
        // Korxonada bo'lim yo'q — bitta «Sex» sahifasi.
        expect(line.id).toBe('all');
        expect(rest).toEqual([]);
        return line.steps;
      };
      const own = await steps(nodira);
      expect(own.map((x) => x.key)).toEqual([
        'work:chang qoqish',
        'wash',
        'work:dazmol',
        'work:tugma qadash',
        'pack',
      ]);
      expect(own[0].waiting).toBeGreaterThan(0);
      // «Asosiy»da har ish o'z kartasida: kutayotgani menyudagi son bilan bir xil.
      const ops = new OperationsService(
        ds.getRepository(Order),
        ds.getRepository(OrderItem),
        ds.getRepository(User),
        new TenantService(),
      );
      const [main] = (await asUser(nodira, () => ops.getMyWorkshop(nodira)))
        .lines;
      const shake = main.works.find((w) => w.stepKey === 'work:chang qoqish');
      expect(shake).toMatchObject({
        beforeWash: true,
        mine: true,
        waiting: own[0].waiting,
        active: own[0].active,
      });
      expect(shake?.kinds.length).toBeGreaterThan(0);
      expect(main.todo.map((x) => [x.stepKey, x.count])).toEqual(
        own.filter((x) => x.waiting).map((x) => [x.key, x.waiting]),
      );
      // Dazmol Nodiraga biriktirilgan — boshqalarda bu bosqich yo'q.
      expect((await steps(vali)).map((x) => x.key)).toEqual([
        'work:tugma qadash',
        'pack',
      ]);
    });

    it('ishsiz buyum to‘g‘ri navbatga; ishi bori ish tugamaguncha yuvilmaydi va qadoqlanmaydi', async () => {
      expect(await queue(nodira, 'wash', 'queued')).toContain(carpet.id);
      expect(await queue(nodira, 'wash', 'queued')).not.toContain(chair.id);
      // Biriktirilmagan ish — yonidagi bosqichdagilarda; dazmol faqat Nodirada.
      expect(await mine(washer)).toEqual(['Chang qoqish']);
      expect(await mine(vali)).toEqual([]);
      await expect(wash(nodira, chair)).rejects.toThrow('Avval «Chang qoqish»');
      await expect(moveItem(chair.id, S.WASHING, nodira)).rejects.toThrow(
        'Avval «Chang qoqish»',
      );
      await expect(act(washer, 'start', IRON)).rejects.toThrow('kutilmayapti');
      await act(washer, 'start', SHAKE);
      await expect(act(nodira, 'start', SHAKE)).rejects.toThrow('boshqa xodim');
      await expect(act(nodira, 'complete', SHAKE)).rejects.toThrow('boshlagan');
      await act(washer, 'complete', SHAKE);
      expect(await queue(nodira, 'wash', 'queued')).toContain(chair.id);

      await wash(nodira, chair);
      await asUser(nodira, () =>
        workshop.completeWash(chair.id, { dryingLocation: 'A' }, nodira),
      );
      expect(await queue(vali, 'pack', 'queue')).not.toContain(chair.id);
      expect(await mine(vali)).toEqual([]);
      expect(await mine(nodira)).toEqual(['Dazmol']);
      await expect(act(vali, 'start', IRON)).rejects.toThrow('biriktirilmagan');
      for (const go of [
        () => asUser(vali, () => workshop.startPackaging(chair.id, {}, vali)),
        () => moveItem(chair.id, S.PACKAGING, vali),
      ]) {
        await expect(go()).rejects.toThrow('Avval «Dazmol»');
      }
      await act(nodira, 'start', IRON);
      await expect(
        asUser(nodira, () =>
          workshop.undoItemAction(chair.id, nodira, 'wash_complete'),
        ),
      ).rejects.toThrow('avval uni bekor qiling');
      await act(nodira, 'complete', IRON);
      // Dazmollangan buyum quruq — qadoqlash navbatida, «Qurimoqda» da emas.
      expect(await queue(nodira, 'pack', 'queue')).toContain(chair.id);
      expect(await queue(nodira, 'pack', 'drying')).not.toContain(chair.id);

      // Uch ish — uch haq, hammasi bajarganiga.
      await asUser(nodira, () => workshop.startPackaging(chair.id, {}, nodira));
      await expect(act(nodira, 'undo', IRON)).rejects.toThrow('keyingi bosqich');
      await asUser(nodira, () =>
        workshop.completePackaging(
          chair.id,
          { rackNumber: 'A1' } as never,
          nodira,
        ),
      );
      const logs = await ds
        .getRepository(OrderItemWorkLog)
        .find({ where: { orderItemId: chair.id } });
      expect(
        logs
          .map((l) => [l.workerId, l.workName ?? l.role, Number(l.unitRate)])
          .sort((a, b) => Number(a[2]) - Number(b[2])),
      ).toEqual([
        [WASHER_ID, 'Chang qoqish', 700],
        [NODIRA, 'packager', 2000],
        [NODIRA, 'Dazmol', 3000],
        [NODIRA, 'washer', 5000],
      ]);

      // Qayta yuvishga qaytdi: ishlar yangidan, yozuvlar «qaytgan».
      await asUser(admin, () =>
        workshop.rewashItem(
          chair.id,
          { category: 'stain' as never, note: 'dog‘' } as never,
          admin,
        ),
      );
      expect(await rows()).toBe(0);
      expect(await mine(washer)).toEqual(['Chang qoqish']);
      expect(
        await ds.getRepository(OrderItemWorkLog).count({
          where: { orderItemId: chair.id, status: 'returned' as never },
        }),
      ).toBe(4);
    });

    it('buyum bosqichi: funksiya, SQL, doska va ro‘yxat bitta javob beradi', async () => {
      const ops = new OperationsService(
        ds.getRepository(Order),
        ds.getRepository(OrderItem),
        ds.getRepository(User),
        new TenantService(),
      );
      const board = () => asUser(admin, () => ops.getWorkshop());
      const sqlStep = async () => {
        const [row] = await ds.query(
          `SELECT ${ITEM_STEPS.map(
            (s) => `(${ITEM_STEP_SQL[s]}) AS "${s}"`,
          ).join(', ')} FROM order_items item WHERE item.id = $1`,
          [chair.id],
        );
        return ITEM_STEPS.filter((s) => row[s]);
      };
      const LIST = {
        wash_queue: ['wash', 'queued'],
        washing: ['wash', 'washing'],
        drying: ['pack', 'drying'],
        pack_queue: ['pack', 'queue'],
        packaging: ['pack', 'packaging'],
      } as const;
      const at = async (step: ItemStep) => {
        // SQL bo'laklari bir-birini istisno qiladi: buyum ikki joyda sanalmaydi.
        expect(await sqlStep()).toEqual([step]);
        const b = await board();
        const everywhere = [
          ...b.queues.wash,
          ...b.queues.pack,
          ...b.queues.drying,
          ...b.queues.extra,
          ...b.washers.flatMap((w) => w.items),
          ...b.packagers.flatMap((p) => p.items),
          ...b.unheld.wash,
          ...b.unheld.pack,
        ];
        expect(
          new Set(
            everywhere.filter((c) => c.itemId === chair.id).map((c) => c.step),
          ),
        ).toEqual(new Set([step]));
        for (const s of ITEM_STEPS) {
          const [{ n }] = await ds.query(
            `SELECT COUNT(*)::int AS n FROM order_items item
               JOIN orders o ON o.id = item.order_id
              WHERE item.company_id = $1 AND o.fulfillment_mode = 'workshop'
                AND ${ITEM_STEP_SQL[s]}`,
            [COMPANY],
          );
          expect([s, b.steps[s]]).toEqual([s, n]);
          expect(b.byKind.reduce((sum, k) => sum + (k.steps[s] ?? 0), 0)).toBe(
            n,
          );
        }
        // Ro'yxat bitta: quriyotgan buyum keyingi ishi sahifasida turadi.
        const work = (await mine(admin)).length;
        const list = LIST[step as keyof typeof LIST];
        if (list) {
          const found = (await queue(admin, ...list)).includes(chair.id);
          expect([found, work]).toEqual(
            step === 'drying' && work ? [false, 1] : [true, 0],
          );
        } else {
          expect(work).toBe(1);
        }
        return b;
      };
      const item = () =>
        ds.getRepository(OrderItem).findOneByOrFail({ id: chair.id });

      await ds
        .getRepository(OrderItem)
        .update(chair.id, { queuedAt: new Date(Date.now() - 60_000) });
      await at('before_work');
      await act(washer, 'start', SHAKE);
      await at('before_work');
      await act(washer, 'complete', SHAKE);
      await at('wash_queue');
      await wash(nodira, chair);
      await at('washing');

      // Xodim bloklandi: buyum doskadan yo'qolmaydi, uning nomida turadi.
      const users = ds.getRepository(User);
      await users.update(NODIRA, { isActive: false });
      const blocked = (await at('washing')).washers.find(
        (w) => w.workerId === NODIRA,
      );
      expect(blocked?.inactive).toBe('blocked');
      expect(blocked?.items.map((i) => i.itemId)).toEqual([chair.id]);
      await users.update(NODIRA, { isActive: true });

      await asUser(nodira, () =>
        workshop.completeWash(chair.id, { dryingLocation: 'A' }, nodira),
      );
      // Joyga qo'yilgan, vaqti yo'q — odam olguncha quriyapti.
      await at('drying');
      const repo = ds.getRepository(OrderItem);
      const hour = 3_600_000;
      const dryAt = (ms: number) =>
        repo.update(chair.id, {
          washedAt: new Date(Date.now() - 2 * hour),
          dryReadyAt: new Date(Date.now() + ms),
        });
      const lineSteps = async () => {
        const floor = new WorkshopLinesService(
          ds,
          new TenantService(),
          query,
          works,
        );
        const [line] = await asUser(nodira, () => floor.mine(nodira));
        const of = (key: string) => line.steps.find((x) => x.key === key)!;
        return [of('work:dazmol').drying, of('work:dazmol').waiting];
      };
      await dryAt(hour);
      expect(
        (await at('drying')).queues.drying.find((c) => c.itemId === chair.id)
          ?.nextWork,
      ).toBe('Dazmol');
      const [drying, waiting] = await lineSteps();
      expect(drying).toBeGreaterThan(0);
      // Vaqti to'ldi — dazmol navbatiga O'ZI o'tdi.
      await dryAt(-60_000);
      await at('after_work');
      expect(await lineSteps()).toEqual([drying - 1, waiting + 1]);
      // Erta boshlasa ham bo'ladi va buyum «Qurimoqda» ga qaytmaydi.
      await dryAt(hour);
      await act(nodira, 'start', IRON);
      await at('after_work');
      await act(nodira, 'undo', IRON);
      await at('drying');
      await dryAt(-60_000);
      const driedAt = (await item()).dryReadyAt;
      await act(nodira, 'start', IRON);
      await act(nodira, 'complete', IRON);
      await at('pack_queue');
      await asUser(nodira, () => workshop.startPackaging(chair.id, {}, nodira));
      await at('packaging');

      // Xodimi yozilmagan buyum ham sanaladi va ko'rinadi.
      await ds
        .getRepository(OrderItemPackager)
        .delete({ orderItemId: chair.id });
      await repo.update(chair.id, { packagerId: null as never });
      const orphan = await at('packaging');
      expect(orphan.unheld.pack.map((c) => c.itemId)).toContain(chair.id);

      // Har ishning boshlangan va mumkin bo'lgan vaqti jurnalda.
      const logs = await ds
        .getRepository(OrderItemWorkLog)
        .find({ where: { orderItemId: chair.id } });
      const log = (name: string) =>
        logs.find((l) => (l.workName ?? l.role) === name)!;
      const now = await item();
      expect(log('washer').startedAt).toEqual(now.washingStartedAt);
      // Yuvish «Chang qoqish» tugagandan keyin mumkin bo'lgan.
      expect(log('washer').readyAt).toEqual(log('Chang qoqish').completedAt);
      expect(log('Dazmol').startedAt).not.toBeNull();
      // Dazmol navbati QURIGANDAN sanaladi, yuvilgandan emas.
      expect(log('Dazmol').readyAt).toEqual(driedAt);
      for (const l of logs) {
        if (l.readyAt) {
          expect(l.readyAt.getTime()).toBeLessThanOrEqual(
            l.startedAt!.getTime(),
          );
        }
        expect(l.startedAt!.getTime()).toBeLessThanOrEqual(
          l.completedAt.getTime(),
        );
      }
    });

    it('«Quruq chiqdi»: quritish o‘tkaziladi, joy so‘ralmaydi, tarixda qoladi', async () => {
      await ds
        .getRepository(Service)
        .update(PIECE_SERVICE, { dryingMinutes: 180 });
      await act(washer, 'start', SHAKE);
      await act(washer, 'complete', SHAKE);
      await wash(nodira, chair);
      const [card] = (
        await asUser(admin, () =>
          query.findWorkQueue(admin, {
            department: 'wash',
            stage: 'washing',
          } as never),
        )
      ).data.filter((i) => i.id === chair.id) as {
        dryingMinutes: number;
        nextWorkName: string;
      }[];
      expect([card.dryingMinutes, card.nextWorkName]).toEqual([180, 'Dazmol']);
      await asUser(nodira, () =>
        workshop.completeWash(
          chair.id,
          { dry: true, dryingLocation: 'A' },
          nodira,
        ),
      );
      const item = await ds
        .getRepository(OrderItem)
        .findOneByOrFail({ id: chair.id });
      expect(item.dryReadyAt).toEqual(item.washedAt);
      expect(item.dryingLocation).toBeNull();
      expect(
        (await asUser(nodira, () => works.overview(nodira))).items.find(
          (i) => i.itemId === chair.id,
        ),
      ).toMatchObject({ drying: false, workName: 'Dazmol' });
      const [event] = await ds.query(
        `SELECT metadata FROM order_activity_logs
          WHERE order_item_id = $1 AND to_status = 'washed'
          ORDER BY created_at DESC LIMIT 1`,
        [chair.id],
      );
      expect(event.metadata.dry).toBe(true);
      await ds
        .getRepository(Service)
        .update(PIECE_SERVICE, { dryingMinutes: null });
    });

    it('«Qo‘limda»: son ro‘yxat bilan bir xil, so‘rov hali qo‘lda emas; keyingi ish egasi ma’lum', async () => {
      const floor = new WorkshopLinesService(
        ds,
        new TenantService(),
        query,
        works,
      );
      type Card = {
        id: string;
        path: { kind: string; name: string | null; state: string }[];
        nextJob: { kind: string; name: string | null; mine: boolean } | null;
      };
      const cards = async (user: AuthUser, department: string, stage: string) =>
        (
          await asUser(user, () =>
            query.findWorkQueue(user, {
              department,
              stage,
              mine: true,
              limit: 100,
            } as never),
          )
        ).data as unknown as Card[];
      /** Son va ro'yxat birga; chair shu odamning qo'lidami. */
      const holds = async (user: AuthUser) => {
        const extra = (
          await asUser(user, () => works.overview(user))
        ).items.filter((i) => i.startedAt && i.workerId === user.userId);
        const all = await asUser(user, () => floor.mine(user));
        // Ekran ham faqat xodimning o'z ishlarini so'raydi.
        const does = (key: string) =>
          all.some((l) => l.steps.some((x) => x.key === key));
        const ids = [
          ...(does('wash') ? await cards(user, 'wash', 'washing') : []),
          ...extra.map((i) => ({ id: i.itemId })),
          ...(does('pack') ? await cards(user, 'pack', 'packaging') : []),
        ].map((c) => c.id);
        expect(all.reduce((sum, l) => sum + l.hand, 0)).toBe(ids.length);
        return ids.filter((id) => id === chair.id).length;
      };
      const path = (c: Card) =>
        c.path.map((x) => `${x.name ?? x.kind}:${x.state}`).join(' ');

      await act(washer, 'start', SHAKE);
      expect(await holds(washer)).toBe(1);
      expect(await holds(nodira)).toBe(0);
      await act(washer, 'complete', SHAKE);
      expect(await holds(washer)).toBe(0);
      await wash(nodira, chair);
      expect(await holds(nodira)).toBe(1);
      const washing = async () =>
        (await cards(nodira, 'wash', 'washing')).find((c) => c.id === chair.id)!;
      expect(path(await washing())).toBe(
        'Chang qoqish:done wash:now Dazmol:next pack:next',
      );
      expect((await washing()).nextJob).toMatchObject({
        kind: 'work',
        name: 'Dazmol',
        mine: true,
      });

      // Qo'shilish so'rovi: yetakchi tasdiqlamaguncha qo'lida emas.
      await asUser(washer, () => workshop.joinWash(chair.id, washer));
      expect(await holds(washer)).toBe(0);
      await asUser(nodira, () =>
        workshop.approveWasher(chair.id, WASHER_ID, nodira),
      );
      expect(await holds(washer)).toBe(1);
      const helper = (await cards(washer, 'wash', 'washing')).find(
        (c) => c.id === chair.id,
      )!;
      expect(helper.nextJob?.mine).toBe(
        (await asUser(admin, () => works.people(chair.id, IRON))).find(
          (p) => p.id === WASHER_ID,
        )!.allowed,
      );

      await asUser(nodira, () =>
        workshop.completeWash(chair.id, { dry: true }, nodira),
      );
      expect([await holds(nodira), await holds(washer)]).toEqual([0, 0]);
      await act(nodira, 'start', IRON);
      expect(await holds(nodira)).toBe(1);
      const ironing = (
        await asUser(nodira, () => works.overview(nodira))
      ).items.find((i) => i.itemId === chair.id)!;
      expect(path(ironing as unknown as Card)).toBe(
        'Chang qoqish:done wash:done Dazmol:now pack:next',
      );
      expect(ironing.nextJob).toMatchObject({ kind: 'pack', mine: true });
      expect(ironing.washerNames[0]).toBe('Nodira');
      expect(ironing.washerNames).toHaveLength(2);
      await act(nodira, 'complete', IRON);
      await asUser(nodira, () => workshop.startPackaging(chair.id, {}, nodira));
      expect(await holds(nodira)).toBe(1);

      // Ofis ishlamaydi — uning qo'lida buyum bo'lmaydi.
      const office = await asUser(admin, () => floor.mine(admin));
      expect(office.every((l) => l.hand === 0)).toBe(true);
    });

    it('faqat dazmollaydigan xodim: yuvish/qadoqlash yo‘q, ruxsat bo‘lim bo‘yicha; rahbar boshqani tayinlaydi', async () => {
      const save = (wash: string[], pack: string[], grants: string[]) =>
        asUser(admin, () =>
          lines.setWorker(VALI, { wash, pack, works: grants }),
        );
      await expect(save([], [], [])).rejects.toThrow('Kamida bitta ish');
      await save([], [], [`${kind}|dazmol`]);
      const floor = new WorkshopLinesService(
        ds,
        new TenantService(),
        query,
        works,
      );
      const [line] = await asUser(vali, () => floor.mine(vali));
      expect(line.steps.map((x) => x.key)).toEqual(['work:dazmol']);
      expect(line.steps[0].kinds).toHaveLength(1);
      expect(await queue(vali, 'pack', 'queue')).toEqual([]);
      await expect(wash(vali, carpet)).rejects.toThrow('biriktirilmagan');

      await act(washer, 'start', SHAKE);
      await act(washer, 'complete', SHAKE);
      await wash(nodira, chair);
      await asUser(nodira, () =>
        workshop.completeWash(chair.id, { dryingLocation: 'A' }, nodira),
      );
      const people = await asUser(admin, () => works.people(chair.id, IRON));
      expect(
        people.filter((p) => p.allowed).map((p) => p.id).sort(),
      ).toEqual([NODIRA, VALI].sort());
      // Ruxsati yo'q, lekin dazmolchi kelmagan — rahbar bitta buyumni beradi.
      await asUser(admin, () =>
        works.assign(chair.id, IRON, WASHER_ID, admin),
      );
      await expect(act(vali, 'start', IRON)).rejects.toThrow('boshqa xodim');
      expect(await mine(washer)).toEqual(['Dazmol']);
      await act(washer, 'complete', IRON);
      const log = await ds.getRepository(OrderItemWorkLog).findOneByOrFail({
        orderItemId: chair.id,
        workId: IRON,
      });
      expect([log.workerId, Number(log.unitRate)]).toEqual([WASHER_ID, 3000]);
      await expect(
        asUser(vali, () => workshop.startPackaging(chair.id, {}, vali)),
      ).rejects.toThrow('Qadoqlash sizga biriktirilmagan');
      await save([], ['all'], []);
    });

    it('haydovchi: uydagi ish haqi safar haqiga bir marta qo‘shiladi', async () => {
      const repo = ds.getRepository(Service);
      const { addons } = await repo.findOneByOrFail({ id: PIECE_SERVICE });
      const hang = {
        id: 'abababab-0000-4000-8000-000000000004',
        name: 'Ilish',
        price: 0,
        leg: 'delivery' as const,
        always: true,
        pay: 4000,
      };
      await repo.update(PIECE_SERVICE, { addons: [...addons, hang] });
      await ds.getRepository(OrderItem).update(chair.id, { quantity: 2 });
      const payroll = Object.assign(Object.create(PayrollService.prototype), {
        itemRepo: ds.getRepository(OrderItem),
        getResolvedRatesForWorker: () =>
          Promise.resolve({ driverPickupFee: 9000, driverDeliveryFee: 10000 }),
      }) as PayrollService;
      const order = await readOrder(chair.orderId);
      order.driverId = order.deliveryDriverId = WASHER_ID;
      await payroll.freezeOrderPickupPercent(order);
      await payroll.freezeOrderDeliveryPercent(order);
      await payroll.freezeOrderDeliveryPercent(order);
      expect(order).toMatchObject({
        driverPickupFee: '9000.00',
        driverDeliveryFee: '18000.00',
        driverWorkPay: { delivery: { amount: 8000, names: ['Ilish'] } },
      });
      await repo.update(PIECE_SERVICE, { addons });
    });

    it('mijoz so‘ragan ish tartib bilan qo‘shiladi; bekor qilish haqni ham qaytaradi', async () => {
      await ds.getRepository(Order).update(chair.orderId, {
        serviceAddons: [
          {
            serviceId: PIECE_SERVICE,
            addonId: BUTTON,
            name: 'Tugma qadash',
            price: '4000.00',
            leg: 'after_wash',
          },
        ],
      });
      await ds
        .getRepository(OrderItem)
        .update(chair.id, { itemStatus: S.WASHED, washedAt: new Date() });
      await act(nodira, 'start', IRON);
      // Rahbar odam ketib qolsa ishni navbatga qaytaradi.
      await act(admin, 'undo', IRON);
      expect(await rows()).toBe(0);
      await act(nodira, 'start', IRON);
      await act(nodira, 'complete', IRON);
      expect(await mine(vali)).toEqual(['Tugma qadash']);
      expect(await queue(vali, 'pack', 'queue')).not.toContain(chair.id);
      await act(vali, 'start', BUTTON);
      await expect(act(nodira, 'undo', IRON)).rejects.toThrow('Keyingi ish');
      await act(vali, 'undo', BUTTON);
      await act(nodira, 'undo', IRON);
      expect(
        await ds
          .getRepository(OrderItemWorkLog)
          .count({ where: { orderItemId: chair.id } }),
      ).toBe(0);
      // Boshlangan ish katalogdan o'chsa ham qo'lda qoladi.
      const repo = ds.getRepository(Service);
      const { addons } = await repo.findOneByOrFail({ id: PIECE_SERVICE });
      await repo.update(PIECE_SERVICE, { addons: [] });
      expect(await mine(nodira)).toEqual(['Dazmol']);
      expect(await queue(nodira, 'pack', 'queue')).not.toContain(chair.id);
      await repo.update(PIECE_SERVICE, { addons });
    });

    it('navbat «qachongacha boshlash kerak» tartibida; bosh sahifa soni navbat bilan bir xil', async () => {
      const orders = ds.getRepository(Order);
      const items = ds.getRepository(OrderItem);
      const day = (n: number) => new Date(Date.now() + n * 86_400_000);
      const make = async (order: object, count = 1) => {
        const id = await newOrder(
          Array.from({ length: count }, () => ({ area: 2 })),
        );
        await orders.update(id, order);
        await items.update({ orderId: id }, { itemStatus: S.QUEUED });
        return (await itemsOf(id)).map((i) => i.id);
      };
      // Eng eskisi — muddati yo'q; keyin kelganlari undan oldinga o'tadi.
      const [none] = await make({ promisedAt: null });
      const far = await make({ promisedAt: day(9) }, 2);
      const [near] = await make({ promisedAt: day(5) });
      const [late] = await make({ promisedAt: day(-2) });
      const [urgent] = await make({ promisedAt: day(9), isUrgent: true });
      const page = (user: AuthUser, extra: object) =>
        asUser(user, () =>
          query.findWorkQueue(user, {
            department: 'wash',
            stage: 'queued',
            limit: 100,
            ...extra,
          } as never),
        );
      const whole = (await page(washer, {})) as unknown as {
        data: { id: string; start: { group: string; startBy: string | null } }[];
        meta: { total: number };
        groups: Record<string, number>;
      };
      const ids = whole.data.map((i) => i.id);
      const own = ids.filter((i) =>
        [none, near, late, urgent, ...far].includes(i),
      );
      expect(own.slice(0, 3)).toEqual([urgent, late, near]);
      expect(own.slice(3, 5).sort()).toEqual([...far].sort());
      expect(own[5]).toBe(none);
      expect(ids.indexOf(far[1]) - ids.indexOf(far[0])).toBe(1);
      const card = (id: string) => whole.data.find((i) => i.id === id)!.start;
      expect(card(late).group).toBe('overdue');
      // Ish vaqti saqlanmagan — soat aytilmaydi.
      expect(card(near)).toMatchObject({ group: 'later', startBy: null });
      // Guruh sonlari butun navbatniki; sahifalar tartibni buzmaydi.
      expect(Object.values(whole.groups).reduce((a, b) => a + b, 0)).toBe(
        whole.meta.total,
      );
      const second = await page(washer, { limit: 2, page: 2 });
      expect((second.data as { id: string }[]).map((i) => i.id)).toEqual(
        ids.slice(2, 4),
      );
      expect((second as unknown as typeof whole).groups).toEqual(whole.groups);

      const works = new ItemWorksService(
        ds,
        new TenantService(),
        activityLog,
        {} as never,
        {} as never,
      );
      const floor = new WorkshopLinesService(
        ds,
        new TenantService(),
        query,
        works,
      );
      const today = new WorkshopTodayService(ds, new TenantService());
      const ops = new OperationsService(
        orders,
        items,
        ds.getRepository(User),
        new TenantService(),
      );
      for (const user of [washer, nodira, vali]) {
        const [home, menu] = await Promise.all([
          asUser(user, () => today.mine(user)),
          asUser(user, () => floor.mine(user)),
        ]);
        const total = home.groups.reduce((sum, g) => sum + g.count, 0);
        expect(total).toBe(
          menu.flatMap((l) => l.steps).reduce((sum, x) => sum + x.waiting, 0),
        );
        expect(home.hand.count).toBe(menu.reduce((n, l) => n + l.hand, 0));
        // Bo'lim kartasi, bosh sahifa va menyu bir xil bo'limlarni aytadi.
        const board = await asUser(user, () => ops.getMyWorkshop(user));
        const seen = (list: { id: string }[]) => list.map((l) => l.id).sort();
        expect(seen(board.lines)).toEqual(
          seen(menu.filter((l) => l.id !== 'none' || l.count)),
        );
        const marks = board.orders.flatMap((o) => o.items);
        expect(marks.filter((i) => i.mine === 'todo')).toHaveLength(total);
        expect(marks.filter((i) => i.mine === 'hand')).toHaveLength(
          home.hand.count,
        );
        for (const place of home.groups.flatMap((g) => g.places)) {
          expect(
            menu
              .find((l) => l.id === place.lineId)
              ?.steps.map((x) => x.key),
          ).toContain(place.stepKey);
        }
      }
      expect(
        (await asUser(washer, () => today.mine(washer))).first?.itemId,
      ).toBe(ids[0]);

      // Eslatma: soni bosh sahifa bilan bir xil, kuniga bir marta.
      const sent: RoutedNotification[] = [];
      const reminders = Object.assign(
        Object.create(NotificationSchedulerService.prototype),
        {
          itemRepo: items,
          reminderRepo: ds.getRepository(NotificationReminder),
          notifications: {
            deliver: (_: string, list: RoutedNotification[]) =>
              Promise.resolve(void sent.push(...list)),
          },
        },
      ) as {
        workshopStartFor(id: string, at: object): Promise<void>;
      };
      const now = new Date();
      const tick = (morning: boolean, late: boolean) =>
        reminders.workshopStartFor(COMPANY, {
          now,
          today: businessDateKey(now),
          morning,
          late,
        });
      const home = await asUser(washer, () => today.mine(washer));
      await tick(true, false);
      const mine = sent.filter((n) => n.recipientId === washer.userId);
      expect(mine).toHaveLength(1);
      expect(mine[0].data).toMatchObject({
        count: home.due,
        url: expect.stringContaining('/workshop/line/') as string,
      });
      // Bugungi ishi yo'q odamga xabar ham, kalit ham yo'q.
      const idle = await asUser(vali, () => today.mine(vali));
      expect(sent.some((n) => n.recipientId === vali.userId)).toBe(
        idle.due > 0,
      );
      const before = sent.length;
      await tick(true, false);
      expect(sent).toHaveLength(before);
    });
  });
});

// ===========================================================================
// TOPILMAGAN BUYUM ISHI — buyum va ish bir-biridan ajralib qolmasin
// ===========================================================================
describe('Topilmagan buyum ishi', () => {
  const caseOf = (itemId: string) =>
    ds.getRepository(OrderItemLossCase).findOneOrFail({
      where: { orderItemId: itemId },
      order: { openedAt: 'DESC' },
    });
  const lose = (itemId: string) =>
    asUser(admin, () =>
      service.markItemLost(itemId, { reason: 'Javonda yo‘q' }, admin),
    );
  const closeByHand = (itemId: string, outcome: LossCaseOutcome) =>
    ds.getRepository(OrderItemLossCase).update(
      { orderItemId: itemId },
      {
        status: LossCaseStatus.RESOLVED,
        outcome,
        conclusion: 'Topilmadi, qaror qilindi',
        closedAt: new Date(),
        closedById: ADMIN_ID,
      },
    );
  const itemOf = (id: string) =>
    ds.getRepository(OrderItem).findOneByOrFail({ id });

  it('yagona buyum ham belgilanadi: ish ochiladi, buyurtma bekor bo‘ladi', async () => {
    const id = await newOrder([{ area: 5 }]);
    await ds.getRepository(Order).update({ id }, { paidAmount: '40000.00' });
    const [only] = await itemsOf(id);

    const result = await lose(only.id);

    expect((await itemOf(only.id)).itemStatus).toBe(OrderLifecycleStatus.LOST);
    expect((await caseOf(only.id)).status).toBe(LossCaseStatus.OPEN);
    const order = await readOrder(id);
    expect(order.status).toBe(OrderLifecycleStatus.CANCELLED);
    expect(Number(order.totalAmount)).toBe(0);
    // Olingan pul jim qolmasin — qaytarish kerakligi javobda aytiladi.
    expect(
      Number((result as { overpaidAmount: string }).overpaidAmount),
    ).toBe(40000);
  });

  it('yagona buyum topilsa buyurtma qayta ochiladi', async () => {
    const id = await newOrder([{ area: 5 }]);
    const [only] = await itemsOf(id);
    await ds
      .getRepository(OrderItem)
      .update({ id: only.id }, { itemStatus: OrderLifecycleStatus.WASHED });
    await lose(only.id);

    await asUser(admin, () => service.markItemFound(only.id, admin));

    const order = await readOrder(id);
    expect(order.status).toBe(OrderLifecycleStatus.WASHED);
    expect(order.cancelledAt).toBeNull();
    expect(Number(order.totalAmount)).toBe(100000);
    expect((await caseOf(only.id)).outcome).toBe(LossCaseOutcome.FOUND);
  });

  it('tsexdan berishda yagona buyum ham «topilmadi» bo‘ladi', async () => {
    const id = await newOrder([{ area: 5 }]);
    const [only] = await itemsOf(id);
    await ds
      .getRepository(OrderItem)
      .update({ id: only.id }, { itemStatus: OrderLifecycleStatus.PACKAGED });
    await asUser(admin, () =>
      service.markItemMissingAtDispatch(only.id, { reason: 'Javon bo‘sh' }, admin),
    );
    expect((await caseOf(only.id)).kind).toBe(LossCaseKind.MISSING_AT_DISPATCH);
    expect((await readOrder(id)).status).toBe(OrderLifecycleStatus.CANCELLED);
  });

  it('qo‘lda yopilgandan keyin topilsa ish natijasi «topildi» bo‘ladi', async () => {
    const id = await newOrder([{ area: 5 }, { area: 5 }]);
    const [a] = await itemsOf(id);
    await lose(a.id);
    await closeByHand(a.id, LossCaseOutcome.WRITTEN_OFF);

    await asUser(admin, () => service.markItemFound(a.id, admin));

    const row = await caseOf(a.id);
    expect(row.status).toBe(LossCaseStatus.RESOLVED);
    expect(row.outcome).toBe(LossCaseOutcome.FOUND);
  });

  it('boshqa gilamlar topshirilgan bo‘lsa ham «xato yozuv edi» ishlaydi', async () => {
    const id = await newOrder([{ area: 5 }, { area: 5 }]);
    const [a, b] = await itemsOf(id);
    await lose(a.id);
    await ds
      .getRepository(OrderItem)
      .update({ id: b.id }, { itemStatus: OrderLifecycleStatus.COMPLETED });
    await asUser(admin, () => support.syncOrderStatus(id, admin));
    const before = await readOrder(id);
    expect(before.status).toBe(OrderLifecycleStatus.COMPLETED);

    await asUser(admin, () =>
      service.cancelOrderItem(a.id, { reason: 'Haydovchi xato yozgan' }, admin),
    );

    expect((await itemOf(a.id)).itemStatus).toBe(OrderLifecycleStatus.CANCELLED);
    expect((await caseOf(a.id)).outcome).toBe(LossCaseOutcome.ENTRY_ERROR);
    const after = await readOrder(id);
    // Yopilgan buyurtmaning holati ham, summasi ham qimirlamaydi.
    expect(after.status).toBe(OrderLifecycleStatus.COMPLETED);
    expect(after.totalAmount).toBe(before.totalAmount);
  });

  describe('buyurtma ATAYLAB bekor qilinsa', () => {
    const cancelled = async () => {
      const id = await newOrder([{ area: 5 }, { area: 5 }]);
      const [a, b] = await itemsOf(id);
      await lose(a.id);
      await asUser(admin, () =>
        service.cancelOrder(
          id,
          {
            category: CancelReasonCategory.CUSTOMER_REFUSED,
            reason: 'Mijoz voz kechdi',
          } as never,
          admin,
        ),
      );
      return { id, a, b };
    };

    it('topilmagan buyum izsiz «bekor» bo‘lib ketmaydi', async () => {
      const { a, b } = await cancelled();
      expect((await itemOf(a.id)).itemStatus).toBe(OrderLifecycleStatus.LOST);
      expect((await itemOf(b.id)).itemStatus).toBe(
        OrderLifecycleStatus.CANCELLED,
      );
    });

    it('topilsa ish yopiladi, bekor buyurtma QAYTA OCHILMAYDI', async () => {
      const { id, a } = await cancelled();
      const total = (await readOrder(id)).totalAmount;
      expect(Number(total)).toBeGreaterThan(0);
      await asUser(admin, () => service.markItemFound(a.id, admin));
      expect((await itemOf(a.id)).itemStatus).toBe(
        OrderLifecycleStatus.CANCELLED,
      );
      expect((await caseOf(a.id)).outcome).toBe(LossCaseOutcome.FOUND);
      const order = await readOrder(id);
      expect(order.status).toBe(OrderLifecycleStatus.CANCELLED);
      expect(order.cancelReason).toBe('Mijoz voz kechdi');
      // «Bekor qilingan buyurtmalar» summasi hisobotda o'zgarmaydi.
      expect(order.totalAmount).toBe(total);
    });
  });
  describe('ish sahifasi (server)', () => {
    const manager: AuthUser = { ...admin, role: UserRole.MANAGER };
    const losses = () =>
      new LossesService(
        ds.getRepository(OrderItemLossCase),
        ds,
        new TenantService(),
        activityLog,
        new LossCaseService(ds.getRepository(OrderItemLossCase)),
        new CompanyPermissionsService(ds.getRepository(Company)),
      );
    const opened = async () => {
      const id = await newOrder([{ area: 5 }, { area: 5 }]);
      const [a] = await itemsOf(id);
      await lose(a.id);
      const { id: caseId } = await caseOf(a.id);
      // Ilova UTC da ishlaydi (`timezone.setup.ts`), jest esa mahalliy vaqtda:
      // `opened_at` jurnal vaqtidan 5 soat oldinga ketib qoladi.
      await ds.query(
        `UPDATE order_item_loss_cases SET opened_at = created_at WHERE id = $1`,
        [caseId],
      );
      await ds.query(
        `INSERT INTO payroll_adjustments
           (company_id, worker_id, type, amount, note, recorded_at, recorded_by_id, order_item_id, loss_case_id)
         VALUES ($1, $2, 'penalty', 30000, 'jarima', now(), $3, $4, $5)`,
        [COMPANY, WASHER_ID, ADMIN_ID, a.id, caseId],
      );
      return { itemId: a.id, caseId };
    };

    it('menejer ishni yuritadi, lekin pul tugmalari unga CHIQMAYDI', async () => {
      const { caseId } = await opened();
      const own = await asUser(admin, () => losses().detail(caseId, admin));
      expect(own.canWriteMoney).toBe(true);
      expect(own.canMarkMistake).toBe(true);
      expect(own.penalties[0].canModify).toBe(true);

      const m = await asUser(manager, () => losses().detail(caseId, manager));
      expect(m.canWriteMoney).toBe(false);
      expect(m.canMarkMistake).toBe(false);
      expect(m.penalties[0].canModify).toBe(false);
    });

    it('xato yozuvda xodim jarimasini bekor qilish mumkin qoladi', async () => {
      const { itemId, caseId } = await opened();
      await asUser(admin, () =>
        service.cancelOrderItem(itemId, { reason: 'Xato yozilgan' }, admin),
      );
      const d = await asUser(admin, () => losses().detail(caseId, admin));
      expect(d.outcome).toBe(LossCaseOutcome.ENTRY_ERROR);
      expect(d.canWriteMoney).toBe(false);
      expect(d.penalties[0].canModify).toBe(true);
    });

    it('qo‘lda yopib, keyin topilsa tarixda IKKALA qaror turadi', async () => {
      const { itemId, caseId } = await opened();
      await asUser(admin, () =>
        losses().resolve(
          caseId,
          { outcome: LossCaseOutcome.WRITTEN_OFF, conclusion: 'Topilmadi' },
          admin,
        ),
      );
      await asUser(admin, () => service.markItemFound(itemId, admin));
      // Ikkinchi marta yo'qolib topilishi birinchi ish tarixiga tushmaydi.
      await lose(itemId);
      await asUser(admin, () => service.markItemFound(itemId, admin));

      const d = await asUser(admin, () => losses().detail(caseId, admin));
      expect(d.history.map((h) => h.outcome)).toEqual([
        LossCaseOutcome.WRITTEN_OFF,
        LossCaseOutcome.FOUND,
      ]);
    });
  });
});
