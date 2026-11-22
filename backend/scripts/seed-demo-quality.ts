/**
 * Development: demo korxonada «SIFAT NAZORATI» ning HAMMA holati — baho
 * qayerdan kelishi va undan keyin nima bo'lishini bosqichma-bosqich ko'rish.
 *
 * Ishlatish: npm run db:seed-quality
 *
 * Har holat — alohida mijoz («Demo: sifat» belgili), yakunlangan buyurtma,
 * ijrochilar (yuvgan, qadoqlagan, olib kelgan, yetkazgan) bilan:
 *  QO'NG'IROQ NAVBATI (botga ulanmagan yoki baho qo'ymagan mijozlar)
 *   - bugun qo'ng'iroq (kecha yetkazilgan), muddati o'tgan, ertaga (bugun
 *     yetkazilgan — hali erta);
 *   - «javob bermadi» bir marta — ertaga qayta urinish;
 *   - botda 2 ⭐ (sabab va izoh bilan) — qo'ng'iroq darhol navbatda VA
 *     shikoyat ochiq, 24 soatdan oshgan (eslatma holati);
 *  YAKUNLANGAN
 *   - botda 5 ⭐ va 4 ⭐ — qo'ng'iroq o'zi yopilgan («botda baholadi»);
 *   - operator qo'ng'irog'ida «rozi», «o'rtacha», «norozi» (→ shikoyat
 *     ochiq, mas'ul menejer), ikki marta javob bermadi (yopilgan);
 *  SHIKOYATLAR
 *   - botda 1 ⭐ + qo'ng'iroqda «norozi» → bitta shikoyat, «bepul qayta
 *     yuvish» bilan yopilgan; «asossiz» bilan yopilgan; botda 3 ⭐ izohsiz
 *     (jim baho — 30 daqiqadan keyin shikoyat bo'lgan);
 *  NATIJALAR uchun — oxirgi 25 kunda yana botdagi baholar va qo'ng'iroqlar.
 *
 * FAQAT LOKAL (`NODE_ENV=production` da rad etadi). Qayta ishga tushirilsa
 * o'zi yaratganini o'chirib qaytadan yozadi.
 */
import { NestFactory } from '@nestjs/core';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module';
import {
  CustomerCallLogType,
  OrderFulfillmentMode,
  OrderLifecycleStatus,
  OrderLogisticsMode,
  OrderType,
  UserRole,
  WorkLogRole,
} from '../src/common/enums';
import { OrderNumberService } from '../src/common/services/order-number.service';
import { Order } from '../src/entities/order.entity';
import { OrderItem } from '../src/entities/order-item.entity';
import { Service } from '../src/entities/service.entity';
import { User } from '../src/entities/user.entity';

const DEMO_ADMIN_PHONE = '+998901234567';
const MARK = 'Demo: sifat';
const MIN = 60_000;
const HOUR = 3_600_000;
const DAY = 86_400_000;

async function main() {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('Bu skript faqat lokal uchun — production bazaga yozmaydi.');
  }
  const app = await NestFactory.createApplicationContext(AppModule, { logger: ['error', 'warn'] });
  try {
    const ds = app.get(DataSource);
    const numbers = app.get(OrderNumberService);
    const admin = await ds.getRepository(User).findOne({
      where: { phone: DEMO_ADMIN_PHONE, role: UserRole.COMPANY_ADMIN },
    });
    if (!admin?.companyId) throw new Error('Demo korxona topilmadi — avval npm run db:reset.');
    const companyId = admin.companyId;
    const staff = await ds.getRepository(User).find({ where: { companyId, isActive: true } });
    const byRole = (r: UserRole) => staff.filter((u) => u.role === r);
    const washers = byRole(UserRole.WASHER);
    const packagers = byRole(UserRole.PACKAGER);
    const drivers = byRole(UserRole.DRIVER);
    const operators = byRole(UserRole.OPERATOR);
    const manager = byRole(UserRole.MANAGER)[0] ?? admin;
    const dilnoza = operators.find((u) => u.fullName.startsWith('Dilnoza')) ?? operators[0] ?? admin;
    const jasur = operators.find((u) => u.fullName.startsWith('Jasur')) ?? operators[1] ?? dilnoza;
    if (!washers.length || !drivers.length) throw new Error('Demo yuvuvchi/haydovchi topilmadi.');
    const services = await ds.getRepository(Service).find({ where: { companyId, isActive: true } });
    const gilam = services.find((s) => s.name.startsWith('Gilam')) ?? services[0];

    // ── 1. Avvalgi demo ma'lumotni tozalash ──
    const old: string[] = (
      await ds.query(`SELECT id FROM customers WHERE company_id = $1 AND source_note = $2`, [companyId, MARK])
    ).map((r: { id: string }) => r.id);
    if (old.length) {
      const orderIds: string[] = (
        await ds.query(`SELECT id FROM orders WHERE customer_id = ANY($1::uuid[])`, [old])
      ).map((r: { id: string }) => r.id);
      await ds.query(`DELETE FROM quality_complaints WHERE customer_id = ANY($1::uuid[])`, [old]);
      await ds.query(`DELETE FROM customer_call_logs WHERE customer_id = ANY($1::uuid[])`, [old]);
      await ds.query(`DELETE FROM customer_follow_ups WHERE customer_id = ANY($1::uuid[])`, [old]);
      if (orderIds.length) {
        await ds.query(`DELETE FROM order_item_work_logs WHERE order_id = ANY($1::uuid[])`, [orderIds]);
        await ds.query(`DELETE FROM order_activity_logs WHERE order_id = ANY($1::uuid[])`, [orderIds]);
        await ds.query(`DELETE FROM event_outbox WHERE payload->>'orderId' = ANY($1::text[])`, [orderIds]).catch(() => undefined);
        await ds.query(`DELETE FROM order_items WHERE order_id = ANY($1::uuid[])`, [orderIds]);
        await ds.query(`DELETE FROM orders WHERE id = ANY($1::uuid[])`, [orderIds]);
      }
      await ds.query(`DELETE FROM customers WHERE id = ANY($1::uuid[])`, [old]);
    }

    const now = Date.now();
    /** `d` kun oldin, Toshkent soati `h` da. */
    const at = (d: number, h: number, m = 0) => {
      const base = new Date(now - d * DAY);
      return new Date(Date.UTC(base.getUTCFullYear(), base.getUTCMonth(), base.getUTCDate(), h - 5, m));
    };
    let seq = 0;
    let phoneSeq = 8100000;

    const customer = async (name: string, bot: boolean) => {
      phoneSeq += 17;
      const phone = `+99890${phoneSeq}`;
      const [row] = await ds.query(
        `INSERT INTO customers (company_id, full_name, phone_number, source, source_note, created_at, telegram_chat_id)
         VALUES ($1, $2, $3, 'instagram', $4, now() - interval '60 days', $5) RETURNING id`,
        [companyId, name, phone, MARK, bot ? `95${phoneSeq}` : null],
      );
      return { id: row.id as string, name, phone };
    };

    const order = async (
      c: { id: string },
      deliveredAt: Date,
      rating?: { stars: number; reason?: string; comment?: string },
      handover?: 'ok' | 'objection',
    ) => {
      seq += 1;
      const orderNumber = await numbers.getNextOrderNumber(companyId);
      const qty = 8 + (seq % 12);
      const total = (Number(gilam.pricePerUnit) * qty).toFixed(2);
      const washer = washers[seq % washers.length];
      // Bitta yuvuvchida shikoyat ko'proq bo'lsin — «kimning ishiga» ko'rinsin.
      const packager = packagers.length ? packagers[seq % packagers.length] : null;
      const driver = drivers[seq % drivers.length];
      const delivery = drivers[(seq + 1) % drivers.length];
      const createdAt = new Date(deliveredAt.getTime() - 3 * DAY);
      const o = await ds.getRepository(Order).save(
        ds.getRepository(Order).create({
          companyId,
          orderNumber,
          customerId: c.id,
          operatorId: dilnoza.id,
          status: OrderLifecycleStatus.COMPLETED,
          orderType: OrderType.STANDARD,
          fulfillmentMode: OrderFulfillmentMode.WORKSHOP,
          pickupMode: OrderLogisticsMode.DRIVER,
          deliveryMode: OrderLogisticsMode.DRIVER,
          subtotalAmount: total,
          totalAmount: total,
          paidAmount: total,
          notes: MARK,
          driverId: driver.id,
          deliveryDriverId: delivery.id,
          deliveredAt,
          ...(rating
            ? {
                customerRating: rating.stars,
                customerRatingReason: rating.reason ?? null,
                customerRatingComment: rating.comment ?? null,
                customerRatedAt: new Date(Math.min(deliveredAt.getTime() + 2 * HOUR, now - 5 * MIN)),
              }
            : {}),
        } as Partial<Order>),
      );
      await ds.query(`UPDATE orders SET created_at = $2::timestamptz WHERE id = $1`, [o.id, createdAt.toISOString()]);
      // Ikki buyum: birinchisini ba'zan IKKI yuvuvchi (60/40) — shikoyat
      // ulush bo'yicha bo'linishi ko'rinsin.
      const items: OrderItem[] = [];
      for (let n = 1; n <= 2; n++) {
        items.push(
          await ds.getRepository(OrderItem).save(
            ds.getRepository(OrderItem).create({
              companyId,
              orderId: o.id,
              serviceId: gilam.id,
              shortId: numbers.buildShortId(orderNumber, n),
              quantity: n === 1 ? qty : 6,
              unitPrice: Number(gilam.pricePerUnit).toFixed(2),
              itemStatus: OrderLifecycleStatus.COMPLETED,
              ...(packager ? { packagerId: packager.id } : {}),
            } as Partial<OrderItem>),
          ),
        );
      }
      const coWasher = washers.length > 1 && seq % 3 === 0 ? washers[(seq + 1) % washers.length] : null;
      const work: { item: OrderItem; uid: string; role: WorkLogRole; share: number }[] = [
        { item: items[0], uid: washer.id, role: WorkLogRole.WASHER, share: coWasher ? 0.6 : 1 },
        ...(coWasher ? [{ item: items[0], uid: coWasher.id, role: WorkLogRole.WASHER, share: 0.4 }] : []),
        { item: items[1], uid: washers[(seq + 2) % washers.length].id, role: WorkLogRole.WASHER, share: 1 },
      ];
      if (packager) {
        for (const it of items) work.push({ item: it, uid: packager.id, role: WorkLogRole.PACKAGER, share: 1 });
      }
      for (const w of work) {
        await ds.query(
          `INSERT INTO order_item_work_logs (company_id, order_item_id, order_id, worker_id, role, share, completed_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7::timestamptz)`,
          [companyId, w.item.id, o.id, w.uid, w.role, w.share, new Date(deliveredAt.getTime() - DAY).toISOString()],
        );
      }
      if (handover) {
        await ds.query(
          `UPDATE orders SET handover_check = $2, handover_check_by_id = $3, handover_check_at = $4::timestamptz WHERE id = $1`,
          [o.id, handover, delivery.id, deliveredAt.toISOString()],
        );
      }
      (o as Order & { itemIds: string[]; deliveryDriver: User }).itemIds = items.map((i) => i.id);
      (o as Order & { deliveryDriver: User }).deliveryDriver = delivery;
      return o as Order & { itemIds: string[]; deliveryDriver: User };
    };

    const followUp = async (
      c: { id: string },
      o: { id: string },
      f: {
        scheduledAt: Date;
        done?: { at: Date; satisfaction: string | null; complaint?: boolean; by: string | null; note?: string; reason?: string; rating?: number };
      },
    ) => {
      const [row] = await ds.query(
        `INSERT INTO customer_follow_ups
           (company_id, customer_id, order_id, kind, scheduled_at, status, satisfaction,
            has_complaint, outcome_note, completed_at, operator_id, reason_category, rating)
         VALUES ($1, $2, $3, 'quality', $4::timestamptz, $5, $6, $7, $8, $9::timestamptz, $10, $11, $12) RETURNING id`,
        [
          companyId,
          c.id,
          o.id,
          f.scheduledAt.toISOString(),
          f.done ? 'completed' : 'pending',
          f.done?.satisfaction ?? null,
          !!f.done?.complaint,
          f.done?.note ?? null,
          f.done?.at.toISOString() ?? null,
          f.done?.by ?? null,
          f.done?.reason ?? null,
          // Operator qo'ng'irog'i ham 1–5 shkalada.
          f.done?.by && f.done.satisfaction
            ? (f.done.rating ?? { satisfied: 5, neutral: 3, dissatisfied: 2 }[f.done.satisfaction] ?? null)
            : null,
        ],
      );
      return row.id as string;
    };

    const callLog = async (
      c: { id: string; phone: string },
      o: { id: string },
      fid: string,
      type: CustomerCallLogType,
      by: string,
      when: Date,
      note?: string,
    ) => {
      await ds.query(
        `INSERT INTO customer_call_logs
           (company_id, customer_id, operator_id, type, phone_number, notes, order_id, follow_up_id, created_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::timestamptz)`,
        [companyId, c.id, by, type, c.phone, note ?? null, o.id, fid, when.toISOString()],
      );
    };

    const complaint = async (
      c: { id: string },
      o: { id: string },
      x: {
        createdAt: Date;
        reason: string | null;
        botRating?: number;
        botComment?: string | null;
        call?: { by: User; note: string; at: Date };
        owner?: User;
        resolved?: { resolution: string; note: string | null; by: User; at: Date };
        itemIds?: string[];
        handover?: { by: User; note: string; at: Date };
        saidOk?: boolean;
      },
    ) => {
      const log: Record<string, unknown>[] = [];
      if (x.handover) {
        log.push({ at: x.handover.at.toISOString(), kind: 'handover', byId: x.handover.by.id, byName: x.handover.by.fullName, text: x.handover.note });
      }
      if (x.botRating) {
        log.push({ at: x.createdAt.toISOString(), kind: 'bot', byId: null, byName: null, rating: x.botRating, text: x.botComment ?? null });
      }
      if (x.call) {
        log.push({ at: x.call.at.toISOString(), kind: 'call', byId: x.call.by.id, byName: x.call.by.fullName, text: x.call.note });
      }
      if (x.owner) {
        log.push({ at: new Date(x.createdAt.getTime() + 2 * HOUR).toISOString(), kind: 'assigned', byId: admin.id, byName: admin.fullName, text: x.owner.fullName });
      }
      if (x.resolved) {
        log.push({ at: x.resolved.at.toISOString(), kind: 'resolved', byId: x.resolved.by.id, byName: x.resolved.by.fullName, text: x.resolved.note });
      }
      await ds.query(
        `INSERT INTO quality_complaints
           (company_id, order_id, customer_id, status, reason, bot_rating, from_bot, from_call, log,
            owner_id, owner_at, resolution, resolution_note, resolved_by_id, resolved_at, created_at,
            item_ids, from_staff, handover_said_ok)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9::jsonb, $10, $11::timestamptz, $12, $13, $14, $15::timestamptz, $16::timestamptz,
                 $17::jsonb, $18, $19)`,
        [
          companyId,
          o.id,
          c.id,
          x.resolved ? 'resolved' : 'open',
          x.reason,
          x.botRating ?? null,
          !!x.botRating,
          !!x.call,
          JSON.stringify(log),
          x.owner?.id ?? x.resolved?.by.id ?? null,
          x.owner || x.resolved ? new Date(x.createdAt.getTime() + 2 * HOUR).toISOString() : null,
          x.resolved?.resolution ?? null,
          x.resolved?.note ?? null,
          x.resolved?.by.id ?? null,
          x.resolved?.at.toISOString() ?? null,
          x.createdAt.toISOString(),
          JSON.stringify(x.itemIds ?? []),
          !!x.handover,
          !!x.saidOk,
        ],
      );
    };

    // ── 2. QO'NG'IROQ NAVBATI ──
    {
      const c = await customer('Nodira Ismoilova', false);
      const o = await order(c, at(1, 16));
      await followUp(c, o, { scheduledAt: at(0, 10) }); // bugun
    }
    {
      const c = await customer('Sanjar Qodirov', false);
      const o = await order(c, at(3, 15));
      await followUp(c, o, { scheduledAt: at(2, 10) }); // muddati o'tgan
    }
    {
      const c = await customer('Feruza Aliyeva', false);
      const o = await order(c, new Date(now - 2 * HOUR));
      await followUp(c, o, { scheduledAt: at(-1, 10) }); // ertaga — hali erta
    }
    {
      const c = await customer('Rustam Mahmudov', false);
      const o = await order(c, at(2, 14));
      const fid = await followUp(c, o, { scheduledAt: at(-1, 10) });
      await callLog(c, o, fid, CustomerCallLogType.QUALITY_UNREACHABLE, jasur.id, at(1, 10, 20));
    }
    {
      const c = await customer('Kamola Nazarova', true);
      const createdAt = new Date(now - 30 * HOUR);
      const o = await order(c, new Date(createdAt.getTime() - 2 * HOUR), {
        stars: 2,
        reason: 'stain',
        comment: 'Gilamdagi dog‘ ketmagan, hidi ham qolgan',
      });
      await followUp(c, o, { scheduledAt: createdAt }); // botdagi past baho — darhol navbatda
      await complaint(c, o, {
        createdAt,
        reason: 'stain',
        botRating: 2,
        botComment: 'Gilamdagi dog‘ ketmagan, hidi ham qolgan',
        itemIds: [o.itemIds[0]],
      });
    }

    // Topshirishda e'tiroz — haydovchi mijoz oldida yozgan, qo'ng'iroq yo'q.
    {
      const c = await customer('Nargiza Toshpo‘latova', false);
      const delivered = new Date(now - 3 * HOUR);
      const o = await order(c, delivered, undefined, 'objection');
      await complaint(c, o, {
        createdAt: delivered,
        reason: 'damaged',
        itemIds: [o.itemIds[1]],
        handover: { by: o.deliveryDriver, note: 'Mijoz chetidagi ipi chiqqanini ko‘rsatdi', at: delivered },
      });
    }
    // Haydovchi «Hammasi joyida» degan, mijoz botda past baho qo'ydi.
    {
      const c = await customer('Bahodir Yusupov', true);
      const created = new Date(now - 20 * HOUR);
      const o = await order(
        c,
        new Date(created.getTime() - 4 * HOUR),
        { stars: 2, reason: 'service', comment: 'Haydovchi qo‘pol gapirdi' },
        'ok',
      );
      await followUp(c, o, { scheduledAt: created });
      await complaint(c, o, {
        createdAt: created,
        reason: 'service',
        botRating: 2,
        botComment: 'Haydovchi qo‘pol gapirdi',
        saidOk: true,
      });
    }

    // ── 3. YAKUNLANGAN QO'NG'IROQLAR ──
    {
      const c = await customer('Malika Saidova', true);
      const o = await order(c, at(2, 12), { stars: 5, comment: 'Juda toza, rahmat!' });
      await followUp(c, o, { scheduledAt: at(1, 10), done: { at: at(2, 14), satisfaction: 'satisfied', by: null } });
    }
    {
      const c = await customer('Doniyor Rasulov', true);
      const o = await order(c, at(4, 12), { stars: 4 });
      await followUp(c, o, { scheduledAt: at(3, 10), done: { at: at(4, 15), satisfaction: 'satisfied', by: null } });
    }
    {
      const c = await customer('Gulnoza Tursunova', false);
      const o = await order(c, at(3, 13));
      const fid = await followUp(c, o, { scheduledAt: at(2, 10), done: { at: at(2, 10, 30), satisfaction: 'satisfied', by: dilnoza.id, note: 'Hammasidan mamnun' } });
      await callLog(c, o, fid, CustomerCallLogType.QUALITY_SATISFIED, dilnoza.id, at(2, 10, 30), 'Hammasidan mamnun');
    }
    {
      const c = await customer('Akmal Ergashev', false);
      const o = await order(c, at(5, 13));
      const fid = await followUp(c, o, { scheduledAt: at(4, 10), done: { at: at(4, 11), satisfaction: 'neutral', by: jasur.id, note: 'Yaxshi, lekin biroz kech' } });
      await callLog(c, o, fid, CustomerCallLogType.QUALITY_NEUTRAL, jasur.id, at(4, 11), 'Yaxshi, lekin biroz kech');
    }
    {
      const c = await customer('Shoxrux Rahimov', false);
      const o = await order(c, at(2, 11));
      const fid = await followUp(c, o, {
        scheduledAt: at(1, 10),
        done: { at: at(1, 10, 40), satisfaction: 'dissatisfied', complaint: true, by: dilnoza.id, note: 'Ikki kun kech olib kelishdi', reason: 'late' },
      });
      await callLog(c, o, fid, CustomerCallLogType.QUALITY_COMPLAINT, dilnoza.id, at(1, 10, 40), 'Ikki kun kech olib kelishdi');
      await complaint(c, o, {
        createdAt: at(1, 10, 40),
        reason: 'late',
        call: { by: dilnoza, note: 'Ikki kun kech olib kelishdi', at: at(1, 10, 40) },
        owner: manager,
      });
    }
    {
      const c = await customer('Umida Xolmatova', false);
      const o = await order(c, at(6, 12));
      const fid = await followUp(c, o, { scheduledAt: at(5, 10), done: { at: at(4, 11), satisfaction: null, by: jasur.id } });
      await callLog(c, o, fid, CustomerCallLogType.QUALITY_UNREACHABLE, jasur.id, at(5, 10, 15));
      await callLog(c, o, fid, CustomerCallLogType.QUALITY_UNREACHABLE, jasur.id, at(4, 11));
    }

    // ── 4. YOPILGAN VA JIM SHIKOYATLAR ──
    {
      const c = await customer('Otabek Hasanov', true);
      const created = at(8, 18);
      const o = await order(c, at(8, 15), { stars: 1, reason: 'damaged', comment: 'Gilamning cheti yirtilgan' });
      const fid = await followUp(c, o, {
        scheduledAt: created,
        done: { at: at(7, 10), satisfaction: 'dissatisfied', complaint: true, by: dilnoza.id, note: 'Qayta yuvib, chetini tikib berishni so‘radi', reason: 'damaged' },
      });
      await callLog(c, o, fid, CustomerCallLogType.QUALITY_COMPLAINT, dilnoza.id, at(7, 10));
      await complaint(c, o, {
        createdAt: created,
        reason: 'damaged',
        botRating: 1,
        botComment: 'Gilamning cheti yirtilgan',
        call: { by: dilnoza, note: 'Qayta yuvib, chetini tikib berishni so‘radi', at: at(7, 10) },
        resolved: { resolution: 'rewash', note: 'Bepul qayta yuvildi, cheti tikildi', by: admin, at: at(6, 17) },
      });
    }
    {
      const c = await customer('Barno Yo‘ldosheva', true);
      const created = at(12, 19);
      const o = await order(c, at(12, 16), { stars: 2, reason: 'price', comment: 'Qimmat ekan' });
      await followUp(c, o, { scheduledAt: created, done: { at: at(11, 11), satisfaction: 'neutral', by: jasur.id, note: 'Narx oldindan aytilgan edi' } });
      await complaint(c, o, {
        createdAt: created,
        reason: 'price',
        botRating: 2,
        botComment: 'Qimmat ekan',
        resolved: { resolution: 'unfounded', note: 'Narx qabulda aytilgan va chekda bor', by: manager, at: at(11, 12) },
      });
    }
    {
      const c = await customer('Javlon Mirzayev', true);
      const created = new Date(now - 5 * HOUR);
      const o = await order(c, new Date(created.getTime() - 3 * HOUR), { stars: 3, reason: 'late' });
      await followUp(c, o, { scheduledAt: created });
      await complaint(c, o, { createdAt: created, reason: 'late', botRating: 3 });
    }

    // ── 5. NATIJALAR UCHUN — oxirgi 25 kun ──
    const extra = [
      ['Sevara Karimova', 5], ['Ilhom Ortiqov', 5], ['Mohira Sobirova', 5], ['Aziz Abdullayev', 4],
      ['Dildora Qosimova', 5], ['Farrux Jo‘rayev', 5], ['Nigora Bekmurodova', 4], ['Sardorbek Usmonov', 5],
    ] as const;
    let d = 3;
    for (const [name, stars] of extra) {
      const c = await customer(name, true);
      const o = await order(c, at(d, 13), { stars });
      await followUp(c, o, { scheduledAt: at(d - 1, 10), done: { at: at(d, 15), satisfaction: 'satisfied', by: null } });
      d += 3;
    }
    for (const [name, sat, by] of [
      ['Laylo Rahimova', 'satisfied', dilnoza],
      ['Bobur Nazarov', 'satisfied', dilnoza],
      ['Zilola Ergasheva', 'neutral', jasur],
    ] as const) {
      const c = await customer(name, false);
      const o = await order(c, at(d, 12));
      const fid = await followUp(c, o, { scheduledAt: at(d - 1, 10), done: { at: at(d - 1, 11), satisfaction: sat, by: by.id } });
      await callLog(c, o, fid, sat === 'satisfied' ? CustomerCallLogType.QUALITY_SATISFIED : CustomerCallLogType.QUALITY_NEUTRAL, by.id, at(d - 1, 11));
      d += 2;
    }

    console.log(`Sifat demo tayyor: ${seq} ta buyurtma.`);
  } finally {
    await app.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
