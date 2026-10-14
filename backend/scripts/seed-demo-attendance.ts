/**
 * Development: demo korxonaga 2 haftalik DAVOMAT va ISH ma'lumoti.
 *
 * Ishlatish: npm run db:seed-attendance
 *
 * Bazani TOZALAMAYDI — faqat o'zi yaratganini (belgisi bo'yicha) o'chirib,
 * qaytadan yozadi; qo'lda kiritilgan davomat va buyurtmalarga tegmaydi.
 * Shuning uchun qayta-qayta ishga tushirish mumkin.
 *
 * Nimani ko'rsatadi:
 *  - «Davomat → Bugun / Tabel»: vaqtida kelganlar, kechikkanlar (Azizbek),
 *    erta ketgan (Umid), ketishni unutgan (Nodira), kelmagan va kasal
 *    (Doston), joyi shubhali (Jasur), qo'lda tuzatilgan va tarixi bor kun
 *    (Sardor N.).
 *  - «Belgilamasdan ishlagan»: bugun Sardor A. (yuvuvchi) va Shoxrux
 *    (joyida yuvuvchi) tizimda ishlayapti, lekin kelgani belgilanmagan;
 *    o'tgan kunlardan birida ham (6 kun oldin, Sardor A.).
 *  - «Xodimlar jadvali»: Sardor N. (haydovchi) — joyi tekshirilmaydi
 *    (shaxsiy), Jahongir — shaxsiy jadval 10:00–19:00.
 *  - «Ish kunlari» kalendari («Faqat ishlagan kuni» maoshda): ish yozuvi,
 *    «Tizimda ishladi» (Sevara, kassir) va «Davomat bilan keldi» — Sardor A.
 *    bir kuni kelib ish qilmagan, bir kuni ishlab davomat belgilamagan.
 */
import { NestFactory } from '@nestjs/core';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module';
import {
  OrderActivityType,
  OrderLifecycleStatus,
  UserRole,
  WorkLogRole,
  WorkLogStatus,
} from '../src/common/enums';
import {
  addDays,
  earlyLeaveMinutesFor,
  isAttendanceTracked,
  isWorkDay,
  lateMinutesFor,
  resolveAttendanceRules,
  resolveSchedule,
  workDateOf,
} from '../src/common/settings/attendance-rules';
import { OrderNumberService } from '../src/common/services/order-number.service';
import { AttendanceRecord } from '../src/entities/attendance-record.entity';
import { AttendanceEvent } from '../src/entities/attendance-event.entity';
import { Company } from '../src/entities/company.entity';
import { CompensationBaseRate } from '../src/entities/compensation-base-rate.entity';
import { CompensationPlan, WageType } from '../src/entities/compensation-plan.entity';
import { Customer } from '../src/entities/customer.entity';
import { EmploymentPeriod } from '../src/entities/employment-period.entity';
import { Order } from '../src/entities/order.entity';
import { OrderItem } from '../src/entities/order-item.entity';
import { OrderItemWorkLog } from '../src/entities/order-item-work-log.entity';
import { Service } from '../src/entities/service.entity';
import { User } from '../src/entities/user.entity';

const DEMO_ADMIN_PHONE = '+998901234567';
/** Shu skript yaratgan narsalarning belgisi — qayta ishga tushganda o'chiriladi. */
const MARK = 'demo-attendance';
const ORDER_NOTE = 'Demo: davomat va ish';
const DAYS_BACK = 13;

/** Toshkent vaqti bo'yicha `YYYY-MM-DD` + soat:daqiqa. */
const at = (day: string, hh: number, mm = 0) =>
  new Date(
    `${day}T${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}:00+05:00`,
  );

/** Har kunga barqaror «tasodif» — qayta ishga tushganda rasm o'zgarmasin. */
function jitter(seed: string, spread: number): number {
  let h = 0;
  for (const c of seed) h = (h * 31 + c.charCodeAt(0)) | 0;
  return Math.abs(h) % spread;
}

type Plan =
  | { kind: 'normal' }
  | { kind: 'late'; minutes: number }
  | { kind: 'early'; leave: [number, number] }
  | { kind: 'no_checkout' }
  | { kind: 'absent' }
  | { kind: 'sick'; note: string }
  | { kind: 'review' }
  | { kind: 'manual'; real: [number, number]; note: string }
  | { kind: 'skip' };

async function main() {
  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: ['error', 'warn'],
  });
  try {
    const ds = app.get(DataSource);
    const admin = await ds.getRepository(User).findOne({
      where: { phone: DEMO_ADMIN_PHONE, role: UserRole.COMPANY_ADMIN },
    });
    if (!admin?.companyId) {
      throw new Error('Demo korxona topilmadi — avval seed ishga tushiring.');
    }
    const companyId = admin.companyId;
    const today = workDateOf(new Date());
    const start = addDays(today, -DAYS_BACK);
    const nowMinute = (() => {
      const d = new Date(Date.now() + 5 * 3600_000);
      return d.getUTCHours() * 60 + d.getUTCMinutes();
    })();

    // ── 0. Avvalgi ishga tushirishning izlarini tozalash ─────────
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
    const oldRecords: { id: string }[] = await ds.query(
      `SELECT id FROM attendance_records
        WHERE company_id = $1 AND check_in_meta ->> 'seed' = $2`,
      [companyId, MARK],
    );
    if (oldRecords.length) {
      const ids = oldRecords.map((r) => r.id);
      await ds.query(`DELETE FROM attendance_events WHERE record_id = ANY($1::uuid[])`, [ids]);
      await ds.query(`DELETE FROM attendance_records WHERE id = ANY($1::uuid[])`, [ids]);
    }

    // ── 1. Korxona: davomat yoqilgan, sanoq ikki hafta oldindan ──
    const companyRepo = ds.getRepository(Company);
    const company = await companyRepo.findOneByOrFail({ id: companyId });
    const rules = resolveAttendanceRules({
      ...(company.attendanceRules ?? {}),
      paysWorkDay: true,
    });
    const enabledFrom = at(addDays(start, -1), 0);
    await companyRepo.update(
      { id: companyId },
      {
        attendanceEnabled: true,
        attendanceEnabledAt:
          company.attendanceEnabledAt && company.attendanceEnabledAt < enabledFrom
            ? company.attendanceEnabledAt
            : enabledFrom,
        attendanceRules: rules,
      } as Partial<Company>,
    );

    // ── 2. Xodimlar ──────────────────────────────────────────────
    const users = await ds.getRepository(User).find({ where: { companyId, isActive: true } });
    const byName = (name: string) => users.find((u) => u.fullName.startsWith(name)) ?? null;
    const U = {
      azizbek: byName('Azizbek'),
      umid: byName('Umid'),
      sardorA: byName('Sardor Aliyev'),
      doston: byName('Doston'),
      nodira: byName('Nodira'),
      sardorN: byName('Sardor Nematov'),
      jasur: byName('Jasur'),
      dilnoza: byName('Dilnoza'),
      sevara: byName('Sevara'),
      nilufar: byName('Nilufar'),
      shoxrux: byName('Shoxrux'),
      jahongir: byName('Jahongir'),
    };

    // «Xodimlar jadvali» filtrlari bo'sh qolmasin: shaxsiy joy qoidasi va
    // shaxsiy ish vaqti. Mavjud qo'lda sozlamaning ustiga YOZILMAYDI —
    // faqat yetishmagan kalit qo'shiladi.
    for (const [u, extra] of [
      [U.sardorN, { location: 'free' }],
      [U.jahongir, { workStart: 600, workEnd: 1140 }],
    ] as const) {
      if (!u) continue;
      const current = (u.attendanceSchedule ?? {}) as Record<string, unknown>;
      const merged = { ...extra, ...current };
      if (JSON.stringify(merged) === JSON.stringify(current)) continue;
      await ds.query(`UPDATE users SET attendance_schedule = $2 WHERE id = $1`, [
        u.id,
        JSON.stringify(merged),
      ]);
      u.attendanceSchedule = merged as never;
    }

    // Ikki hafta oldin ham ishlagan bo'lsin — aks holda bu kunlar sanalmaydi.
    const empRepo = ds.getRepository(EmploymentPeriod);
    for (const u of users) {
      const hired = at(addDays(start, -1), 9);
      if (u.createdAt > hired) {
        await ds.query(`UPDATE users SET created_at = $2 WHERE id = $1`, [u.id, hired]);
        u.createdAt = hired;
      }
      const periods = await empRepo.count({ where: { companyId, workerId: u.id } });
      if (!periods) {
        await empRepo.save(
          empRepo.create({ companyId, workerId: u.id, startedOn: addDays(start, -1), endedOn: null }),
        );
      }
    }

    // «Faqat ishlagan kuni» — kassir (tizimdagi amal) va bitta yuvuvchi
    // (ish + davomat). Kalendar shu ikkisida sabablarni ko'rsatadi.
    const planRepo = ds.getRepository(CompensationPlan);
    const rateRepo = ds.getRepository(CompensationBaseRate);
    for (const [u, daily] of [
      [U.sevara, 70_000],
      [U.sardorA, 80_000],
    ] as const) {
      if (!u) continue;
      const existing = await planRepo.findOne({ where: { companyId, workerId: u.id } });
      await planRepo.save(
        planRepo.create({
          ...(existing ?? {}),
          companyId,
          workerId: u.id,
          wageType: WageType.DAILY,
          dailyRate: daily.toFixed(2),
          configuredAt: existing?.configuredAt ?? new Date(),
        } as Partial<CompensationPlan>),
      );
      await ds.query(
        `DELETE FROM compensation_base_rates WHERE company_id = $1 AND worker_id = $2 AND effective_from >= $3`,
        [companyId, u.id, addDays(start, -1)],
      );
      await rateRepo.save(
        rateRepo.create({
          companyId,
          workerId: u.id,
          wageType: WageType.DAILY,
          baseMonthly: '0.00',
          dailyRate: daily.toFixed(2),
          effectiveFrom: addDays(start, -1),
        } as Partial<CompensationBaseRate>),
      );
    }

    // ── 3. Davomat ───────────────────────────────────────────────
    const plans = new Map<string, Map<number, Plan>>();
    const set = (u: User | null, offset: number, p: Plan) => {
      if (!u) return;
      const m = plans.get(u.id) ?? new Map<number, Plan>();
      m.set(offset, p);
      plans.set(u.id, m);
    };
    // offset — bugundan necha kun oldin (0 = bugun). Dam olish kuniga
    // tushgan holat o'tkazib yuboriladi — demo shu bugun (dushanba) uchun tanlangan.
    set(U.azizbek, 10, { kind: 'late', minutes: 35 });
    set(U.azizbek, 3, { kind: 'late', minutes: 72 });
    set(U.umid, 2, { kind: 'early', leave: [16, 20] });
    set(U.nodira, 4, { kind: 'no_checkout' });
    set(U.doston, 3, { kind: 'absent' });
    set(U.doston, 7, { kind: 'sick', note: 'Kasal, shifokor ma’lumotnomasi bor' });
    set(U.jasur, 4, { kind: 'review' });
    set(U.sardorN, 5, {
      kind: 'manual',
      real: [10, 40],
      note: 'Ertalab to‘g‘ridan-to‘g‘ri mijozga gilam olishga ketgan',
    });
    set(U.sardorA, 6, { kind: 'skip' }); // ishladi, lekin davomat belgilamadi
    // Bugun: kimdir kechikdi, kimdir hali kelmagan.
    set(U.umid, 0, { kind: 'late', minutes: 25 });
    set(U.nilufar, 0, { kind: 'absent' });
    // Bugun ishlayapti, lekin kelgani belgilanmagan («Belgilamasdan ishlagan»).
    set(U.sardorA, 0, { kind: 'skip' });
    set(U.shoxrux, 0, { kind: 'skip' });

    const recRepo = ds.getRepository(AttendanceRecord);
    const evRepo = ds.getRepository(AttendanceEvent);
    const existing: { user_id: string; work_date: string }[] = await ds.query(
      `SELECT user_id, to_char(work_date, 'YYYY-MM-DD') AS work_date
         FROM attendance_records WHERE company_id = $1`,
      [companyId],
    );
    const taken = new Set(existing.map((r) => `${r.user_id}|${r.work_date}`));
    const attended = new Map<string, Set<string>>();
    let recordCount = 0;

    for (const u of users) {
      if (!isAttendanceTracked(u.role, u.attendanceSchedule)) continue;
      const schedule = resolveSchedule(rules, u.attendanceSchedule);
      for (let offset = DAYS_BACK; offset >= 0; offset -= 1) {
        const day = addDays(today, -offset);
        if (!isWorkDay(schedule, day)) continue;
        if (taken.has(`${u.id}|${day}`)) continue;
        const plan = plans.get(u.id)?.get(offset) ?? { kind: 'normal' };
        if (plan.kind === 'absent' || plan.kind === 'skip') continue;
        const isToday = offset === 0;
        if (isToday && nowMinute < schedule.workStart) continue;

        const seed = `${u.id}${day}`;
        const source = jitter(seed + 's', 3) === 0 ? 'phone' : 'kiosk';
        let inMin = schedule.workStart - 12 + jitter(seed, 16); // 08:48–09:03
        if (plan.kind === 'late') inMin = schedule.workStart + plan.minutes;
        if (plan.kind === 'manual') inMin = plan.real[0] * 60 + plan.real[1];
        let outMin: number | null = schedule.workEnd + jitter(seed + 'o', 25);
        if (plan.kind === 'early') outMin = plan.leave[0] * 60 + plan.leave[1];
        if (plan.kind === 'no_checkout' || isToday) outMin = null;
        if (isToday && inMin > nowMinute) continue;

        const checkIn = at(day, Math.floor(inMin / 60), inMin % 60);
        const checkOut = outMin === null ? null : at(day, Math.floor(outMin / 60), outMin % 60);
        const base = {
          companyId,
          userId: u.id,
          workDate: day,
          scheduledStart: schedule.workStart,
          scheduledEnd: schedule.workEnd,
          graceMinutes: schedule.graceMinutes,
        };

        if (plan.kind === 'sick') {
          const rec = await recRepo.save(
            recRepo.create({
              ...base,
              absenceKind: 'sick',
              note: plan.note,
              editedById: admin.id,
              editedAt: at(day, 10),
              checkInMeta: { seed: MARK } as never,
            } as Partial<AttendanceRecord>),
          );
          await evRepo.save(
            evRepo.create({
              companyId,
              userId: u.id,
              workDate: day,
              recordId: rec.id,
              type: 'absence',
              actorId: admin.id,
              actorName: admin.fullName,
              source: 'manual',
              before: null,
              after: { checkInAt: null, checkOutAt: null, absenceKind: 'sick' },
              note: plan.note,
              createdAt: at(day, 10),
            } as Partial<AttendanceEvent>),
          );
          recordCount += 1;
          continue;
        }

        const manual = plan.kind === 'manual';
        const finalIn = manual ? at(day, 9, 0) : checkIn;
        const geo =
          source === 'phone'
            ? plan.kind === 'review'
              ? { lat: 41.3121, lng: 69.2901, accuracy: 25, distance: 850, zone: 'out' }
              : { lat: 41.3055, lng: 69.2835, accuracy: 12, distance: 18, zone: 'in' }
            : { similarity: 0.62 + jitter(seed + 'q', 20) / 100 };
        const rec = await recRepo.save(
          recRepo.create({
            ...base,
            checkInAt: finalIn,
            checkOutAt: checkOut,
            checkInSource: manual ? 'manual' : plan.kind === 'review' ? 'phone' : source,
            checkOutSource: checkOut ? source : null,
            checkInMeta: (manual
              ? {
                  seed: MARK,
                  note: plan.note,
                  editedById: admin.id,
                  editedByName: admin.fullName,
                  editedAt: at(day, 12).toISOString(),
                }
              : { seed: MARK, ...(plan.kind === 'review' ? { lat: 41.3121, lng: 69.2901, accuracy: 25, distance: 850, zone: 'out' } : geo) }) as never,
            checkOutMeta: checkOut ? ({ seed: MARK } as never) : null,
            lateMinutes: lateMinutesFor(schedule, day, finalIn),
            earlyLeaveMinutes: checkOut
              ? earlyLeaveMinutesFor(day, schedule.workStart, schedule.workEnd, checkOut, schedule.graceMinutes)
              : 0,
            reviewStatus: plan.kind === 'review' ? 'pending' : 'none',
            reviewReasons: plan.kind === 'review' ? ['outside_zone'] : [],
            editedById: manual ? admin.id : null,
            editedAt: manual ? at(day, 12) : null,
          } as Partial<AttendanceRecord>),
        );
        recordCount += 1;
        const iso = (d: Date | null) => (d ? d.toISOString() : null);
        await evRepo.save(
          evRepo.create({
            companyId,
            userId: u.id,
            workDate: day,
            recordId: rec.id,
            type: 'check_in',
            actorId: u.id,
            actorName: u.fullName,
            source: plan.kind === 'review' ? 'phone' : source,
            before: null,
            after: { checkInAt: iso(checkIn), checkOutAt: null, absenceKind: null },
            createdAt: checkIn,
          } as Partial<AttendanceEvent>),
        );
        if (manual) {
          await evRepo.save(
            evRepo.create({
              companyId,
              userId: u.id,
              workDate: day,
              recordId: rec.id,
              type: 'manual',
              actorId: admin.id,
              actorName: admin.fullName,
              source: 'manual',
              before: { checkInAt: iso(checkIn), checkOutAt: null, absenceKind: null },
              after: { checkInAt: iso(finalIn), checkOutAt: null, absenceKind: null },
              note: plan.note,
              createdAt: at(day, 12),
            } as Partial<AttendanceEvent>),
          );
        }
        if (checkOut) {
          await evRepo.save(
            evRepo.create({
              companyId,
              userId: u.id,
              workDate: day,
              recordId: rec.id,
              type: 'check_out',
              actorId: u.id,
              actorName: u.fullName,
              source,
              before: { checkInAt: iso(finalIn), checkOutAt: null, absenceKind: null },
              after: { checkInAt: iso(finalIn), checkOutAt: iso(checkOut), absenceKind: null },
              createdAt: checkOut,
            } as Partial<AttendanceEvent>),
          );
        }
        const s = attended.get(u.id) ?? new Set<string>();
        s.add(day);
        attended.set(u.id, s);
      }
    }

    // ── 4. Ish: buyurtma, yuvish, qadoqlash, kassada to'lov ───────
    const services = await ds.getRepository(Service).find({ where: { companyId } });
    const gilam = services.find((s) => s.name === 'Gilam yuvish') ?? services[0];
    const customers = await ds.getRepository(Customer).find({ where: { companyId } });
    if (!gilam || !customers.length) {
      throw new Error('Demo korxonada xizmat yoki mijoz yo‘q — avval asosiy seed.');
    }
    const orderNumbers = app.get(OrderNumberService);
    const orderRepo = ds.getRepository(Order);
    const itemRepo = ds.getRepository(OrderItem);
    const logRepo = ds.getRepository(OrderItemWorkLog);
    /**
     * Xodim nomidan buyurtma jurnaliga amal. Xom SQL — xabar navbatiga
     * (outbox) TUSHMAYDI, ya'ni demo bildirishnoma yog'dirmaydi. `created_at`
     * mintaqasiz ustun: vaqt bazaning o'z mintaqasiga o'giriladi.
     */
    const activity = (orderId: string, itemId: string, u: User, when: Date) =>
      ds.query(
        `INSERT INTO order_activity_logs
           (company_id, order_id, order_item_id, activity_type, performed_by_id,
            performed_by_role, metadata, created_at, updated_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7,
                 $8::timestamptz AT TIME ZONE current_setting('TimeZone'),
                 $8::timestamptz AT TIME ZONE current_setting('TimeZone'))`,
        [
          companyId,
          orderId,
          itemId,
          OrderActivityType.ITEM_STATUS_CHANGED,
          u.id,
          u.role,
          JSON.stringify({
            fromStatus: OrderLifecycleStatus.QUEUED,
            toStatus: OrderLifecycleStatus.WASHING,
            seed: MARK,
          }),
          when.toISOString(),
        ],
      );
    const price = Number(gilam.pricePerUnit);
    const areas = [6, 8, 9.5, 12, 7.5, 10, 6.5, 11];
    const washers = [U.azizbek, U.umid, U.sardorA].filter((u): u is User => !!u);
    const packers = [U.doston, U.nodira].filter((u): u is User => !!u);
    let orderCount = 0;

    for (let offset = DAYS_BACK; offset >= 1; offset -= 1) {
      const day = addDays(today, -offset);
      const dayWashers = washers.filter((w) => {
        // Sardor A.: shu kuni kelib ish qilmagan — kalendarda faqat davomat.
        if (w === U.sardorA && offset === 2) return false;
        // Sardor A.: davomat belgilamagan kun ham ishlagan (offset 6).
        if (w === U.sardorA && offset === 6) return true;
        return attended.get(w.id)?.has(day) ?? false;
      });
      const dayPackers = packers.filter((p) => attended.get(p.id)?.has(day));
      if (!dayWashers.length) continue;

      for (const [wi, washer] of dayWashers.entries()) {
        const orderNumber = await orderNumbers.getNextOrderNumber(companyId);
        const area = areas[(orderCount + wi) % areas.length];
        const total = area * price;
        const order = await orderRepo.save(
          orderRepo.create({
            companyId,
            orderNumber,
            customerId: customers[orderCount % customers.length].id,
            status: OrderLifecycleStatus.COMPLETED,
            operatorId: (orderCount % 2 ? U.jasur : U.dilnoza)?.id ?? null,
            pickedUpAt: at(day, 8, 30),
            completedAt: at(addDays(day, 1), 15),
            subtotalAmount: total.toFixed(2),
            totalAmount: total.toFixed(2),
            paidAmount: total.toFixed(2),
            notes: ORDER_NOTE,
            createdAt: at(day, 8, 15),
          } as Partial<Order>),
        );
        orderCount += 1;
        const washedAt = at(day, 10 + wi, 15);
        const packer = dayPackers[wi % Math.max(dayPackers.length, 1)] ?? null;
        const packedAt = packer ? at(day, 15 + wi, 30) : null;
        const item = await itemRepo.save(
          itemRepo.create({
            companyId,
            orderId: order.id,
            serviceId: gilam.id,
            shortId: orderNumbers.buildShortId(orderNumber, 1),
            area: area.toFixed(2),
            quantity: 1,
            unitPrice: price.toFixed(2),
            itemStatus: OrderLifecycleStatus.COMPLETED,
            workerId: washer.id,
            packagerId: packer?.id ?? null,
            washedAt,
            packagedAt: packedAt,
            kpiCounted: true,
          } as Partial<OrderItem>),
        );
        // Yuvuvchining tizimdagi amali — «Bugun» shu jurnaldan «ishlagan»ni
        // biladi (Sardor A., 6 kun oldin: davomatsiz ishlagan kun).
        await activity(order.id, item.id, washer, washedAt);
        await logRepo.save(
          logRepo.create({
            companyId,
            orderId: order.id,
            orderItemId: item.id,
            workerId: washer.id,
            role: WorkLogRole.WASHER,
            share: '1.0000',
            unitRate: Number(gilam.washerRate).toFixed(2),
            completedAt: washedAt,
            status: WorkLogStatus.COUNTED,
          } as Partial<OrderItemWorkLog>),
        );
        if (packer && packedAt) {
          await logRepo.save(
            logRepo.create({
              companyId,
              orderId: order.id,
              orderItemId: item.id,
              workerId: packer.id,
              role: WorkLogRole.PACKAGER,
              share: '1.0000',
              unitRate: Number(gilam.packagerRate).toFixed(2),
              completedAt: packedAt,
              status: WorkLogStatus.COUNTED,
            } as Partial<OrderItemWorkLog>),
          );
        }
        // Kassir to'lovni qabul qildi — «Tizimda ishladi» shu yerdan.
        if (U.sevara && attended.get(U.sevara.id)?.has(day)) {
          await ds.query(
            `INSERT INTO order_activity_logs
               (company_id, order_id, activity_type, performed_by_id, performed_by_role, metadata, created_at, updated_at)
             VALUES ($1, $2, $3, $4, $5, $6, $7, $7)`,
            [
              companyId,
              order.id,
              OrderActivityType.PAYMENT_RECEIVED,
              U.sevara.id,
              UserRole.CASHIER,
              JSON.stringify({ amount: total.toFixed(2), method: 'cash', seed: MARK }),
              at(day, 17, 10 + wi),
            ],
          );
        }
      }
    }

    // ── 5. Bugun: belgilamasdan ishlayotganlar ────────────────────
    let unmarked = 0;
    const todayWorkers = [
      { u: U.sardorA, minute: 9 * 60 + 14 },
      { u: U.shoxrux, minute: 10 * 60 + 3 },
    ];
    for (const { u, minute } of todayWorkers) {
      if (!u) continue;
      const schedule = resolveSchedule(rules, u.attendanceSchedule);
      if (!isWorkDay(schedule, today)) continue;
      // Hali bo'lmagan vaqtga amal yozilmaydi: ertalab ishga tushirilsa —
      // hozirdan 20 daqiqa oldin.
      const m = Math.min(minute, nowMinute - 20);
      if (m < 0 || taken.has(`${u.id}|${today}`)) continue;
      const orderNumber = await orderNumbers.getNextOrderNumber(companyId);
      const area = areas[unmarked % areas.length];
      const order = await orderRepo.save(
        orderRepo.create({
          companyId,
          orderNumber,
          customerId: customers[(orderCount + unmarked) % customers.length].id,
          status: OrderLifecycleStatus.WASHING,
          operatorId: U.dilnoza?.id ?? null,
          pickedUpAt: at(today, 8, 0),
          subtotalAmount: (area * price).toFixed(2),
          totalAmount: (area * price).toFixed(2),
          paidAmount: '0.00',
          notes: ORDER_NOTE,
          createdAt: at(today, 7, 50),
        } as Partial<Order>),
      );
      const item = await itemRepo.save(
        itemRepo.create({
          companyId,
          orderId: order.id,
          serviceId: gilam.id,
          shortId: orderNumbers.buildShortId(orderNumber, 1),
          area: area.toFixed(2),
          quantity: 1,
          unitPrice: price.toFixed(2),
          itemStatus: OrderLifecycleStatus.WASHING,
          workerId: u.id,
        } as Partial<OrderItem>),
      );
      await activity(order.id, item.id, u, at(today, Math.floor(m / 60), m % 60));
      unmarked += 1;
    }

    console.log(`✅ Davomat: ${recordCount} ta yozuv (${start} — ${today})`);
    console.log(`✅ Ish: ${orderCount} ta buyurtma, yuvish va qadoqlash yozuvlari`);
    console.log(`✅ Bugun belgilamasdan ishlayotgan: ${unmarked} kishi`);
    console.log('ℹ️  «Faqat ishlagan kuni»: Sevara (kassir) va Sardor Aliyev; davomat sozlamasida «ish kuni sanalsin» yoqildi.');
  } finally {
    await app.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
