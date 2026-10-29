/**
 * Development: Bekzod Ergashev (demo haydovchi) uchun KELISHILGAN VAQT
 * ORALIQLARI bo'yicha buyurtmalar — har vaqt turi (kun davomida, oraliq,
 * «… gacha», aniq vaqt, kelishilmagan) va har tab (Menda, Yo'lda,
 * Mashinada; olib kelish va yetkazish). «Bugungi reys» uchun bugun ikkala
 * turdan manzil bor; safar va reys tanlovi ham noldan boshlanadi.
 *
 * Ishlatish: npm run db:seed-driver-windows
 *
 * FAQAT LOKAL (`NODE_ENV=production` da rad etadi). Bekzodning avvalgi
 * DEMO buyurtmalarini («Demo: logistika» va shu skriptniki) o'chirib
 * qaytadan yozadi; to'lovi bor buyurtmaga TEGMAYDI. Vaqtlar ishga
 * tushirilgan paytga nisbatan («ertaga» — Toshkent bo'yicha keyingi kun).
 * Oraliqlar serverning o'z qoidasi bilan yoziladi (`normalizeTimeWindow`),
 * ya'ni ekrandagi forma saqlaganidek.
 */
import { NestFactory } from '@nestjs/core';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module';
import {
  OrderLifecycleStatus,
  OrderType,
  UserRole,
} from '../src/common/enums';
import { addDays, workDateOf } from '../src/common/settings/attendance-rules';
import { OrderNumberService } from '../src/common/services/order-number.service';
import {
  normalizeTimeWindow,
  windowColumns,
} from '../src/common/utils/time-window.util';
import { Customer } from '../src/entities/customer.entity';
import { Order } from '../src/entities/order.entity';
import { OrderItem } from '../src/entities/order-item.entity';
import { Service } from '../src/entities/service.entity';
import { User } from '../src/entities/user.entity';
import { PLACES } from './demo-logistics-fixtures';

const DEMO_ADMIN_PHONE = '+998901234567';
const BEKZOD_PHONE = '+998901234569';
/** Shu skript yaratgan buyurtmalar belgisi — qayta ishga tushganda o'chiriladi. */
const ORDER_NOTE = 'Demo: vaqt oralig‘i';
/** Avvalgi logistika demo'si — Bekzodga biriktirilganlari ham tozalanadi. */
const OLD_DEMO_NOTE = 'Demo: logistika';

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
];

/** Toshkent vaqti: kun + soat:daqiqa. */
const at = (day: string, hh: number, mm = 0) =>
  new Date(`${day}T${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}:00+05:00`);

async function main() {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Bu skript faqat lokal uchun — production bazaga yozmaydi.');
  }
  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: ['error', 'warn'],
  });
  try {
    const ds = app.get(DataSource);
    const admin = await ds.getRepository(User).findOne({
      where: { phone: DEMO_ADMIN_PHONE, role: UserRole.COMPANY_ADMIN },
    });
    if (!admin?.companyId) throw new Error('Demo korxona topilmadi.');
    const companyId = admin.companyId;
    const bekzod = await ds.getRepository(User).findOne({
      where: { companyId, phone: BEKZOD_PHONE },
    });
    if (!bekzod) throw new Error('Bekzod topilmadi — avval npm run db:seed-logistics.');

    // ── 1. Tozalash: Bekzodning DEMO buyurtmalari (to'lovsiz) ─────────
    const old: { id: string }[] = await ds.query(
      `SELECT o.id FROM orders o
        WHERE o.company_id = $1
          AND (o.driver_id = $2 OR o.delivery_driver_id = $2)
          AND (o.notes IN ($3, $4)
               OR EXISTS (SELECT 1 FROM customers c
                           WHERE c.id = o.customer_id AND c.full_name LIKE 'Sinov ·%'))
          AND NOT EXISTS (SELECT 1 FROM payments p WHERE p.order_id = o.id)`,
      [companyId, bekzod.id, ORDER_NOTE, OLD_DEMO_NOTE],
    );
    const ids = old.map((o) => o.id);
    if (ids.length) {
      // Buyurtma va buyumga bog'langan HAMMA jadval sxemadan topiladi —
      // ro'yxatni qo'lda yozsak yangi jadval qo'shilganda FK xatosi chiqardi.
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
      await ds.query(`DELETE FROM order_items WHERE order_id = ANY($1::uuid[])`, [ids]);
      await ds.query(`DELETE FROM orders WHERE id = ANY($1::uuid[])`, [ids]);
    }

    // Safar, to'xtashlar va «Bugungi reys» tanlovi ham noldan — sinov
    // yangi kundek boshlansin (aks holda eski «Sexga qaytyapsiz» qolardi).
    await ds.query(`DELETE FROM driver_trip_pauses WHERE driver_id = $1`, [bekzod.id]);
    await ds.query(`DELETE FROM driver_trips WHERE driver_id = $1`, [bekzod.id]);
    await ds.query(`UPDATE users SET driver_route = NULL WHERE id = $1`, [bekzod.id]);

    // ── 2. Mijozlar (oxirgisi — xaritada nuqtasiz) ───────────────────
    const customerRepo = ds.getRepository(Customer);
    const customers: Customer[] = [];
    for (const [i, name] of CUSTOMERS.entries()) {
      const phone = `+99899910${String(i).padStart(4, '0')}`;
      const place = PLACES[i % PLACES.length];
      const noPin = i === CUSTOMERS.length - 1;
      let c = await customerRepo.findOne({ where: { companyId, phoneNumber: phone } });
      if (!c) c = customerRepo.create({ companyId, phoneNumber: phone } as Partial<Customer>);
      Object.assign(c, {
        fullName: name,
        address: `Toshkent sh., ${place.name}`,
        locationLat: noPin ? null : (place.lat + (i % 3) * 0.004).toFixed(7),
        locationLng: noPin ? null : (place.lng - (i % 2) * 0.004).toFixed(7),
      });
      customers.push(await customerRepo.save(c));
    }

    // ── 3. Buyurtmalar ────────────────────────────────────────────────
    const service = await ds.getRepository(Service).findOne({ where: { companyId, isActive: true } });
    if (!service) throw new Error('Demo korxonada faol xizmat yo‘q.');
    // Hisoblagich raqamni chetlab yozgan eski sinov skriptlaridan orqada
    // qolgan bo'lishi mumkin — yangi raqam band raqamga tushmasin (faqat
    // oldinga suriladi; ilovaning o'zida ham shu xato chiqardi).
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
    const tomorrow = addDays(workDateOf(now), 1);
    const price = Number(service.pricePerUnit);
    const P = OrderLifecycleStatus;
    let ci = 0;
    const made: string[] = [];

    const order = async (
      label: string,
      leg: 'pickup' | 'delivery',
      window: { at?: Date; end?: Date; kind?: 'exact' | 'range' | 'until' | 'day' } | null,
      status: OrderLifecycleStatus,
      fields: Partial<Order>,
      itemStatus: OrderLifecycleStatus = status,
      noPin = false,
    ) => {
      const orderNumber = await numbers.getNextOrderNumber(companyId);
      // Nuqtasiz mijoz (oxirgisi) faqat ATAYLAB tanlanganda.
      const customer = noPin ? customers[customers.length - 1] : customers[ci % (customers.length - 1)];
      if (!noPin) ci += 1;
      const total = (price * (4 + (ci % 4) * 3)).toFixed(2);
      const w = window ? normalizeTimeWindow(window) : null;
      const o = await orderRepo.save(
        orderRepo.create({
          companyId,
          orderNumber,
          customerId: customer.id,
          status,
          orderType: OrderType.STANDARD,
          subtotalAmount: total,
          totalAmount: total,
          notes: ORDER_NOTE,
          createdAt: m(-12 * 60),
          ...(w ? windowColumns(leg, w) : {}),
          ...fields,
        } as Partial<Order>),
      );
      await itemRepo.save(
        itemRepo.create({
          companyId,
          orderId: o.id,
          serviceId: service.id,
          shortId: numbers.buildShortId(orderNumber, 1),
          quantity: 1,
          unitPrice: price.toFixed(2),
          itemStatus,
        } as Partial<OrderItem>),
      );
      made.push(`#${orderNumber}  ${label} — ${customer.fullName}`);
    };
    const mine = { driverId: bekzod.id, pickupDriverAssignedAt: m(-90) };

    // Olib kelish → «Menga biriktirilgan»: KUN bo'limlari va har vaqt turi.
    // Bugungi oraliqlar hozirga nisbatan, lekin BUGUN ichida qisiladi —
    // yarim tunga yaqin ishga tushsa ham ertangi kunga o'tib ketmasin.
    const today = workDateOf(now);
    const dayEnd = at(today, 23, 59);
    const clamp = (d: Date) => (d.getTime() > dayEnd.getTime() ? dayEnd : d);
    const rangeStart = clamp(m(60)) < dayEnd ? clamp(m(60)) : at(today, 23, 0);
    // Bugungi reys
    await order('BUGUN · aniq vaqt O‘TIB KETGAN (kechikkan)', 'pickup', { at: m(-90), kind: 'exact' }, P.PENDING, mine);
    await order('BUGUN · kun davomida', 'pickup', { at: now, kind: 'day' }, P.PENDING, mine);
    await order('BUGUN · oraliq', 'pickup', { at: rangeStart, end: clamp(new Date(rangeStart.getTime() + 2 * 3600_000)), kind: 'range' }, P.PENDING, mine);
    await order('BUGUN · «… gacha»', 'pickup', { end: clamp(m(240)), kind: 'until' }, P.PENDING, mine);
    // Ertaga
    await order('ERTAGA · oraliq 10:00–13:00, SHOSHILINCH', 'pickup', { at: at(tomorrow, 10), end: at(tomorrow, 13), kind: 'range' }, P.PENDING, {
      ...mine,
      isUrgent: true,
      urgentReason: 'Mijoz ertaga tushda ketadi',
      urgentMarkedAt: m(-60),
    });
    await order('ERTAGA · aniq 15:30, TEZKOR', 'pickup', { at: at(tomorrow, 15, 30), kind: 'exact' }, P.PENDING, {
      ...mine,
      orderType: OrderType.EXPRESS,
    });
    await order('ERTAGA · 12:00 gacha', 'pickup', { end: at(tomorrow, 12), kind: 'until' }, P.PENDING, mine);
    await order('ERTAGA · kun davomida, XARITADA NUQTA YO‘Q', 'pickup', { at: at(tomorrow, 12), kind: 'day' }, P.PENDING, mine, P.PENDING, true);
    // Keyinroq va vaqtsiz
    const later = addDays(today, 3);
    await order('KEYINROQ · oraliq 10:00–13:00', 'pickup', { at: at(later, 10), end: at(later, 13), kind: 'range' }, P.PENDING, mine);
    await order('VAQT KELISHILMAGAN', 'pickup', null, P.PENDING, mine);

    // Olib kelish → «Yo'lda» (bir vaqtda bitta) va «Mashinada».
    await order('olib kelish · YO‘LDA, 45 daqiqa ichida («… gacha»)', 'pickup', { end: m(45), kind: 'until' }, P.IN_TRANSIT, {
      ...mine,
      pickupEnRouteAt: m(-15),
    });
    await order('olib kelish · MASHINADA (aniq vaqtda olingan)', 'pickup', { at: m(-150), kind: 'exact' }, P.IN_TRANSIT, {
      ...mine,
      pickupEnRouteAt: m(-170),
      pickupInVanAt: m(-140),
    });

    // Yetkazish → «Menga biriktirilgan» (hali sexda) va «Mashinada».
    const ready = {
      deliveryDriverId: bekzod.id,
      deliveryDriverAssignedAt: m(-120),
      pickedUpAt: m(-3 * 24 * 60),
    };
    await order('yetkazish · kun davomida (ertaga)', 'delivery', { at: at(tomorrow, 12), kind: 'day' }, P.READY_FOR_DELIVERY, ready);
    await order('yetkazish · 18:00 gacha (ertaga)', 'delivery', { end: at(tomorrow, 18), kind: 'until' }, P.READY_FOR_DELIVERY, ready);
    // Bugun yetkaziladi, lekin gilam hali SEXDA («Menda») — «Bugungi reys» da
    // «Sex — gilamlarni olish» to'xtashidan keyin turadi.
    await order('yetkazish · SEXDA (Menda), BUGUN oraliq', 'delivery', { at: rangeStart, end: clamp(new Date(rangeStart.getTime() + 3 * 3600_000)), kind: 'range' }, P.READY_FOR_DELIVERY, ready);
    await order('yetkazish · SEXDA (Menda), BUGUN kun davomida', 'delivery', { at: now, kind: 'day' }, P.READY_FOR_DELIVERY, ready);
    const released = { ...ready, workshopReleasedAt: m(-25), workshopDispatchStaffAt: m(-25), workshopDispatchDriverAt: m(-25) };
    await order('yetkazish · MASHINADA, BUGUN «… gacha»', 'delivery', { end: clamp(m(120)), kind: 'until' }, P.READY_FOR_DELIVERY, released);
    await order('yetkazish · MASHINADA, BUGUN aniq', 'delivery', { at: clamp(m(80)), kind: 'exact' }, P.READY_FOR_DELIVERY, released);
    await order('yetkazish · MASHINADA, BUGUN kun davomida', 'delivery', { at: now, kind: 'day' }, P.READY_FOR_DELIVERY, released);
    await order('yetkazish · MASHINADA, ERTAGA oraliq 09:00–11:00', 'delivery', { at: at(tomorrow, 9), end: at(tomorrow, 11), kind: 'range' }, P.READY_FOR_DELIVERY, released);
    await order('yetkazish · MASHINADA, ERTAGA aniq 11:30', 'delivery', { at: at(tomorrow, 11, 30), kind: 'exact' }, P.READY_FOR_DELIVERY, released);

    console.log(
      [
        `✅ Bekzod uchun ${made.length} ta buyurtma yozildi (avvalgi ${ids.length} tasi tozalandi):`,
        ...made.map((x) => `   ${x}`),
        `   Kirish: ${BEKZOD_PHONE} / admin123`,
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
