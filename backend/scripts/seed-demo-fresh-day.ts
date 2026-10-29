/**
 * Development: demo korxonada «TOZA KUN» — kunni boshidan sinash uchun.
 *
 * Ishlatish: npm run db:reset && npm run db:seed-fresh-day
 *
 * Hech kim hali ishga KELMAGAN (davomat yozuvi yo'q), mashina OLINMAGAN,
 * safar boshlanmagan. Sinovchi kunni o'zi o'tkazadi: davomat → «Bugun qaysi
 * mashinadasiz?» → reys → taqsimlash. Buyurtmalar ishga tushirilgan PAYTGA
 * nisbatan («bugun» oraliqlari bugun ichida, «ertaga» — Toshkent bo'yicha).
 *
 * Nimalar bor:
 *  - navbatda (hech kimga berilmagan) BUGUNGI olib kelishlar — har vaqt turi,
 *    shoshilinch va tezkor; ertangi va vaqtsizlari ham;
 *  - dispetcher BIRIKTIRGAN olib kelish va yetkazishlar (Bekzod, Sardor);
 *  - qadoqlangan, hali REJALASHTIRILMAGAN buyurtmalar (operator vaqt
 *    kelishadi) va rejalashtirilgan, haydovchisiz yetkazishlar (navbatda);
 *  - sexda yuvish navbatidagilar, omborda turgani, mijozning o'zi olib
 *    keladigan / olib ketadigan va joyida yuvish buyurtmasi;
 *  - uchta mashina (trackersiz — joy telefondan).
 * Taqsimlash usuli «Tavsiya» — sozlamadan o'zgartirish mumkin.
 *
 * FAQAT LOKAL (`NODE_ENV=production` da rad etadi). Qayta ishga tushirilsa
 * o'zi yaratgan buyurtmalarni («Demo: toza kun») o'chirib qaytadan yozadi.
 */
import { NestFactory } from '@nestjs/core';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module';
import {
  OrderFulfillmentMode,
  OrderLifecycleStatus,
  OrderLogisticsMode,
  OrderType,
  UserRole,
} from '../src/common/enums';
import { addDays, workDateOf } from '../src/common/settings/attendance-rules';
import { OrderNumberService } from '../src/common/services/order-number.service';
import { normalizeTimeWindow, windowColumns } from '../src/common/utils/time-window.util';
import { Customer } from '../src/entities/customer.entity';
import { Order } from '../src/entities/order.entity';
import { OrderItem } from '../src/entities/order-item.entity';
import { Service } from '../src/entities/service.entity';
import { User } from '../src/entities/user.entity';
import { Vehicle } from '../src/entities/vehicle.entity';
import { DEMO_VEHICLES, PLACES } from './demo-logistics-fixtures';

const DEMO_ADMIN_PHONE = '+998901234567';
const ORDER_NOTE = 'Demo: toza kun';

const CUSTOMERS = [
  'Shahnoza Yo‘ldosheva',
  'Bobur Abdullayev',
  'Madina Xolmatova',
  'Akmal Rasulov',
  'Zilola Karimova',
  'Sanjar Tursunov',
  'Feruza Qosimova',
  'Doniyor Mahmudov',
  'Nigora Sobirova',
  'Ulug‘bek Ortiqov',
  'Laylo Hasanova',
  'Temur Nazarov',
  'Gulchehra Aminova',
  'Jamshid Hakimov',
  'Kamola Rahimova',
  'Sherzod Xasanov',
  'Dildora Ismoilova',
  'Ravshan Qurbonov',
  'Munisa Tojiboyeva', // oxirgisi — xaritada nuqtasiz
];

/** Toshkent vaqti: kun + soat:daqiqa. */
const at = (day: string, hh: number, mm = 0) =>
  new Date(`${day}T${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}:00+05:00`);

type Win = { at?: Date; end?: Date; kind?: 'exact' | 'range' | 'until' | 'day' } | null;

async function main() {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Bu skript faqat lokal uchun — production bazaga yozmaydi.');
  }
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error', 'warn'] });
  try {
    const ds = app.get(DataSource);
    const admin = await ds.getRepository(User).findOne({
      where: { phone: DEMO_ADMIN_PHONE, role: UserRole.COMPANY_ADMIN },
    });
    if (!admin?.companyId) throw new Error('Demo korxona topilmadi — avval npm run db:reset.');
    const companyId = admin.companyId;
    const byPhone = async (phone: string) => {
      const u = await ds.getRepository(User).findOne({ where: { companyId, phone } });
      if (!u) throw new Error(`Xodim topilmadi: ${phone}`);
      return u;
    };
    const bekzod = await byPhone('+998901234569');
    const sardor = await byPhone('+998901234580');
    const shoxrux = await byPhone('+998901234574');

    // ── 1. Avvalgi «toza kun» buyurtmalari (qayta ishga tushirilganda) ──
    const old: { id: string }[] = await ds.query(
      `SELECT id FROM orders WHERE company_id = $1 AND notes = $2`,
      [companyId, ORDER_NOTE],
    );
    const ids = old.map((o) => o.id);
    if (ids.length) {
      const refs: { tbl: string; col: string; target: string }[] = await ds.query(
        `SELECT cl.relname AS tbl, a.attname AS col, tc.relname AS target
           FROM pg_constraint k
           JOIN pg_class cl ON cl.oid = k.conrelid
           JOIN pg_class tc ON tc.oid = k.confrelid
           JOIN pg_attribute a ON a.attrelid = k.conrelid AND a.attnum = k.conkey[1]
          WHERE k.contype = 'f' AND tc.relname IN ('orders', 'order_items')
            AND cl.relname NOT IN ('orders', 'order_items')`,
      );
      const itemIds: string[] = (
        await ds.query(`SELECT id FROM order_items WHERE order_id = ANY($1::uuid[])`, [ids])
      ).map((r: { id: string }) => r.id);
      for (const r of refs.filter((x) => x.target === 'order_items')) {
        await ds.query(`DELETE FROM "${r.tbl}" WHERE "${r.col}" = ANY($1::uuid[])`, [itemIds]);
      }
      for (const r of refs.filter((x) => x.target === 'orders')) {
        await ds.query(`DELETE FROM "${r.tbl}" WHERE "${r.col}" = ANY($1::uuid[])`, [ids]);
      }
      await ds.query(`DELETE FROM order_driver_returns WHERE order_id = ANY($1::uuid[])`, [ids]);
      await ds.query(`DELETE FROM order_transfer_requests WHERE order_id = ANY($1::uuid[])`, [ids]);
      await ds.query(`DELETE FROM order_items WHERE order_id = ANY($1::uuid[])`, [ids]);
      await ds.query(`DELETE FROM orders WHERE id = ANY($1::uuid[])`, [ids]);
    }

    // ── 2. Kun noldan: davomat, safar, mashina navbati, reys tanlovi ──
    const today = workDateOf(new Date());
    await ds.query(`DELETE FROM attendance_records WHERE company_id = $1 AND work_date = $2`, [companyId, today]);
    await ds.query(`DELETE FROM driver_trip_pauses WHERE company_id = $1`, [companyId]);
    await ds.query(`DELETE FROM driver_trips WHERE company_id = $1`, [companyId]);
    await ds.query(`UPDATE vehicle_assignments SET ended_at = now() WHERE company_id = $1 AND ended_at IS NULL`, [companyId]);
    await ds.query(
      `UPDATE users SET driver_route = NULL, vehicle_answered_on = NULL WHERE company_id = $1`,
      [companyId],
    );
    await ds.query(
      `UPDATE companies SET dispatch_rules = '{"mode":"suggest","from":"09:00","to":"19:00","maxOpen":0}'::jsonb
        WHERE id = $1`,
      [companyId],
    );

    // ── 3. Mashinalar (trackersiz — joy haydovchi telefonidan) ─────────
    const vehicleRepo = ds.getRepository(Vehicle);
    for (const v of DEMO_VEHICLES) {
      const found = await vehicleRepo.findOne({ where: { companyId, plateNumber: v.plate } });
      if (!found) {
        await vehicleRepo.save(vehicleRepo.create({ companyId, name: v.name, plateNumber: v.plate } as Partial<Vehicle>));
      }
    }

    // ── 4. Mijozlar ──────────────────────────────────────────────────
    const customerRepo = ds.getRepository(Customer);
    const customers: Customer[] = [];
    for (const [i, name] of CUSTOMERS.entries()) {
      const phone = `+99899920${String(i).padStart(4, '0')}`;
      const place = PLACES[i % PLACES.length];
      const noPin = i === CUSTOMERS.length - 1;
      let c = await customerRepo.findOne({ where: { companyId, phoneNumber: phone } });
      if (!c) c = customerRepo.create({ companyId, phoneNumber: phone } as Partial<Customer>);
      Object.assign(c, {
        fullName: name,
        address: `Toshkent sh., ${place.name}`,
        locationLat: noPin ? null : (place.lat + (i % 4) * 0.006 - 0.009).toFixed(7),
        locationLng: noPin ? null : (place.lng - (i % 3) * 0.006 + 0.006).toFixed(7),
      });
      customers.push(await customerRepo.save(c));
    }
    const noPinCustomer = customers[customers.length - 1];

    // ── 5. Buyurtmalar ───────────────────────────────────────────────
    const services = await ds.getRepository(Service).find({ where: { companyId, isActive: true } });
    if (!services.length) throw new Error('Demo korxonada faol xizmat yo‘q.');
    const svc = (name: string) => services.find((s) => s.name.startsWith(name)) ?? services[0];
    await ds.query(
      `UPDATE order_sequences
          SET last_number = GREATEST(last_number,
                (SELECT COALESCE(MAX(order_number), 0) FROM orders WHERE company_id = $1))
        WHERE company_id = $1`,
      [companyId],
    );
    const numbers = app.get(OrderNumberService);
    const orderRepo = ds.getRepository(Order);
    const itemRepo = ds.getRepository(OrderItem);
    const now = new Date();
    const m = (min: number) => new Date(now.getTime() + min * 60_000);
    const tomorrow = addDays(today, 1);
    const dayEnd = at(today, 23, 30);
    const clamp = (d: Date) => (d.getTime() > dayEnd.getTime() ? dayEnd : d);
    const P = OrderLifecycleStatus;
    let ci = 0;
    const made: string[] = [];

    /** Bitta buyurtma: tur, oraliq, holat, buyumlar (xizmat × miqdor). */
    const order = async (
      label: string,
      leg: 'pickup' | 'delivery' | null,
      window: Win,
      status: OrderLifecycleStatus,
      fields: Partial<Order>,
      items: Array<[string, number]> = [['Gilam', 12]],
      opts: { itemStatus?: OrderLifecycleStatus; noPin?: boolean; rack?: string } = {},
    ) => {
      const orderNumber = await numbers.getNextOrderNumber(companyId);
      const customer = opts.noPin ? noPinCustomer : customers[ci % (customers.length - 1)];
      if (!opts.noPin) ci += 1;
      const w = window && leg ? normalizeTimeWindow(window) : null;
      const lines = items.map(([name, qty]) => ({ service: svc(name), qty }));
      const total = lines
        .reduce((sum, l) => sum + Number(l.service.pricePerUnit) * l.qty, 0)
        .toFixed(2);
      const o = await orderRepo.save(
        orderRepo.create({
          companyId,
          orderNumber,
          customerId: customer.id,
          operatorId: admin.id,
          status,
          orderType: OrderType.STANDARD,
          fulfillmentMode: OrderFulfillmentMode.WORKSHOP,
          pickupMode: OrderLogisticsMode.DRIVER,
          deliveryMode: OrderLogisticsMode.DRIVER,
          subtotalAmount: total,
          totalAmount: total,
          notes: ORDER_NOTE,
          createdAt: m(-6 * 60),
          ...(w && leg ? windowColumns(leg, w) : {}),
          ...fields,
        } as Partial<Order>),
      );
      for (const [k, l] of lines.entries()) {
        await itemRepo.save(
          itemRepo.create({
            companyId,
            orderId: o.id,
            serviceId: l.service.id,
            shortId: numbers.buildShortId(orderNumber, k + 1),
            quantity: l.qty,
            unitPrice: Number(l.service.pricePerUnit).toFixed(2),
            itemStatus: opts.itemStatus ?? status,
            rackNumber: opts.rack ?? null,
            queuedAt: opts.itemStatus === P.QUEUED || status === P.QUEUED ? m(-120) : null,
            packagedAt: opts.rack ? m(-180) : null,
          } as Partial<OrderItem>),
        );
      }
      made.push(`#${orderNumber}  ${label} — ${customer.fullName}`);
    };

    // Navbat: hech kimga berilmagan BUGUNGI olib kelishlar.
    await order('Navbat · olib kelish · bugun, kun davomida', 'pickup', { at: now, kind: 'day' }, P.PENDING, {});
    await order('Navbat · olib kelish · bugun, oraliq (+1–3 soat)', 'pickup', { at: clamp(m(60)), end: clamp(m(180)), kind: 'range' }, P.PENDING, {}, [['Gilam', 18], ['Ko', 2]]);
    await order('Navbat · olib kelish · bugun «… gacha» (+4 soat)', 'pickup', { end: clamp(m(240)), kind: 'until' }, P.PENDING, {});
    await order('Navbat · olib kelish · bugun aniq (+2 soat)', 'pickup', { at: clamp(m(120)), kind: 'exact' }, P.PENDING, {}, [['Divan', 1]]);
    await order('Navbat · olib kelish · SHOSHILINCH', 'pickup', { end: clamp(m(90)), kind: 'until' }, P.PENDING, {
      isUrgent: true,
      urgentReason: 'Mijoz bugun kechqurun ketadi',
      urgentMarkedAt: m(-30),
      urgentMarkedById: admin.id,
    });
    await order('Navbat · olib kelish · TEZKOR', 'pickup', { at: now, kind: 'day' }, P.PENDING, { orderType: OrderType.EXPRESS }, [['Gilam', 8]]);
    await order('Navbat · olib kelish · KECHIKKAN (vaqti o‘tgan)', 'pickup', { at: m(-150), kind: 'exact' }, P.PENDING, {});
    await order('Navbat · olib kelish · xaritada NUQTASIZ', 'pickup', { at: now, kind: 'day' }, P.PENDING, {}, [['Parda', 6]], { noPin: true });
    await order('Navbat · olib kelish · ERTAGA 10:00–13:00', 'pickup', { at: at(tomorrow, 10), end: at(tomorrow, 13), kind: 'range' }, P.PENDING, {});
    await order('Navbat · olib kelish · ERTAGA kun davomida', 'pickup', { at: at(tomorrow, 12), kind: 'day' }, P.PENDING, {});
    await order('Navbat · olib kelish · vaqt kelishilmagan', 'pickup', null, P.PENDING, {});

    // Dispetcher BIRIKTIRGAN olib kelishlar.
    const pinPickup = (u: User) => ({ driverId: u.id, pickupDriverAssignedAt: m(-60), pickupAssignSource: 'manual' });
    await order('Bekzodga biriktirilgan · olib kelish · bugun oraliq', 'pickup', { at: clamp(m(90)), end: clamp(m(210)), kind: 'range' }, P.PENDING, pinPickup(bekzod));
    await order('Bekzodga biriktirilgan · olib kelish · bugun kun davomida', 'pickup', { at: now, kind: 'day' }, P.PENDING, pinPickup(bekzod), [['Gilam', 20]]);
    await order('Bekzodga biriktirilgan · olib kelish · ertaga', 'pickup', { at: at(tomorrow, 11), kind: 'exact' }, P.PENDING, pinPickup(bekzod));
    await order('Sardorga biriktirilgan · olib kelish · bugun «… gacha»', 'pickup', { end: clamp(m(300)), kind: 'until' }, P.PENDING, pinPickup(sardor));

    // Mijozning o'zi olib keladi — haydovchilar navbatida KO'RINMAYDI.
    await order('Mijoz o‘zi olib keladi', null, null, P.PENDING, { pickupMode: OrderLogisticsMode.CUSTOMER });

    // Sex: yuvish navbatida.
    const inWorkshop = { pickedUpAt: m(-24 * 60), intakeLocation: 'A' };
    await order('Sex · yuvish navbatida', null, null, P.QUEUED, inWorkshop, [['Gilam', 14]]);
    await order('Sex · yuvish navbatida · TEZKOR', null, null, P.QUEUED, { ...inWorkshop, orderType: OrderType.EXPRESS }, [['Ko', 3]]);

    // Qadoqlangan — operator yetkazish vaqtini hali KELISHMAGAN.
    const packaged = { pickedUpAt: m(-3 * 24 * 60) };
    await order('Tayyor · qadoqlangan · yetkazish rejalashtirilmagan', null, null, P.PACKAGED, packaged, [['Gilam', 16]], { rack: 'A1' });
    await order('Tayyor · qadoqlangan · rejalashtirilmagan (2 xizmat)', null, null, P.PACKAGED, packaged, [['Gilam', 9], ['Parda', 4]], { rack: 'A2' });
    await order('Tayyor · qadoqlangan · rejalashtirilmagan', null, null, P.PACKAGED, packaged, [['Divan', 1]], { rack: 'B1' });
    await order('Tayyor · mijoz o‘zi olib ketadi', null, null, P.PACKAGED, { ...packaged, deliveryMode: OrderLogisticsMode.CUSTOMER }, [['Ko', 2]], { rack: 'B2' });

    // Rejalashtirilgan, HAYDOVCHISIZ — yetkazish navbatida.
    const scheduled = { pickedUpAt: m(-3 * 24 * 60) };
    await order('Navbat · yetkazish · bugun oraliq (+1–4 soat)', 'delivery', { at: clamp(m(60)), end: clamp(m(240)), kind: 'range' }, P.READY_FOR_DELIVERY, scheduled, [['Gilam', 10]], { rack: 'C1' });
    await order('Navbat · yetkazish · bugun kun davomida', 'delivery', { at: now, kind: 'day' }, P.READY_FOR_DELIVERY, scheduled, [['Gilam', 22]], { rack: 'C2' });
    await order('Navbat · yetkazish · ertaga 09:00–12:00', 'delivery', { at: at(tomorrow, 9), end: at(tomorrow, 12), kind: 'range' }, P.READY_FOR_DELIVERY, scheduled, [['Gilam', 7]], { rack: 'C3' });

    // Rejalashtirilgan va dispetcher BIRIKTIRGAN — gilam hali javonda
    // («Bugungi reys» da «Sex — gilamlarni olish» to'xtashi).
    const pinDelivery = (u: User) => ({
      ...scheduled,
      deliveryDriverId: u.id,
      deliveryDriverAssignedAt: m(-90),
      deliveryAssignSource: 'manual',
    });
    await order('Bekzodga biriktirilgan · yetkazish · bugun «… gacha»', 'delivery', { end: clamp(m(270)), kind: 'until' }, P.READY_FOR_DELIVERY, pinDelivery(bekzod), [['Gilam', 12]], { rack: 'D1' });
    await order('Bekzodga biriktirilgan · yetkazish · bugun kun davomida', 'delivery', { at: now, kind: 'day' }, P.READY_FOR_DELIVERY, pinDelivery(bekzod), [['Ko', 4]], { rack: 'D2' });
    await order('Sardorga biriktirilgan · yetkazish · bugun oraliq', 'delivery', { at: clamp(m(120)), end: clamp(m(300)), kind: 'range' }, P.READY_FOR_DELIVERY, pinDelivery(sardor), [['Gilam', 15]], { rack: 'D3' });

    // Omborda — mijoz keyinroq oladi.
    await order('Omborda · olib berish sanasi kelishilmagan', null, null, P.IN_STORAGE, {
      pickedUpAt: m(-10 * 24 * 60),
      warehouseLocation: 'A',
      storedAt: m(-5 * 24 * 60),
      storageReason: 'Mijoz safarda',
    }, [['Gilam', 11]]);

    // Joyida yuvish — usta tashrifi bugun.
    await order('Joyida yuvish · tashrif +3 soat', null, null, P.PENDING, {
      fulfillmentMode: OrderFulfillmentMode.ON_SITE,
      orderType: null,
      pickupMode: OrderLogisticsMode.CUSTOMER,
      deliveryMode: OrderLogisticsMode.CUSTOMER,
      onSiteScheduledAt: clamp(m(180)),
      promisedAt: clamp(m(180)),
      onSiteWasherId: shoxrux.id,
    } as Partial<Order>, [['Divan', 2]]);

    console.log(
      [
        `✅ «Toza kun»: ${made.length} ta buyurtma (avvalgi ${ids.length} tasi o‘chirildi).`,
        ...made.map((x) => `   ${x}`),
        '   Hech kim hali kelmagan, mashina olinmagan. Taqsimlash usuli: «Tavsiya».',
        '   Kirish: rahbar +998901234567, Bekzod +998901234569, Sardor +998901234580 — parol admin123',
      ].join('\n'),
    );
  } finally {
    await app.close();
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
