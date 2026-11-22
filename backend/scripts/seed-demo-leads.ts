/**
 * Development: demo korxonada «MIJOZLAR BILAN ISHLASH» ma'lumoti — 70 kunlik
 * murojaatlar, «Murojaatlar», «Bosqichlar», «Jamoa», «Natijalar» va AI
 * tahlilini haqiqatga yaqin raqamlar bilan ko'rish uchun.
 *
 * Ishlatish: npm run db:seed-leads
 *
 * Nimalar bor (hammasi «Demo: murojaat» belgili YANGI mijozlarda):
 *  - ~150 ta murojaat oxirgi 70 kunda: Instagram, Telegram so'rovi va AI
 *    suhbati, javobsiz qo'ng'iroq, operator qo'ng'irog'i, do'konga kelgan;
 *  - natijalar: buyurtma (buyurtma bilan), voz kechdi (sababi bilan), javob
 *    bermadi, boshqa masala, soxta; oxirgi kunlarda ochiqlari: javob
 *    kutayotgan, ishlanayotgan, «Keyinroq» (kelajakda va VAQTI O'TGAN);
 *  - operatorlar: Dilnoza tez javob beradi, Jasur sekin va qayta
 *    qo'ng'iroqlarni o'tkazib yuboradi; tez javobda buyurtma ko'proq;
 *  - oldingi 30 kunda konversiya yuqoriroq (tahlilda «pasaygan»), oxirgi
 *    oyda «narx qimmat» ko'paygan;
 *  - doimiy mijozlar (4 ta buyurtma, ritmi bilan) — bir qismi odatdagi
 *    vaqtida qaytmagan; buyurtmalarga botdagi baholar (izohlar bilan);
 *  - Instagram va Telegram ochiq murojaatlarida yozishma.
 *
 * FAQAT LOKAL (`NODE_ENV=production` da rad etadi). Qayta ishga tushirilsa
 * o'zi yaratganini o'chirib qaytadan yozadi.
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
import { OrderNumberService } from '../src/common/services/order-number.service';
import { Order } from '../src/entities/order.entity';
import { OrderItem } from '../src/entities/order-item.entity';
import { Service } from '../src/entities/service.entity';
import { User } from '../src/entities/user.entity';

const DEMO_ADMIN_PHONE = '+998901234567';
const MARK = 'Demo: murojaat';
const IG_ACCOUNT = '17841400000demo';

const FIRST = [
  'Shahnoza', 'Bobur', 'Madina', 'Akmal', 'Zilola', 'Sanjar', 'Feruza', 'Doniyor', 'Nigora',
  'Ulug‘bek', 'Laylo', 'Jahongir', 'Dildora', 'Otabek', 'Malika', 'Sardorbek', 'Gulnoza',
  'Rustam', 'Kamola', 'Aziz', 'Mohira', 'Javlon', 'Sevara', 'Ilhom', 'Nodira', 'Shoxrux',
  'Barno', 'Farrux', 'Umida', 'Islom',
];
const LAST = [
  'Karimova', 'Abdullayev', 'Xolmatova', 'Rasulov', 'Tursunov', 'Qosimova', 'Mahmudov',
  'Sobirova', 'Ortiqov', 'Hasanova', 'Yo‘ldoshev', 'Nazarova', 'Ergashev', 'Saidova',
  'Rahimov', 'Usmonova', 'Jo‘rayev', 'Aliyeva', 'Mirzayev', 'Bekmurodova',
];
const FEMALE = new Set([
  'Shahnoza', 'Madina', 'Zilola', 'Feruza', 'Nigora', 'Laylo', 'Dildora', 'Malika', 'Gulnoza',
  'Kamola', 'Mohira', 'Sevara', 'Nodira', 'Barno', 'Umida',
]);
const IG_TEXTS = [
  'Assalomu alaykum, gilam yuvish narxi qancha?',
  'Salom, 3x4 gilamni yuvsa bo‘ladimi? Olib ketasizlarmi?',
  'Здравствуйте, сколько стоит стирка ковра 2x3?',
  'Divan yuvasizlarmi? Uyga kelib',
  'Qachon olib ketasiz? Chilonzordaman',
  'Narxlaringiz qimmat emasmi, boshqa joyda 12 ming ekan',
];
const TG_TEXTS = [
  'Gilamni ertaga olib keta olasizmi?',
  'Ko‘rpacha ham yuvasizlarmi?',
  'Qancha vaqtda tayyor bo‘ladi?',
  'Manzilim Yunusobod 4-kvartal',
];
const RATING_COMMENTS: Record<number, string[]> = {
  1: ['Gilamdagi dog‘ ketmagan, hidi qolgan', 'Ikki kun kech olib kelishdi, oldindan aytishmadi'],
  2: ['Kech olib kelishdi', 'Gilamning cheti biroz yirtilgan'],
  3: ['Yaxshi, lekin qimmat', 'Haydovchi kech qoldi'],
  4: ['Yaxshi yuvildi', ''],
  5: ['Juda toza, rahmat!', 'Tez va sifatli', ''],
};

/** Takrorlanadigan tasodif — har ishga tushirishda bir xil ma'lumot. */
function rng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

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
    const dilnoza = staff.find((u) => u.role === UserRole.OPERATOR && u.fullName.startsWith('Dilnoza'));
    const jasur = staff.find((u) => u.role === UserRole.OPERATOR && u.fullName.startsWith('Jasur'));
    const manager = staff.find((u) => u.role === UserRole.MANAGER);
    if (!dilnoza || !jasur) throw new Error('Demo operatorlar (Dilnoza, Jasur) topilmadi.');
    const services = await ds.getRepository(Service).find({ where: { companyId, isActive: true } });
    const svc = (part: string) => services.find((s) => s.name.startsWith(part)) ?? services[0];
    const svcList = [svc('Gilam'), svc('Gilam'), svc('Gilam'), svc('Ko'), svc('Divan'), svc('Parda')];

    // ── 1. Avvalgi demo ma'lumotni tozalash ──
    const oldCustomers: string[] = (
      await ds.query(`SELECT id FROM customers WHERE company_id = $1 AND source_note = $2`, [companyId, MARK])
    ).map((r: { id: string }) => r.id);
    if (oldCustomers.length) {
      const orderIds: string[] = (
        await ds.query(`SELECT id FROM orders WHERE customer_id = ANY($1::uuid[])`, [oldCustomers])
      ).map((r: { id: string }) => r.id);
      const reqIds: string[] = (
        await ds.query(`SELECT id FROM customer_order_requests WHERE customer_id = ANY($1::uuid[])`, [oldCustomers])
      ).map((r: { id: string }) => r.id);
      await ds.query(`DELETE FROM instagram_messages WHERE request_id = ANY($1::uuid[])`, [reqIds]);
      await ds.query(`DELETE FROM telegram_chat_messages WHERE request_id = ANY($1::uuid[])`, [reqIds]);
      await ds.query(`DELETE FROM customer_order_requests WHERE id = ANY($1::uuid[])`, [reqIds]);
      if (orderIds.length) {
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
          await ds.query(`SELECT id FROM order_items WHERE order_id = ANY($1::uuid[])`, [orderIds])
        ).map((r: { id: string }) => r.id);
        for (const r of refs.filter((x) => x.target === 'order_items')) {
          await ds.query(`DELETE FROM "${r.tbl}" WHERE "${r.col}" = ANY($1::uuid[])`, [itemIds]);
        }
        for (const r of refs.filter((x) => x.target === 'orders')) {
          await ds.query(`DELETE FROM "${r.tbl}" WHERE "${r.col}" = ANY($1::uuid[])`, [orderIds]);
        }
        await ds.query(`DELETE FROM order_items WHERE order_id = ANY($1::uuid[])`, [orderIds]);
        await ds.query(`DELETE FROM orders WHERE id = ANY($1::uuid[])`, [orderIds]);
      }
      await ds.query(`DELETE FROM customer_order_requests WHERE customer_id = ANY($1::uuid[])`, [oldCustomers]);
      await ds.query(`DELETE FROM customers WHERE id = ANY($1::uuid[])`, [oldCustomers]);
    }

    const rand = rng(20261121);
    const pick = <T,>(xs: T[]) => xs[Math.floor(rand() * xs.length)];
    const now = Date.now();
    const MIN = 60_000;
    const DAY = 86_400_000;
    /** `d` kun oldin, Toshkent 8:00–21:00 oralig'ida (bugun bo'lsa — hozirdan oldin). */
    const dayTime = (d: number) => {
      const base = new Date(now - d * DAY);
      const tashkentHour = 8 + Math.floor(rand() * 13);
      const t = Date.UTC(base.getUTCFullYear(), base.getUTCMonth(), base.getUTCDate(), tashkentHour - 5, Math.floor(rand() * 60));
      return new Date(Math.min(t, now - 20 * MIN));
    };

    let phoneSeq = 7000000;
    const customerRows: { id: string; name: string; phone: string }[] = [];
    const makeCustomer = async (createdAt: Date, source: string) => {
      // Familiya ism bilan bir jinsda: «Islom Nazarova» chiqmasin.
      const first = pick(FIRST);
      const female = FEMALE.has(first);
      const last = pick(LAST.filter((l) => l.endsWith('a') === female));
      const name = `${first} ${last}`;
      phoneSeq += 1 + Math.floor(rand() * 37);
      const phone = `+99890${String(phoneSeq).padStart(7, '0')}`;
      const [row] = await ds.query(
        `INSERT INTO customers (company_id, full_name, phone_number, source, source_note, created_at, source_asked_at)
         VALUES ($1, $2, $3, $4, $5, $6::timestamptz, $7::timestamptz) RETURNING id`,
        [companyId, name, phone, source, MARK, createdAt.toISOString(), createdAt.toISOString()],
      );
      const c = { id: row.id as string, name, phone };
      customerRows.push(c);
      return c;
    };

    const orderRepo = ds.getRepository(Order);
    const itemRepo = ds.getRepository(OrderItem);
    let ordersMade = 0;
    const makeOrder = async (
      customerId: string,
      createdAt: Date,
      opts: { status?: OrderLifecycleStatus; rating?: number } = {},
    ) => {
      const orderNumber = await numbers.getNextOrderNumber(companyId);
      const s = pick(svcList);
      const qty = s.name.startsWith('Gilam') ? 6 + Math.floor(rand() * 20) : 1 + Math.floor(rand() * 2);
      const total = (Number(s.pricePerUnit) * qty).toFixed(2);
      const status = opts.status ?? OrderLifecycleStatus.COMPLETED;
      const rating = opts.rating;
      const comment = rating ? pick(RATING_COMMENTS[rating]) : '';
      const o = await orderRepo.save(
        orderRepo.create({
          companyId,
          orderNumber,
          customerId,
          operatorId: admin.id,
          status,
          orderType: OrderType.STANDARD,
          fulfillmentMode: OrderFulfillmentMode.WORKSHOP,
          pickupMode: OrderLogisticsMode.DRIVER,
          deliveryMode: OrderLogisticsMode.DRIVER,
          subtotalAmount: total,
          totalAmount: total,
          paidAmount: status === OrderLifecycleStatus.COMPLETED ? total : '0.00',
          notes: MARK,
          createdAt,
          ...(rating
            ? {
                customerRating: rating,
                customerRatingComment: comment || null,
                // Past bahoda — botdagi sabab tugmasi (ko'pincha kechikish).
                customerRatingReason:
                  rating <= 3 ? pick(['late', 'late', 'late', 'stain', 'damaged', 'service', 'price']) : null,
                customerRatedAt: new Date(Math.min(createdAt.getTime() + 4 * DAY, now - MIN)),
              }
            : {}),
        } as Partial<Order>),
      );
      // `created_at` — mintaqasiz ustun: aniq UTC paytdan bazaning o'z
      // mintaqasiga o'giriladi (ilova o'qiganda 5 soat siljimasin).
      await ds.query(`UPDATE orders SET created_at = $2::timestamptz WHERE id = $1`, [
        o.id,
        createdAt.toISOString(),
      ]);
      await itemRepo.save(
        itemRepo.create({
          companyId,
          orderId: o.id,
          serviceId: s.id,
          shortId: numbers.buildShortId(orderNumber, 1),
          quantity: qty,
          unitPrice: Number(s.pricePerUnit).toFixed(2),
          itemStatus: status,
        } as Partial<OrderItem>),
      );
      ordersMade += 1;
      return o;
    };
    const ratingFor = () => {
      const r = rand();
      if (r < 0.55) return 5;
      if (r < 0.8) return 4;
      if (r < 0.88) return 3;
      if (r < 0.95) return 2;
      return 1;
    };

    // ── 2. Doimiy mijozlar: 4 ta yakunlangan buyurtma, ritmi bilan ──
    const regulars: { id: string; name: string; phone: string }[] = [];
    /** Odatdagi vaqtida qaytayotganlar — yangi murojaat faqat shulardan. */
    const active: { id: string; name: string; phone: string }[] = [];
    for (let i = 0; i < 12; i += 1) {
      const gap = 45 + Math.floor(rand() * 60); // har 1,5–3,5 oyda
      // Yarmi odatdagi vaqtida QAYTMAGAN (oxirgi buyurtmadan beri ritmdan 1,6–2,5 baravar ko'p).
      const lapsed = i % 2 === 0;
      const silent = lapsed ? Math.round(gap * (1.6 + rand() * 0.9)) : Math.round(gap * (0.2 + rand() * 0.6));
      const first = silent + gap * 3;
      const c = await makeCustomer(new Date(now - (first + 10) * DAY), pick(['instagram', 'referral', 'telegram']));
      regulars.push(c);
      if (!lapsed) active.push(c);
      for (let k = 0; k < 4; k += 1) {
        const d = first - k * gap + Math.floor(rand() * 7) - 3;
        await makeOrder(c.id, dayTime(Math.max(d, 1)), { rating: rand() < 0.4 ? ratingFor() : undefined });
      }
    }

    // ── 3. Murojaatlar — 70 kun ──
    type Channel = 'instagram' | 'telegram' | 'bot_chat' | 'missed_call' | 'call' | 'walk_in';
    const CHANNELS: [Channel, number][] = [
      ['instagram', 0.34],
      ['telegram', 0.18],
      ['bot_chat', 0.1],
      ['missed_call', 0.16],
      ['call', 0.16],
      ['walk_in', 0.06],
    ];
    const BASE_CONVERSION: Record<Channel, number> = {
      instagram: 0.32, telegram: 0.48, bot_chat: 0.22, missed_call: 0.36, call: 0.62, walk_in: 0.72,
    };
    const channelOf = (): Channel => {
      let r = rand();
      for (const [c, w] of CHANNELS) {
        if ((r -= w) <= 0) return c;
      }
      return 'instagram';
    };
    const DECLINES_OLD = ['price', 'price', 'schedule', 'went_elsewhere', 'not_needed', 'out_of_area', 'other'];
    const DECLINES_NEW = ['price', 'price', 'price', 'price', 'schedule', 'went_elsewhere', 'not_needed'];
    const DEFERS = ['comparing_prices', 'thinking', 'busy_later', 'quantity_pending', 'needed_later'];

    /** Mintaqasiz ustunlar — aniq UTC paytdan o'giriladi. */
    const TZ_FREE = new Set(['created_at', 'updated_at']);
    let reqSeq = 0;
    const counts: Record<string, number> = {};
    const insertRequest = async (f: Record<string, unknown>) => {
      const cols = Object.keys(f);
      const [row] = await ds.query(
        `INSERT INTO customer_order_requests (${cols.map((c) => `"${c}"`).join(', ')})
         VALUES (${cols.map((c, i) => (TZ_FREE.has(c) ? `$${i + 1}::timestamptz` : `$${i + 1}`)).join(', ')}) RETURNING id`,
        cols.map((c) => {
          const v = f[c];
          if (v instanceof Date) return v.toISOString();
          return v !== null && typeof v === 'object' ? JSON.stringify(v) : v;
        }),
      );
      counts[String(f.status)] = (counts[String(f.status)] ?? 0) + 1;
      return row.id as string;
    };

    for (let d = 69; d >= 0; d -= 1) {
      const perDay = d <= 2 ? 5 + Math.floor(rand() * 3) : 2 + Math.floor(rand() * 2);
      for (let k = 0; k < perDay; k += 1) {
        reqSeq += 1;
        const channel = channelOf();
        const created = dayTime(d);
        const returning = rand() < 0.15 && active.length;
        const person = returning
          ? pick(active)
          : await makeCustomer(created, channel === 'walk_in' ? 'referral' : channel === 'call' || channel === 'missed_call' ? 'phone' : channel === 'bot_chat' ? 'telegram' : channel);
        // Kim javob beradi va qanchalik tez.
        const r = rand();
        const op = r < 0.5 ? dilnoza : r < 0.85 ? jasur : (manager ?? admin);
        const fastProfile = op.id === dilnoza.id;
        const minutes =
          channel === 'call' || channel === 'walk_in'
            ? 0
            : fastProfile
              ? rand() < 0.75 ? 1 + rand() * 5 : 5 + rand() * 40
              : rand() < 0.25 ? 2 + rand() * 4 : rand() < 0.55 ? 8 + rand() * 25 : 35 + rand() * 300;
        const firstContact = new Date(created.getTime() + minutes * MIN);
        const speedFactor = minutes <= 5 ? 1.35 : minutes <= 30 ? 1 : 0.55;
        const periodFactor = d >= 30 ? 1.3 : 1; // oldingi oy yaxshiroq edi
        const pConv = Math.min(0.92, BASE_CONVERSION[channel] * speedFactor * periodFactor);

        const base: Record<string, unknown> = {
          company_id: companyId,
          customer_id: person.id,
          customer_name: person.name,
          customer_phone: person.phone,
          source: channel === 'walk_in' ? 'call' : channel,
          channel: channel === 'walk_in' ? 'walk_in' : channel === 'call' ? 'call' : null,
          new_customer: !returning,
          created_at: created,
          updated_at: created,
          services: channel === 'telegram' ? [{ id: svc('Gilam').id, name: svc('Gilam').name }] : [],
          preferred_when: 'agree',
        };
        if (channel === 'instagram') {
          Object.assign(base, {
            instagram_account_id: IG_ACCOUNT,
            instagram_sender_id: `demo_ig_${reqSeq}`,
            instagram_username: `${person.name.split(' ')[0].toLowerCase().replace(/[^a-z]/g, '')}_${reqSeq}`,
          });
        }
        if (channel === 'telegram' || channel === 'bot_chat') base.chat_id = `demo_tg_${reqSeq}`;
        if (channel === 'missed_call') Object.assign(base, { missed_calls: 1 + (rand() < 0.2 ? 1 : 0), last_missed_call_at: created });

        // Oxirgi 6 kun — ochiqlari ko'p (bugun va kecha deyarli hammasi).
        const recent = d <= 6;
        const openChance = d <= 1 ? 0.85 : d <= 3 ? 0.55 : 0.3;
        const roll = rand();
        let id: string;
        if (recent && roll < openChance) {
          // ── Ochiq murojaatlar (oxirgi kunlar) ──
          const kind = rand();
          if (kind < 0.35 && channel !== 'call' && channel !== 'walk_in') {
            // Javob kutmoqda — hech kim gaplashmagan.
            id = await insertRequest({ ...base, status: 'pending' });
          } else if (kind < 0.65) {
            // Ishlanmoqda — mas'ul olgan, gaplashilgan.
            id = await insertRequest({
              ...base, status: 'pending', owner_id: op.id, owner_at: firstContact,
              first_contact_at: firstContact, first_contact_by_id: op.id,
            });
          } else {
            // Keyinroq — kelajakda yoki vaqti o'tgan (Jasurda ko'proq o'tib ketgan).
            // Vaqti o'tgan va'dalar ko'pincha Jasurda — «o'tkazib yuborilgan».
            const overdue = rand() < 0.5 && d >= 1;
            const owner = overdue && rand() < 0.75 ? jasur : op;
            const callbackAt = overdue
              ? new Date(firstContact.getTime() + (3 + rand() * 18) * 60 * MIN)
              : new Date(now + (2 + rand() * 46) * 60 * MIN);
            id = await insertRequest({
              ...base, status: 'pending', owner_id: owner.id, owner_at: firstContact,
              first_contact_at: firstContact, first_contact_by_id: owner.id,
              handled_by_id: owner.id, handled_at: firstContact,
              callback_at: new Date(Math.min(callbackAt.getTime(), overdue ? now - 2 * 60 * MIN : Infinity)),
              defer_reason: pick(DEFERS),
              attempt_log: [{ at: firstContact.toISOString(), byId: owner.id, byName: owner.fullName, result: 'callback' }],
            });
          }
        } else if (rand() < 0.03) {
          id = await insertRequest({ ...base, status: 'fake', handled_by_id: op.id, handled_at: firstContact });
        } else if (rand() < 0.07) {
          id = await insertRequest({
            ...base, status: 'not_order', owner_id: op.id, owner_at: firstContact,
            first_contact_at: firstContact, first_contact_by_id: op.id,
            handled_by_id: op.id, handled_at: firstContact,
            reject_reason: pick(['Buyurtmasi qachon tayyor bo‘lishini so‘radi', 'Shikoyat: gilam kech keldi', 'Ish vaqtini so‘radi']),
          });
        } else if ((channel === 'missed_call' || channel === 'instagram') && rand() < 0.12) {
          const log = [0, 1, 2].map((n) => ({
            at: new Date(firstContact.getTime() + n * 4 * 60 * MIN).toISOString(),
            byId: op.id, byName: op.fullName, result: 'no_answer',
          }));
          id = await insertRequest({
            ...base, status: 'unreachable', owner_id: op.id, owner_at: firstContact,
            handled_by_id: op.id, handled_at: firstContact, attempts: 3, attempt_log: log,
          });
        } else if (rand() < pConv) {
          const order = await makeOrder(person.id, new Date(firstContact.getTime() + 10 * MIN), {
            status: d < 3 ? OrderLifecycleStatus.WASHING : OrderLifecycleStatus.COMPLETED,
            rating: d >= 4 && rand() < 0.45 ? ratingFor() : undefined,
          });
          id = await insertRequest({
            ...base, status: 'converted', order_id: order.id, owner_id: op.id, owner_at: firstContact,
            first_contact_at: firstContact, first_contact_by_id: op.id,
            handled_by_id: op.id, handled_at: new Date(firstContact.getTime() + 10 * MIN),
          });
        } else {
          id = await insertRequest({
            ...base, status: 'declined', owner_id: op.id, owner_at: firstContact,
            first_contact_at: firstContact, first_contact_by_id: op.id,
            handled_by_id: op.id, handled_at: firstContact,
            decline_reason: pick(d < 30 ? DECLINES_NEW : DECLINES_OLD),
          });
        }

        // Yozishma — Instagram va Telegram.
        if (channel === 'instagram') {
          const igsid = base.instagram_sender_id as string;
          await ds.query(
            `INSERT INTO instagram_messages (company_id, mid, ig_account_id, igsid, direction, text, sent_at, request_id)
             VALUES ($1, $2, $3, $4, 'in', $5, $6, $7)`,
            [companyId, `demo_mid_${reqSeq}_1`, IG_ACCOUNT, igsid, pick(IG_TEXTS), created, id],
          );
          const st = (await ds.query(`SELECT first_contact_at FROM customer_order_requests WHERE id = $1`, [id]))[0];
          if (st?.first_contact_at) {
            await ds.query(
              `INSERT INTO instagram_messages (company_id, mid, ig_account_id, igsid, direction, text, sent_at, request_id, sent_by_id, read_at)
               VALUES ($1, $2, $3, $4, 'out', $5, $6, $7, $8, $9)`,
              [companyId, `demo_mid_${reqSeq}_2`, IG_ACCOUNT, igsid,
               'Assalomu alaykum! Gilam yuvish 1 m² — 15 000 so‘m. Telefon raqamingizni qoldirsangiz, operator qo‘ng‘iroq qiladi.',
               st.first_contact_at, id, op.id, st.first_contact_at],
            );
          }
        }
        if (channel === 'telegram' || channel === 'bot_chat') {
          await ds.query(
            `INSERT INTO telegram_chat_messages (company_id, chat_id, direction, text, sent_at, request_id, by_ai)
             VALUES ($1, $2, 'in', $3, $4, $5, false)`,
            [companyId, base.chat_id, pick(TG_TEXTS), created, id],
          );
        }
      }
    }

    console.log(
      `Tayyor: ${reqSeq} ta murojaat, ${customerRows.length} ta mijoz, ${ordersMade} ta buyurtma. Holatlar:`,
      counts,
    );
  } finally {
    await app.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
