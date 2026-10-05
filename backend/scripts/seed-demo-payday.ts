/**
 * Development: «Maosh berish» sahifasi uchun demo — bazani tozalaydi va
 * to'lov jadvalining har xil holatini yaratadi.
 *
 * Ishlatish: npm run db:seed-payday
 *
 * To'lov jadvali — HAMMAGA bitta, HAR HAFTA; to'lov kuni — skript ishga
 * tushgan kunning hafta kuni (ya'ni «bugun» har doim to'lov kuni). Davr —
 * to'lov kunidan oldingi 7 kun; bugun qilingan ish KEYINGI haftaga o'tadi.
 * Asosiy maosh — hammada kunlik stavka (oklad yo'q).
 *
 * Holatlar:
 *  - Umid (yuvuvchi, faqat ish)      — o'tgan hafta olgan, bu hafta beriladi;
 *                                       bugungi ishi keyingi haftaga
 *  - Azizbek (yuvuvchi, faqat ish)   — ikki to'lov kunini o'tkazib yuborgan,
 *                                       uch haftaligi yig'ilgan
 *  - Sardor A. (ish kuni + ish haqi) — kunlik stavka faqat ishlagan kuni
 *  - Doston (qadoqlovchi)            — hafta o'rtasida bir qismini olgan
 *  - Nodira (qadoqlovchi, yangi)     — shu hafta ishga kirgan, hali olmagan
 *  - Bekzod (haydovchi, foiz)        — yakunlangan buyurtmalardan
 *  - Jahongir (joyida, faqat stavka) — payshanba uch kunligini olgan
 *  - Dilnoza (operator, har kuni + %)— o'tgan shanba olmagan, 2 hafta
 *  - Jasur, Sevara, Nilufar (har kuni) — o'tgan hafta olgan
 *  - Sardor N. (haydovchi)           — bugun allaqachon olgan
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { NestFactory } from '@nestjs/core';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module';
import { PAYDAY_DEMO_MARKER, SeedService } from '../src/modules/seed/seed.service';
import { OrderNumberService } from '../src/common/services/order-number.service';
import { Order } from '../src/entities/order.entity';
import { OrderItem } from '../src/entities/order-item.entity';
import { OrderItemWorkLog } from '../src/entities/order-item-work-log.entity';
import { CompensationPlan, WageType } from '../src/entities/compensation-plan.entity';
import { CompensationBaseRate } from '../src/entities/compensation-base-rate.entity';
import { EmploymentPeriod } from '../src/entities/employment-period.entity';
import { EmployeePayment } from '../src/entities/employee-payment.entity';
import { PayrollSettings } from '../src/entities/payroll-settings.entity';
import { Service } from '../src/entities/service.entity';
import { User } from '../src/entities/user.entity';
import { Customer } from '../src/entities/customer.entity';
import {
  OrderFulfillmentMode,
  OrderLifecycleStatus,
  PayoutRhythm,
  PayrollPaymentType,
  WorkLogRole,
  WorkLogStatus,
} from '../src/common/enums';

const TZ = '+05:00';
const at = (day: string, hh: number, mm = 0) =>
  new Date(`${day}T${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}:00${TZ}`);

function dayKey(d: Date): string {
  return new Date(d.getTime() + 5 * 3600_000).toISOString().slice(0, 10);
}
function addDays(key: string, n: number): string {
  const d = new Date(`${key}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
function range(from: string, to: string): string[] {
  const out: string[] = [];
  for (let k = from; k <= to; k = addDays(k, 1)) out.push(k);
  return out;
}

async function main() {
  process.env.SEED_DATA = 'false';
  const app = await NestFactory.createApplicationContext(AppModule, {
    logger: ['error', 'warn'],
  });

  try {
    const ds = app.get(DataSource);
    console.log('🗑️  Bazani tozalash...');
    await ds.query(
      readFileSync(join(__dirname, '..', 'sql', 'reset-dev-tenant-data.sql'), 'utf8'),
    );
    console.log("🌱 Asosiy seed (korxona, xodimlar, xizmatlar)...");
    await app.get(SeedService).seed();

    const [{ id: companyId }] = await ds.query(
      `SELECT id FROM companies WHERE name = 'Demo Gilam Yuvish' LIMIT 1`,
    );

    // Seed'ning o'z demo ishini olib tashlaymiz — holatlar toza bo'lsin.
    for (const table of [
      'order_item_work_logs',
      'payroll_adjustments',
      'employee_payments',
      'expenses',
      'ledger_entries',
      'payroll_entries',
      'payrolls',
      'incentive_awards',
      'incentive_days',
      'pay_rate_changes',
      'order_activity_logs',
      'event_outbox',
      'payments',
      'order_items',
      'orders',
      'employment_periods',
      'compensation_base_rates',
    ]) {
      try {
        await ds.query(`DELETE FROM ${table} WHERE company_id = $1`, [companyId]);
      } catch (e) {
        console.warn(`  ${table}: ${(e as Error).message.split('\n')[0]}`);
      }
    }
    await ds.query(`DELETE FROM order_sequences WHERE company_id = $1`, [companyId]).catch(() => {});

    const users = await ds.getRepository(User).find({ where: { companyId } });
    const byPhone = (p: string) => {
      const u = users.find((x) => x.phone === p);
      if (!u) throw new Error(`Xodim yo'q: ${p}`);
      return u;
    };
    const admin = byPhone('+998901234567');
    const U = {
      umid: byPhone('+998901234570'),
      azizbek: byPhone('+998901234582'),
      sardorA: byPhone('+998901234579'),
      doston: byPhone('+998901234571'),
      nodira: byPhone('+998901234584'),
      bekzod: byPhone('+998901234569'),
      sardorN: byPhone('+998901234580'),
      jahongir: byPhone('+998901234575'),
      shoxrux: byPhone('+998901234574'),
      dilnoza: byPhone('+998901234578'),
      jasur: byPhone('+998901234568'),
      sevara: byPhone('+998901234572'),
      nilufar: byPhone('+998901234573'),
    };

    const today = dayKey(new Date());
    const isoWeekday = ((new Date(`${today}T00:00:00Z`).getUTCDay() + 6) % 7) + 1;
    // Haftalar: W0 = bugun (to'lov kuni), davrlar to'lov kunlari orasida.
    const pay1 = addDays(today, -7);
    const pay2 = addDays(today, -14);
    const pay3 = addDays(today, -21);
    const pay4 = addDays(today, -28);
    console.log(`📅 Bugun ${today} (hafta kuni ${isoWeekday}) — to'lov kuni`);

    // ── Sozlamalar ───────────────────────────────────────────────
    await ds.getRepository(PayrollSettings).update(
      { companyId },
      {
        workPayoutRhythm: PayoutRhythm.WEEKLY,
        payoutWeekday: isoWeekday,
        payoutDay: 5,
        driverPickupPercent: '5.00',
        driverDeliveryPercent: '5.00',
        operatorCommissionPercent: '3.00',
        // Seed (`seedPayrollDefaults`) 0 ni har boot'da 5 000 ga qaytaradi —
        // hikoya shu qiymat bilan quriladi, aks holda summalar siljiydi.
        operatorPerOrder: '5000.00',
        operatorMinOrderAmount: '0.00',
      },
    );

    // ── Maosh sharti ─────────────────────────────────────────────
    const plans: [User, WageType, number, number, boolean][] = [
      [U.umid, WageType.NONE, 0, 0, true],
      [U.azizbek, WageType.NONE, 0, 0, true],
      [U.sardorA, WageType.DAILY, 0, 80_000, true],
      [U.doston, WageType.NONE, 0, 0, true],
      [U.nodira, WageType.NONE, 0, 0, true],
      [U.bekzod, WageType.NONE, 0, 0, true],
      [U.sardorN, WageType.NONE, 0, 0, true],
      [U.jahongir, WageType.DAILY, 0, 90_000, false],
      [U.shoxrux, WageType.NONE, 0, 0, true],
      // Ofis — kunlik stavka, HAR KUNI yoziladi (oklad yo'q).
      [U.dilnoza, WageType.DAILY_FIXED, 0, 100_000, true],
      [U.jasur, WageType.DAILY_FIXED, 0, 85_000, true],
      [U.sevara, WageType.DAILY_FIXED, 0, 70_000, false],
      [U.nilufar, WageType.DAILY_FIXED, 0, 130_000, false],
      [admin, WageType.DAILY_FIXED, 0, 0, false],
    ];
    const planRepo = ds.getRepository(CompensationPlan);
    const rateRepo = ds.getRepository(CompensationBaseRate);
    for (const [u, wage, monthly, daily, work] of plans) {
      const existing = await planRepo.findOne({ where: { companyId, workerId: u.id } });
      await planRepo.save(
        planRepo.create({
          ...(existing ?? {}),
          companyId,
          workerId: u.id,
          wageType: wage,
          baseMonthly: monthly.toFixed(2),
          dailyRate: daily.toFixed(2),
          inheritRates: true,
          workRatesEnabled: work,
          workSettledAt: null,
          configuredAt: existing?.configuredAt ?? new Date(),
        } as Partial<CompensationPlan>),
      );
      await rateRepo.save(
        rateRepo.create({
          companyId,
          workerId: u.id,
          wageType: wage,
          baseMonthly: monthly.toFixed(2),
          dailyRate: daily.toFixed(2),
          effectiveFrom: '1970-01-01',
        } as Partial<CompensationBaseRate>),
      );
      await ds.query(`UPDATE users SET monthly_salary = $2 WHERE id = $1`, [
        u.id,
        wage === WageType.MONTHLY ? monthly : 0,
      ]);
    }

    // ── Ish davri ────────────────────────────────────────────────
    const empRepo = ds.getRepository(EmploymentPeriod);
    const startOf = (u: User) =>
      u.id === U.nodira.id ? addDays(pay1, 3) : '2026-06-01'; // Nodira — shu hafta ishga kirgan
    for (const u of users) {
      const started = startOf(u);
      await empRepo.save(
        empRepo.create({ companyId, workerId: u.id, startedOn: started, endedOn: null }),
      );
      await ds.query(`UPDATE users SET created_at = $2 WHERE id = $1`, [
        u.id,
        at(started, 9),
      ]);
    }

    // ── Buyurtmalar va ish yozuvlari ─────────────────────────────
    const services = await ds.getRepository(Service).find({ where: { companyId } });
    const gilam = services.find((s) => s.name === 'Gilam yuvish')!;
    const customers = await ds.getRepository(Customer).find({ where: { companyId } });
    const orderNumbers = app.get(OrderNumberService);
    const orderRepo = ds.getRepository(Order);
    const itemRepo = ds.getRepository(OrderItem);
    const logRepo = ds.getRepository(OrderItemWorkLog);
    const price = Number(gilam.pricePerUnit);
    const washRate = Number(gilam.washerRate);
    const packRate = Number(gilam.packagerRate);

    // Kim qaysi kuni yuvgan (m² ro'yxati) — kichik farqlar kunlarni tirik
    // ko'rsatsin.
    const areas = [6, 8, 9.5, 12, 7.5, 10, 6.5, 11];
    const washPlan: { washer: User; packer: User; days: string[]; perDay: number }[] = [
      // Azizbek — 4 hafta: birinchisi to'langan, keyin ikki to'lov kuni o'tib ketgan.
      { washer: U.azizbek, packer: U.doston, days: range(pay4, today), perDay: 2 },
      // Umid — o'tgan hafta va bu hafta (+ bugun ertalab).
      { washer: U.umid, packer: U.doston, days: range(pay2, today), perDay: 2 },
      // Sardor A. — kunlik + ish, o'tgan hafta va bu hafta.
      {
        washer: U.sardorA,
        packer: U.doston,
        days: range(pay2, addDays(pay1, 2)),
        perDay: 1,
      },
      {
        washer: U.sardorA,
        packer: U.nodira,
        days: range(addDays(pay1, 3), today),
        perDay: 1,
      },
    ];

    const earn: { workerId: string; day: string; amount: number }[] = [];

    let orderIdx = 0;
    const byDay = new Map<string, { washer: User; packer: User; area: number }[]>();
    for (const w of washPlan) {
      for (const d of w.days) {
        for (let i = 0; i < w.perDay; i += 1) {
          const list = byDay.get(d) ?? [];
          list.push({ washer: w.washer, packer: w.packer, area: areas[(orderIdx++) % areas.length] });
          byDay.set(d, list);
        }
      }
    }

    const days = [...byDay.keys()].sort();
    let n = 0;
    for (const d of days) {
      const lines = byDay.get(d)!;
      const total = lines.reduce((s, l) => s + l.area * price, 0);
      const orderNumber = await orderNumbers.getNextOrderNumber(companyId);
      // Kechagi va undan oldingi buyurtmalar yakunlangan (ertasi kuni
      // yetkazilgan), bugungisi hali sexda.
      const completedDay = d < today ? addDays(d, 1) : null;
      const deliveryDriver = n % 2 === 0 ? U.bekzod : U.sardorN;
      const operator = n % 2 === 0 ? U.dilnoza : U.jasur;
      n += 1;
      const completedAt = completedDay ? at(completedDay, completedDay === today ? 11 : 16) : null;
      const order = await orderRepo.save(
        orderRepo.create({
          companyId,
          orderNumber,
          customerId: customers[n % customers.length].id,
          status: completedAt ? OrderLifecycleStatus.COMPLETED : OrderLifecycleStatus.WASHING,
          operatorId: operator.id,
          driverId: U.bekzod.id,
          deliveryDriverId: completedAt ? deliveryDriver.id : null,
          pickedUpAt: at(d, 8),
          workshopReleasedAt: completedDay ? at(completedDay, 10) : null,
          deliveredAt: completedAt,
          completedAt,
          subtotalAmount: total.toFixed(2),
          totalAmount: total.toFixed(2),
          paidAmount: completedAt ? total.toFixed(2) : '0.00',
          notes: PAYDAY_DEMO_MARKER,
          createdAt: at(d, 8),
        } as Partial<Order>),
      );
      if (completedAt) {
        const pct = 5 / 100;
        earn.push({ workerId: U.bekzod.id, day: dayKey(completedAt), amount: total * pct });
        earn.push({ workerId: deliveryDriver.id, day: dayKey(completedAt), amount: total * pct });
        earn.push({
          workerId: operator.id,
          day: dayKey(completedAt),
          amount: total * 0.03 + 5000,
        });
      }
      let idx = 0;
      for (const l of lines) {
        idx += 1;
        const washedAt = at(d, 9 + idx);
        const packedAt = d < today ? at(d, 15 + (idx % 3)) : null;
        const item = await itemRepo.save(
          itemRepo.create({
            companyId,
            orderId: order.id,
            serviceId: gilam.id,
            shortId: orderNumbers.buildShortId(orderNumber, idx),
            area: l.area.toFixed(2),
            quantity: 1,
            unitPrice: price.toFixed(2),
            itemStatus: completedAt
              ? OrderLifecycleStatus.COMPLETED
              : OrderLifecycleStatus.WASHED,
            workerId: l.washer.id,
            packagerId: packedAt ? l.packer.id : null,
            washedAt,
            packagedAt: packedAt,
            kpiCounted: true,
          } as Partial<OrderItem>),
        );
        await logRepo.save(
          logRepo.create({
            companyId,
            orderId: order.id,
            orderItemId: item.id,
            workerId: l.washer.id,
            role: WorkLogRole.WASHER,
            share: '1.0000',
            unitRate: washRate.toFixed(2),
            completedAt: washedAt,
            status: WorkLogStatus.COUNTED,
          } as Partial<OrderItemWorkLog>),
        );
        earn.push({ workerId: l.washer.id, day: d, amount: l.area * washRate });
        if (packedAt) {
          await logRepo.save(
            logRepo.create({
              companyId,
              orderId: order.id,
              orderItemId: item.id,
              workerId: l.packer.id,
              role: WorkLogRole.PACKAGER,
              share: '1.0000',
              unitRate: packRate.toFixed(2),
              completedAt: packedAt,
              status: WorkLogStatus.COUNTED,
            } as Partial<OrderItemWorkLog>),
          );
          earn.push({ workerId: l.packer.id, day: d, amount: l.area * packRate });
        }
      }
      // Kunlik haq — ish qilingan kun.
      if (lines.some((l) => l.washer.id === U.sardorA.id)) {
        earn.push({ workerId: U.sardorA.id, day: d, amount: 80_000 });
      }
    }

    // Jahongir — joyida yuvish, faqat kunlik: oxirgi 6 kun.
    const onSiteDays = range(addDays(today, -5), today);
    for (const d of onSiteDays) {
      const orderNumber = await orderNumbers.getNextOrderNumber(companyId);
      const total = 180_000;
      const order = await orderRepo.save(
        orderRepo.create({
          companyId,
          orderNumber,
          customerId: customers[0].id,
          fulfillmentMode: OrderFulfillmentMode.ON_SITE,
          orderType: null,
          status: OrderLifecycleStatus.COMPLETED,
          onSiteScheduledAt: at(d, 9),
          pickedUpAt: at(d, 9),
          completedAt: at(d, 13),
          subtotalAmount: total.toFixed(2),
          totalAmount: total.toFixed(2),
          paidAmount: total.toFixed(2),
          notes: 'Demo: joyida yuvish',
          createdAt: at(d, 8),
        } as Partial<Order>),
      );
      const item = await itemRepo.save(
        itemRepo.create({
          companyId,
          orderId: order.id,
          serviceId: gilam.id,
          shortId: orderNumbers.buildShortId(orderNumber, 1),
          area: '12.00',
          quantity: 1,
          unitPrice: price.toFixed(2),
          itemStatus: OrderLifecycleStatus.COMPLETED,
          workerId: U.jahongir.id,
          washedAt: at(d, 12),
          kpiCounted: true,
        } as Partial<OrderItem>),
      );
      await logRepo.save(
        logRepo.create({
          companyId,
          orderId: order.id,
          orderItemId: item.id,
          workerId: U.jahongir.id,
          role: WorkLogRole.ON_SITE_WASHER,
          share: '1.0000',
          unitRate: '0.00',
          completedAt: at(d, 12),
          status: WorkLogStatus.COUNTED,
        } as Partial<OrderItemWorkLog>),
      );
      earn.push({ workerId: U.jahongir.id, day: d, amount: 90_000 });
    }

    // «Har kuni» stavka — hisob oynasi boshidan (hech narsa muhrlanmagan:
    // o'tgan oy boshi) bugungacha, har kalendar kun.
    const windowStart = `${addDays(`${today.slice(0, 7)}-01`, -1).slice(0, 7)}-01`;
    for (const [u, wage, , daily] of plans) {
      if (wage !== WageType.DAILY_FIXED || daily <= 0) continue;
      for (const d of range(windowStart, today)) {
        earn.push({ workerId: u.id, day: d, amount: daily });
      }
    }

    // ── Berilgan pullar ──────────────────────────────────────────
    // Summa — o'sha to'lov kuni davrida ishlab topilgani (to'lov kunidan
    // OLDINGI kungacha), ya'ni hikoya hisob bilan so'mma-so'm mos.
    const sumBetween = (w: User, from: string, toExcl: string) =>
      Math.round(
        earn
          .filter((e) => e.workerId === w.id && e.day >= from && e.day < toExcl)
          .reduce((s, e) => s + e.amount, 0),
      );
    const payRepo = ds.getRepository(EmployeePayment);
    const pay = async (
      w: User,
      day: string,
      hour: number,
      amount: number,
      type: PayrollPaymentType,
      note: string,
    ) => {
      if (amount <= 0) return;
      await payRepo.save(
        payRepo.create({
          companyId,
          workerId: w.id,
          amount: amount.toFixed(2),
          type,
          paidAt: at(day, hour),
          note,
          recordedById: U.sevara.id,
        } as Partial<EmployeePayment>),
      );
    };
    const S = PayrollPaymentType.SETTLEMENT;
    // Haftalik to'lovlar — har shanba o'tgan haftasi uchun (tarix real
    // ko'rinsin: «Oxirgi to'lov» bir haftalik summa bo'lsin).
    const firstPayday = (() => {
      let k = addDays(windowStart, 1);
      while (((new Date(`${k}T12:00:00Z`).getUTCDay() + 6) % 7) + 1 !== isoWeekday) {
        k = addDays(k, 1);
      }
      return k;
    })();
    const payWeekly = async (w: User, until: string, note = 'Haftalik') => {
      let prev = '2000-01-01';
      for (let k = firstPayday; k <= until; k = addDays(k, 7)) {
        await pay(w, k, 18, sumBetween(w, prev, k), S, note);
        prev = k;
      }
    };

    // Azizbek — ikki to'lov kunini o'tkazib yuborgan.
    await payWeekly(U.azizbek, pay3);
    await payWeekly(U.umid, pay1);
    await payWeekly(U.sardorA, pay1);
    // Doston — o'tgan hafta hammasi, bu hafta chorshanba bir qismini so'rab oldi.
    await payWeekly(U.doston, pay1);
    await pay(U.doston, addDays(pay1, 4), 13, 150_000, S, "O'zi so'rab keldi");
    await payWeekly(U.bekzod, pay1);
    // Sardor N. — BUGUN ertalab allaqachon olgan.
    await payWeekly(U.sardorN, pay1);
    await pay(U.sardorN, today, 10, sumBetween(U.sardorN, pay1, today), S, 'Haftalik');
    // Jahongir — payshanba uch kunligini so'rab oldi.
    await pay(U.jahongir, addDays(today, -2), 17, 3 * 90_000, S, 'Uch kunlik');
    // Ofis — har kuni stavka; Dilnoza o'tgan shanba KELMAGAN.
    await payWeekly(U.jasur, pay1);
    await payWeekly(U.sevara, pay1);
    await payWeekly(U.nilufar, pay1);
    await payWeekly(U.dilnoza, pay2);

    console.log('✅ Tayyor. Sahifa: /payroll/payday');
  } finally {
    await app.close();
  }
}

main().catch((e) => {
  console.error('❌ seed-demo-payday xatosi:', e);
  process.exit(1);
});
