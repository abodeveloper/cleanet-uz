/**
 * Development: demo korxonaga LOGISTIKA, MASHINALAR va TRACKER ma'lumoti.
 *
 * Ishlatish: npm run db:seed-logistics
 * Jonli harakat uchun keyin: npm run tracker:simulate
 *
 * FAQAT LOKAL. `NODE_ENV=production` da rad etadi. Demo korxonani
 * (`+998901234567` rahbari) `is_demo` deb belgilaydi.
 *
 * Bazani TOZALAMAYDI — faqat o'zi yaratganini (belgisi bo'yicha) o'chirib
 * qaytadan yozadi. Hamma vaqt ishga tushirilgan PAYTGA nisbatan: istalgan
 * kuni ishga tushirsangiz «bugun» bo'ladi.
 *
 * Nimani ko'rsatadi:
 *  Logistika taxtasi —
 *   - Bekzod (davomatda kelgan, «Damas»): mijozga ketyapti (muddati o'tgan),
 *     yetkazish 2,5 soatdan beri mashinada (tiqilgan), keyingi olib kelish;
 *     bugun 4 ta bajargan.
 *   - Sardor (davomatda kelgan, «Labo»): bo'sh, bugun 1 ta bajargan.
 *   - Javohir (davomatda belgilamagan, lekin bugun ishlagan): sexga
 *     topshirgan, 50 daqiqadan beri qabul kutmoqda; telefon signali 35
 *     daqiqadan beri yo'q.
 *   - Aziz (bugun ishda emas): unda tayinlangan olib kelish qolgan.
 *   - Rustam (kelgan va ketgan), Ulug'bek (ishda emas, bo'sh).
 *   - Navbat: muddati o'tgan shoshilinch olib kelish, bugungi olib kelish,
 *     tezkor va oddiy yetkazish. Mijoz o'zi olib keladigan / o'zi oladigan
 *     buyurtmalar ham bor — ular navbatda KO'RINMASLIGI kerak.
 *  Mashinalar — uch mashina, oxirgi 14 kunlik GPS yo'li (to'xtashlar,
 *   salt turish), tezlik oshishi, ish vaqtidan tashqari harakat, quvvat
 *   uzilishi; «Cobalt» trackeri oflayn. Oylik hisobot kunlari HAQIQIY
 *   yig'ish kodi (`VehicleReportService.materializeDay`) bilan hisoblanadi.
 */
import { NestFactory } from '@nestjs/core';
import { DataSource, In, IsNull } from 'typeorm';
import { AppModule } from '../src/app.module';
import {
  OrderActivityType,
  OrderIntakeReason,
  OrderLifecycleStatus,
  OrderLogisticsMode,
  OrderType,
  UserRole,
} from '../src/common/enums';
import { addDays, workDateOf } from '../src/common/settings/attendance-rules';
import { OrderNumberService } from '../src/common/services/order-number.service';
import { AuthService } from '../src/modules/auth/auth.service';
import { VehicleReportService } from '../src/modules/driver-tracking/vehicle-report.service';
import { Company } from '../src/entities/company.entity';
import { Customer } from '../src/entities/customer.entity';
import { Order } from '../src/entities/order.entity';
import { OrderItem } from '../src/entities/order-item.entity';
import { Service } from '../src/entities/service.entity';
import { User } from '../src/entities/user.entity';
import { Vehicle } from '../src/entities/vehicle.entity';
import { VehicleTracker } from '../src/entities/vehicle-tracker.entity';
import { VehicleAssignment } from '../src/entities/vehicle-assignment.entity';
import { VehicleLocationPoint } from '../src/entities/vehicle-location-point.entity';
import { VehicleEvent } from '../src/entities/vehicle-event.entity';
import { DriverLocationPoint } from '../src/entities/driver-location-point.entity';
import { DEMO_VEHICLES, PLACES } from './demo-logistics-fixtures';

const DEMO_ADMIN_PHONE = '+998901234567';
const MARK = 'demo-logistics';
const ORDER_NOTE = 'Demo: logistika';
const DAYS_BACK = 14;

const DRIVERS = {
  bekzod: { phone: '+998901234569', name: 'Bekzod Ergashev' },
  sardor: { phone: '+998901234580', name: 'Sardor Nematov' },
  javohir: { phone: '+998901234590', name: 'Javohir Rahmonov' },
  aziz: { phone: '+998901234591', name: 'Aziz Qodirov' },
  rustam: { phone: '+998901234592', name: 'Rustam Saidov' },
  ulugbek: { phone: '+998901234593', name: "Ulug'bek Hamidov" },
} as const;

const CUSTOMER_NAMES = [
  'Dilnoza Karimova',
  'Jasur Aliyev',
  'Malika Tosheva',
  'Otabek Yusupov',
  'Nodira Rahimova',
  'Sherzod Komilov',
  'Gulnora Ismoilova',
  'Farrux Mirzayev',
  'Kamola Nazarova',
  'Ravshan Ergashev',
];

/** Barqaror «tasodif» — qayta ishga tushganda yo'llar o'zgarmasin. */
function rng(seed: string) {
  let h = 2166136261;
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h ^= h >>> 16) >>> 0) / 4294967296;
  };
}

/** Toshkent vaqti: kun + soat:daqiqa. */
const at = (day: string, hh: number, mm = 0) =>
  new Date(`${day}T${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}:00+05:00`);

type Fix = { lat: number; lng: number; speed: number; ignition: boolean; at: Date };

/**
 * Bir kunlik yo'l: sexdan chiqib mijozlar orasida yuradi, har bekatda
 * to'xtaydi (ba'zida dvigatel yoniq — salt turish), oxirida sexga qaytadi.
 * Yurganda har daqiqada, turganda har 5 daqiqada nuqta — tracker shunday
 * yuboradi. Tezlik m/s.
 */
function dayTrack(
  seed: string,
  home: { lat: number; lng: number },
  from: Date,
  to: Date,
  opts: { speeding?: boolean } = {},
): Fix[] {
  const r = rng(seed);
  const fixes: Fix[] = [];
  let t = from.getTime();
  const end = to.getTime();
  let pos = { ...home };
  let legs = 0;
  while (t < end) {
    const back = end - t < 50 * 60_000;
    const target = back ? home : PLACES[Math.floor(r() * PLACES.length)];
    // Ko'cha egri bo'lsin: yo'lning o'rtasida biroz chetga burilish.
    const mid = {
      lat: (pos.lat + target.lat) / 2 + (r() - 0.5) * 0.01,
      lng: (pos.lng + target.lng) / 2 + (r() - 0.5) * 0.01,
    };
    const kmh = opts.speeding && legs === 2 ? 92 : 28 + r() * 30;
    for (const [a, b] of [
      [pos, mid],
      [mid, target],
    ] as const) {
      const km = Math.hypot((b.lat - a.lat) * 111, (b.lng - a.lng) * 83.5);
      const steps = Math.max(1, Math.round((km / kmh) * 60));
      for (let i = 1; i <= steps && t < end; i += 1) {
        const f = i / steps;
        fixes.push({
          lat: a.lat + (b.lat - a.lat) * f,
          lng: a.lng + (b.lng - a.lng) * f,
          speed: (kmh / 3.6) * (0.75 + r() * 0.5),
          ignition: true,
          at: new Date(t),
        });
        t += 60_000;
      }
    }
    pos = { lat: target.lat, lng: target.lng };
    legs += 1;
    if (back) break;
    // Bekat: 10–35 daqiqa; har uchinchisida dvigatel yoniq qoladi.
    const stop = (10 + Math.floor(r() * 25)) * 60_000;
    const idle = r() < 0.33;
    for (let s = 0; s < stop && t < end; s += 5 * 60_000) {
      fixes.push({ ...pos, speed: 0, ignition: idle, at: new Date(t) });
      t += 5 * 60_000;
    }
  }
  return fixes;
}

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
    if (!admin?.companyId) {
      throw new Error('Demo korxona topilmadi — avval asosiy seed ishga tushiring.');
    }
    const companyId = admin.companyId;
    const company = await ds.getRepository(Company).findOneByOrFail({ id: companyId });
    await ds.getRepository(Company).update({ id: companyId }, { isDemo: true });
    const home = company.attendanceRules?.location ?? { lat: 41.3054, lng: 69.2833 };
    const now = new Date();
    const today = workDateOf(now);
    const m = (minutes: number) => new Date(now.getTime() + minutes * 60_000);
    // Bugungi ish boshi: 08:30 yoki (erta tongda ishga tushsa) 6 soat oldin.
    const dayStart = new Date(Math.min(at(today, 8, 30).getTime(), m(-360).getTime()));

    // ── 1. Haydovchilar ────────────────────────────────────────────
    const userRepo = ds.getRepository(User);
    const passwordHash = await app.get(AuthService).hashPassword('admin123');
    const U: Record<keyof typeof DRIVERS, User> = {} as never;
    for (const [key, d] of Object.entries(DRIVERS) as [keyof typeof DRIVERS, (typeof DRIVERS)[keyof typeof DRIVERS]][]) {
      let u = await userRepo.findOne({ where: { phone: d.phone } });
      if (!u) {
        u = await userRepo.save(
          userRepo.create({
            companyId,
            fullName: d.name,
            phone: d.phone,
            passwordHash,
            role: UserRole.DRIVER,
            isActive: true,
          }),
        );
      }
      U[key] = u;
    }
    const driverIds = Object.values(U).map((u) => u.id);

    // ── 2. Avvalgi ishga tushirish izlari ──────────────────────────
    const oldOrders: { id: string }[] = await ds.query(
      `SELECT id FROM orders WHERE company_id = $1 AND notes = $2`,
      [companyId, ORDER_NOTE],
    );
    const oldIds = oldOrders.map((o) => o.id);
    if (oldIds.length) {
      for (const table of ['order_item_work_logs', 'order_activity_logs', 'order_items']) {
        await ds.query(`DELETE FROM ${table} WHERE order_id = ANY($1::uuid[])`, [oldIds]);
      }
      await ds.query(`DELETE FROM orders WHERE id = ANY($1::uuid[])`, [oldIds]);
    }
    const vehicleRepo = ds.getRepository(Vehicle);
    const oldVehicles = await vehicleRepo.find({
      where: { companyId, plateNumber: In(DEMO_VEHICLES.map((v) => v.plate)) },
    });
    const oldVehicleIds = oldVehicles.map((v) => v.id);
    if (oldVehicleIds.length) {
      for (const table of [
        'vehicle_location_points',
        'vehicle_events',
        'vehicle_day_stats',
        'vehicle_assignments',
        'vehicle_trackers',
      ]) {
        await ds.query(`DELETE FROM ${table} WHERE vehicle_id = ANY($1::uuid[])`, [oldVehicleIds]);
      }
    }
    await ds.query(
      `DELETE FROM driver_location_points WHERE company_id = $1 AND user_id = ANY($2::uuid[])`,
      [companyId, driverIds],
    );
    // Haydovchining boshqa mashinadagi ochiq navbati — bitta odamda bitta.
    await ds.query(
      `UPDATE vehicle_assignments SET ended_at = now()
        WHERE company_id = $1 AND driver_id = ANY($2::uuid[]) AND ended_at IS NULL`,
      [companyId, driverIds],
    );
    // Bugungi davomat — ssenariy aniq bo'lsin (boshqa seed ham yozgan bo'lishi mumkin).
    const todayRecs: { id: string }[] = await ds.query(
      `SELECT id FROM attendance_records WHERE company_id = $1 AND work_date = $2 AND user_id = ANY($3::uuid[])`,
      [companyId, today, driverIds],
    );
    if (todayRecs.length) {
      const ids = todayRecs.map((r) => r.id);
      await ds.query(`DELETE FROM attendance_events WHERE record_id = ANY($1::uuid[])`, [ids]);
      await ds.query(`DELETE FROM attendance_records WHERE id = ANY($1::uuid[])`, [ids]);
    }

    // ── 3. Mijozlar (joyi bilan) ───────────────────────────────────
    const customerRepo = ds.getRepository(Customer);
    const customers: Customer[] = [];
    for (const [i, name] of CUSTOMER_NAMES.entries()) {
      const phone = `+99899900${String(i).padStart(4, '0')}`;
      const place = PLACES[i % PLACES.length];
      let c = await customerRepo.findOne({ where: { companyId, phoneNumber: phone } });
      if (!c) {
        c = customerRepo.create({ companyId, phoneNumber: phone, fullName: name } as Partial<Customer>);
      }
      Object.assign(c, {
        fullName: name,
        address: `Toshkent sh., ${place.name}`,
        locationLat: place.lat.toFixed(7),
        locationLng: place.lng.toFixed(7),
      });
      customers.push(await customerRepo.save(c));
    }

    // ── 4. Mashinalar va trackerlar ────────────────────────────────
    const vehicles: Vehicle[] = [];
    for (const def of DEMO_VEHICLES) {
      let v = oldVehicles.find((x) => x.plateNumber === def.plate);
      if (!v) v = vehicleRepo.create({ companyId, name: def.name, plateNumber: def.plate });
      Object.assign(v, {
        archivedAt: null,
        lastLat: null,
        lastLng: null,
        lastSpeed: null,
        lastCourse: null,
        lastIgnition: null,
        lastFixAt: null,
      });
      v = await vehicleRepo.save(v);
      // Bitta qurilma platformada bitta ochiq o'rnatish — boshqa joyda qolgan bo'lsa yechamiz.
      await ds.query(
        `UPDATE vehicle_trackers SET removed_at = now() WHERE unique_id = $1 AND removed_at IS NULL`,
        [def.tracker],
      );
      await ds.getRepository(VehicleTracker).save(
        ds.getRepository(VehicleTracker).create({
          companyId,
          vehicleId: v.id,
          uniqueId: def.tracker,
          simPhone: def.sim,
          installedAt: at(addDays(today, -DAYS_BACK - 1), 9),
        }),
      );
      vehicles.push(v);
    }
    const [damas, labo, cobalt] = vehicles;

    // ── 5. O'tgan kunlar: navbatlar va GPS yo'li ───────────────────
    const pointRepo = ds.getRepository(VehicleLocationPoint);
    const eventRepo = ds.getRepository(VehicleEvent);
    const assignRepo = ds.getRepository(VehicleAssignment);
    const savePoints = async (vehicleId: string, fixes: Fix[]) => {
      for (let i = 0; i < fixes.length; i += 500) {
        await pointRepo.insert(
          fixes.slice(i, i + 500).map((f) => ({
            companyId,
            vehicleId,
            lat: f.lat,
            lng: f.lng,
            speed: Math.round(f.speed * 10) / 10,
            course: null,
            ignition: f.ignition,
            recordedAt: f.at,
          })),
        );
      }
    };
    const shift = (vehicleId: string, driverId: string, from: Date, to: Date | null) =>
      assignRepo.save(
        assignRepo.create({ companyId, vehicleId, driverId, startedAt: from, endedAt: to } as Partial<VehicleAssignment>),
      );

    for (let back = DAYS_BACK; back >= 1; back -= 1) {
      const day = addDays(today, -back);
      const weekday = new Date(`${day}T12:00:00+05:00`).getUTCDay();
      if (weekday === 0) continue; // yakshanba — dam olish
      const plan: [Vehicle, User, number, number][] = [
        [damas, U.bekzod, 8, 18],
        [labo, U.sardor, 9, 17],
        [cobalt, back % 5 === 0 ? U.javohir : U.rustam, 8, 16],
      ];
      for (const [v, driver, h1, h2] of plan) {
        const from = at(day, h1, 15);
        const to = at(day, h2, 30);
        // Bir kuni Cobalt navbatsiz 40 daqiqa yurgan — hisobotda «belgilanmagan km».
        const unassigned = v === cobalt && back === 3;
        await shift(v.id, driver.id, unassigned ? at(day, h1, 55) : from, to);
        await savePoints(v.id, dayTrack(`${v.plateNumber}:${day}`, home, from, to, { speeding: v === damas && back % 4 === 0 }));
        if (v === damas && back % 4 === 0) {
          await eventRepo.insert({ companyId, vehicleId: v.id, kind: 'overspeed', occurredAt: at(day, 10, 40), lat: 41.31, lng: 69.27, speed: 25.6 });
        }
      }
    }
    // Kecha kechqurun: Cobalt ish vaqtidan tashqari yurgan va quvvati uzilgan.
    const yesterday = addDays(today, -1);
    await savePoints(cobalt.id, dayTrack(`${cobalt.plateNumber}:night`, home, at(yesterday, 21, 20), at(yesterday, 22, 10)));
    await eventRepo.insert([
      { companyId, vehicleId: cobalt.id, kind: 'afterHours', occurredAt: at(yesterday, 21, 25), lat: home.lat, lng: home.lng, speed: 9 },
      { companyId, vehicleId: cobalt.id, kind: 'powerCut', occurredAt: at(yesterday, 22, 15), lat: home.lat, lng: home.lng, speed: 0 },
    ]);

    // ── 6. Bugun: navbatlar, yo'l, oxirgi joy ──────────────────────
    await shift(damas.id, U.bekzod.id, dayStart, null);
    await shift(labo.id, U.sardor.id, new Date(dayStart.getTime() + 15 * 60_000), null);
    await shift(cobalt.id, U.rustam.id, dayStart, m(-60));
    const todayTracks: [Vehicle, Fix[]][] = [
      [damas, dayTrack(`${damas.plateNumber}:${today}`, home, dayStart, now, { speeding: true })],
      [labo, dayTrack(`${labo.plateNumber}:${today}`, home, new Date(dayStart.getTime() + 15 * 60_000), m(-40))],
      [cobalt, dayTrack(`${cobalt.plateNumber}:${today}`, home, dayStart, m(-65))],
    ];
    // Labo sexda turibdi (haydovchi bo'sh): oxirgi 40 daqiqa joyida.
    todayTracks[1][1].push(
      ...[-35, -25, -15, -5].map((min) => ({ ...home, speed: 0, ignition: false, at: m(min) })),
    );
    for (const [v, fixes] of todayTracks) {
      await savePoints(v.id, fixes);
      const last = fixes.at(-1);
      if (last) {
        await vehicleRepo.update(
          { id: v.id },
          { lastLat: last.lat, lastLng: last.lng, lastSpeed: last.speed, lastIgnition: last.ignition, lastFixAt: last.at },
        );
        await ds.query(
          `UPDATE vehicle_trackers SET last_message_at = $2, battery_level = $3 WHERE vehicle_id = $1 AND removed_at IS NULL`,
          [v.id, last.at, v === cobalt ? 41 : 96],
        );
      }
    }
    // Cobalt trackeri oflayn (Rustam ketgandan keyin jim).
    await ds.query(
      `UPDATE vehicle_trackers SET offline_since = $2 WHERE vehicle_id = $1 AND removed_at IS NULL`,
      [cobalt.id, m(-55)],
    );
    const speeding = todayTracks[0][1].find((f) => f.speed > 23);
    if (speeding) {
      await eventRepo.insert({ companyId, vehicleId: damas.id, kind: 'overspeed', occurredAt: speeding.at, lat: speeding.lat, lng: speeding.lng, speed: speeding.speed });
    }

    // Javohir mashinasiz — joyi telefondan, 35 daqiqadan beri jim.
    const phoneFixes = dayTrack(`phone:${today}`, home, m(-180), m(-35));
    await ds.getRepository(DriverLocationPoint).insert(
      phoneFixes.map((f) => ({ companyId, userId: U.javohir.id, lat: f.lat, lng: f.lng, accuracy: 12, speed: f.speed, recordedAt: f.at })),
    );

    // ── 7. Bugungi davomat ─────────────────────────────────────────
    const attendance = (u: User, inAt: Date, outAt: Date | null) =>
      ds.query(
        `INSERT INTO attendance_records
           (company_id, user_id, work_date, check_in_at, check_out_at,
            check_in_source, check_out_source, check_in_meta)
         VALUES ($1, $2, $3, $4, $5, 'phone', $6, $7)`,
        [companyId, u.id, today, inAt, outAt, outAt ? 'phone' : null, JSON.stringify({ seed: MARK })],
      );
    await attendance(U.bekzod, new Date(dayStart.getTime() - 20 * 60_000), null);
    await attendance(U.sardor, new Date(dayStart.getTime() - 10 * 60_000), null);
    await attendance(U.rustam, new Date(dayStart.getTime() - 30 * 60_000), m(-60));

    // ── 8. Buyurtmalar — taxtaning har holati ──────────────────────
    const service = await ds.getRepository(Service).findOne({ where: { companyId, isActive: true } });
    if (!service) throw new Error('Demo korxonada faol xizmat yo‘q — avval asosiy seed.');
    const orderNumbers = app.get(OrderNumberService);
    const orderRepo = ds.getRepository(Order);
    const itemRepo = ds.getRepository(OrderItem);
    let ci = 0;
    const price = Number(service.pricePerUnit);

    const order = async (
      status: OrderLifecycleStatus,
      fields: Partial<Order>,
      itemStatus: OrderLifecycleStatus = status,
    ) => {
      const orderNumber = await orderNumbers.getNextOrderNumber(companyId);
      const customer = customers[ci % customers.length];
      ci += 1;
      const total = (price * (6 + (ci % 5) * 2)).toFixed(2);
      const o = await orderRepo.save(
        orderRepo.create({
          companyId,
          orderNumber,
          customerId: customer.id,
          status,
          subtotalAmount: total,
          totalAmount: total,
          notes: ORDER_NOTE,
          createdAt: m(-24 * 60),
          ...fields,
        } as Partial<Order>),
      );
      await itemRepo.save(
        itemRepo.create({
          companyId,
          orderId: o.id,
          serviceId: service.id,
          shortId: orderNumbers.buildShortId(orderNumber, 1),
          quantity: 1,
          unitPrice: Number(service.pricePerUnit).toFixed(2),
          itemStatus,
        } as Partial<OrderItem>),
      );
      return o;
    };
    const P = OrderLifecycleStatus;

    // Navbat (haydovchisiz)
    await order(P.PENDING, { pickupScheduledAt: m(-95), isUrgent: true, urgentReason: 'Mijoz bugun ketyapti' });
    await order(P.PENDING, { pickupScheduledAt: m(300) });
    await order(P.READY_FOR_DELIVERY, { deliveryScheduledAt: m(26 * 60), orderType: OrderType.EXPRESS, pickedUpAt: m(-2 * 24 * 60) });
    await order(P.READY_FOR_DELIVERY, { promisedAt: m(240), pickedUpAt: m(-3 * 24 * 60) });
    // Mijozning o'zi — navbatda KO'RINMASLIGI kerak.
    await order(P.PENDING, { pickupMode: OrderLogisticsMode.CUSTOMER });
    await order(P.READY_FOR_DELIVERY, { deliveryMode: OrderLogisticsMode.CUSTOMER, pickedUpAt: m(-2 * 24 * 60) });

    // Bekzod: yo'lda (muddati o'tgan), mashinada tiqilgan yetkazish, keyingi olib kelish
    await order(P.IN_TRANSIT, {
      driverId: U.bekzod.id,
      pickupScheduledAt: m(-30),
      pickupDriverAssignedAt: m(-120),
      pickupEnRouteAt: m(-25),
    });
    await order(P.READY_FOR_DELIVERY, {
      deliveryDriverId: U.bekzod.id,
      deliveryDriverAssignedAt: m(-200),
      workshopReleasedAt: m(-150),
      deliveryScheduledAt: m(180),
      pickedUpAt: m(-3 * 24 * 60),
    });
    await order(P.PENDING, {
      driverId: U.bekzod.id,
      pickupScheduledAt: m(200),
      pickupDriverAssignedAt: m(-60),
    });

    // Javohir: sexga topshirgan, qabul kutilmoqda; bugungi amali jurnalda.
    const handed = await order(P.PENDING_INTAKE, {
      driverId: U.javohir.id,
      intakeReason: OrderIntakeReason.PICKUP,
      pickupScheduledAt: m(-120),
      pickupDriverAssignedAt: m(-200),
      pickupEnRouteAt: m(-140),
      pickupInVanAt: m(-90),
      pickedUpAt: m(-50),
    });
    await ds.query(
      `INSERT INTO order_activity_logs
         (company_id, order_id, activity_type, performed_by_id, performed_by_role, metadata, created_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, $6,
               $7::timestamptz AT TIME ZONE current_setting('TimeZone'),
               $7::timestamptz AT TIME ZONE current_setting('TimeZone'))`,
      [companyId, handed.id, OrderActivityType.ORDER_STATUS_CHANGED, U.javohir.id, UserRole.DRIVER, JSON.stringify({ seed: MARK }), m(-50).toISOString()],
    );

    // Aziz bugun ishda emas — unda tayinlangan olib kelish qolgan.
    await order(P.PENDING, { driverId: U.aziz.id, pickupScheduledAt: m(90), pickupDriverAssignedAt: m(-20 * 60) });

    // Bugun bajarilganlar (kun rejasi va «bugun bajardi»)
    const done: [User, 'pickup' | 'delivery', number][] = [
      [U.bekzod, 'pickup', -300],
      [U.bekzod, 'pickup', -240],
      [U.bekzod, 'delivery', -200],
      [U.bekzod, 'delivery', -170],
      [U.sardor, 'delivery', -90],
      [U.rustam, 'pickup', -280],
      [U.rustam, 'delivery', -180],
      [U.rustam, 'delivery', -100],
    ];
    for (const [u, phase, min] of done) {
      if (phase === 'pickup') {
        await order(P.WASHING, { driverId: u.id, intakeReason: OrderIntakeReason.PICKUP, pickedUpAt: m(min), pickupScheduledAt: m(min - 20) });
      } else {
        await order(P.COMPLETED, { deliveryDriverId: u.id, deliveredAt: m(min), completedAt: m(min), pickedUpAt: m(min - 3 * 24 * 60), paidAmount: '0' });
      }
    }

    // ── 9. Oylik hisobot — HAQIQIY yig'ish kodi bilan ──────────────
    const report = app.get(VehicleReportService);
    for (const v of vehicles) {
      for (let back = DAYS_BACK; back >= 1; back -= 1) {
        await report.materializeDay(companyId, v.id, addDays(today, -back));
      }
    }

    const stillOpen = await assignRepo.count({ where: { companyId, endedAt: IsNull(), driverId: In(driverIds) } });
    console.log(
      [
        `✅ Logistika demo ma'lumoti yozildi (${company.name}).`,
        `   Haydovchilar: ${Object.keys(U).length}, mashinalar: ${vehicles.length} (ochiq navbat: ${stillOpen}), buyurtmalar: ${ci}.`,
        `   Jonli harakat: npm run tracker:simulate (to'xtatilsa ~15 daqiqadan keyin «signal yo'q»).`,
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
