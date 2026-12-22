import { join } from 'path';
import { DataSource } from 'typeorm';
import {
  addDays,
  atMinuteOf,
  workDateOf,
} from '../../common/settings/attendance-rules';
import { forgetWorkshopPace } from '../../common/utils/workshop-pace.query';
import { loadWorkshopItems } from '../../common/utils/workshop-items.query';
import { Company } from '../../entities/company.entity';
import { weekStartOf } from './workshop-flow';
import { loadWorkshopWeek } from './workshop-flow.query';
import {
  forgetFinishedDays,
  loadWorkshopForecast,
} from './workshop-forecast.query';

/**
 * «Tahlil» va «Keyingi kunlar» haqiqiy bazada: jurnal va buyum ustunlaridan
 * yig'ilgan sonlar bir-biriga mos, begona korxona aralashmaydi, qayta yuvish
 * o'tgan haftaning «tayyor bo'ldi» sonini o'zgartirmaydi.
 */
const DB = {
  host: process.env.DB_HOST ?? '127.0.0.1',
  port: Number(process.env.DB_PORT ?? 5433),
  username: process.env.DB_USERNAME ?? 'postgres',
  password: process.env.DB_PASSWORD ?? 'postgres',
  database: `${process.env.TEST_DB_NAME ?? 'cleanet_erp_test'}_workshop_week`,
};
const COMPANY = '77777777-7777-7777-7777-777777777701';
const OTHER = '77777777-7777-7777-7777-777777777702';
const LINE = '77777777-7777-7777-7777-777777777711';
let ds: DataSource;

const monday = weekStartOf(workDateOf(new Date()));
/** Shu haftaning chorshanbasi, tushda. */
const now = atMinuteOf(addDays(monday, 2), 12 * 60);
/** `day` — o'tgan dushanbadan necha kun keyin; `hour` — Toshkent soati. */
const at = (day: number, hour: number) =>
  atMinuteOf(addDays(monday, day - 7), hour * 60);

const q = async (sql: string, params: unknown[]): Promise<string> => {
  const rows: { id: string }[] = await ds.query(sql, params);
  return rows[0]?.id;
};
let seq = 0;

async function company(id: string) {
  await ds.getRepository(Company).save(
    ds.getRepository(Company).create({
      id,
      name: 'Sinov',
      washLines: [{ id: LINE, name: 'Rotor' }],
      attendanceRules: {
        workStart: 540,
        workEnd: 1080,
        workDays: [1, 2, 3, 4, 5, 6],
      },
    }),
  );
  const customer = await q(
    `INSERT INTO customers (company_id, full_name, phone_number)
     VALUES ($1, 'Rustam', '+998900000199') RETURNING id`,
    [id],
  );
  const worker = await q(
    `INSERT INTO users (company_id, full_name, phone, password_hash, role)
     VALUES ($1, 'Umid', $2, 'x', 'washer') RETURNING id`,
    [id, `+9989000${++seq}0102`],
  );
  const service = await q(
    `INSERT INTO services (company_id, name, unit_type, price_per_unit, wash_line_id)
     VALUES ($1, 'Gilam', 'sq_meter', 10000, $2) RETURNING id`,
    [id, LINE],
  );
  const order = (due: Date, readyAt: Date | null, first?: Date) =>
    q(
      `INSERT INTO orders (company_id, customer_id, order_number, total_amount,
                           fulfillment_mode, status, promised_at, original_promised_at, ready_at)
       VALUES ($1, $2, $3, 0, 'workshop', $4, $5, $6, $7) RETURNING id`,
      [
        id,
        customer,
        ++seq,
        readyAt ? 'ready_for_delivery' : 'washing',
        due,
        first ?? null,
        readyAt,
      ],
    );
  const item = async (
    orderId: string,
    status: string,
    queuedAt: Date,
    packagedAt: Date | null,
  ) =>
    q(
      `INSERT INTO order_items (company_id, order_id, service_id, quantity, area,
                                short_id, item_status, queued_at, packaged_at)
       VALUES ($1, $2, $3, 1, 6, $4, $5, $6, $7) RETURNING id`,
      [id, orderId, service, `S${++seq}`, status, queuedAt, packagedAt],
    );
  const log = (
    orderId: string,
    itemId: string,
    role: 'washer' | 'packager',
    times: [Date, Date, Date],
    returnedAt: Date | null = null,
  ) =>
    ds.query(
      `INSERT INTO order_item_work_logs (company_id, order_id, order_item_id, worker_id,
         role, share, status, ready_at, started_at, completed_at, returned_at)
       VALUES ($1, $2, $3, $4, $5, 1, $6, $7, $8, $9, $10)`,
      [
        id,
        orderId,
        itemId,
        worker,
        role,
        returnedAt ? 'returned' : 'counted',
        ...times,
        returnedAt,
      ],
    );
  return { order, item, log };
}

beforeAll(async () => {
  const admin = new DataSource({
    type: 'postgres',
    ...DB,
    database: 'postgres',
  });
  await admin.initialize();
  const exists: unknown[] = await admin.query(
    'SELECT 1 FROM pg_database WHERE datname = $1',
    [DB.database],
  );
  if (!exists.length) await admin.query(`CREATE DATABASE "${DB.database}"`);
  await admin.destroy();
  ds = new DataSource({
    type: 'postgres',
    ...DB,
    entities: [join(__dirname, '../../entities/*.entity.{ts,js}')],
    synchronize: true,
    dropSchema: true,
  });
  await ds.initialize();

  const c = await company(COMPANY);
  // Tarix: uch hafta oldin yozuv boshlangan, 12 ish kuni kuniga 2 tadan.
  for (let i = 0, d = -21; i < 12; d++) {
    if ([0, 6].includes(at(d, 12).getUTCDay())) continue;
    i++;
    for (let n = 0; n < 2; n++) {
      const o = await c.order(at(d, 18), at(d, 15));
      const it = await c.item(o, 'packaged', at(d, 9), at(d, 15));
      await c.log(o, it, 'washer', [at(d, 9), at(d, 9.5), at(d, 11)]);
      await c.log(o, it, 'packager', [at(d, 12), at(d, 13), at(d, 15)]);
    }
  }
  // O'tgan hafta, vaqtida.
  const ok = await c.order(at(1, 18), at(1, 15));
  await c.item(ok, 'packaged', at(0, 10), at(1, 15));
  // Qadoqlash navbatida 16 ish soati turgan, 1 kun kechikkan.
  const slow = await c.order(at(2, 18), at(3, 18));
  const slowItem = await c.item(slow, 'packaged', at(1, 10), at(3, 18));
  await c.log(slow, slowItem, 'washer', [at(1, 10), at(1, 11), at(1, 12)]);
  await c.log(slow, slowItem, 'packager', [at(2, 9), at(3, 16), at(3, 18)]);
  // Muddat surilgan: birinchi va'da bo'yicha kechikkan va hali tayyor emas.
  const moved = await c.order(at(9, 18), null, at(4, 18));
  await c.item(moved, 'queued', at(3, 10), null);
  // O'tgan hafta tayyor bo'lgan, shu hafta qayta yuvishga qaytgan.
  const back = await c.order(at(8, 18), null);
  const backItem = await c.item(back, 'queued', at(7, 10), null);
  await c.log(
    back,
    backItem,
    'washer',
    [at(2, 9), at(2, 10), at(2, 11)],
    at(7, 10),
  );
  await c.log(
    back,
    backItem,
    'packager',
    [at(2, 12), at(2, 13), at(2, 14)],
    at(7, 10),
  );
  // Bekor qilingani.
  const gone = await c.order(at(5, 18), null);
  const goneItem = await c.item(gone, 'cancelled', at(2, 10), null);
  await ds.query(`UPDATE order_items SET cancelled_at = $2 WHERE id = $1`, [
    goneItem,
    at(4, 10),
  ]);
  await ds.query(`UPDATE orders SET status = 'cancelled' WHERE id = $1`, [
    gone,
  ]);
  // Hali olib kelinmagan: tsexning kechikishi emas.
  await c.item(await c.order(at(3, 18), null), 'pending', at(3, 10), null);
  // Ertaga (payshanba) uchta: odatda 2 ta.
  for (let n = 0; n < 3; n++) {
    await c.item(await c.order(at(10, 18), null), 'queued', at(9, 9), null);
  }

  const o = await company(OTHER);
  const alien = await o.order(at(1, 18), at(4, 15));
  await o.item(alien, 'packaged', at(0, 10), at(4, 15));
}, 60_000);

afterAll(() => ds.destroy());
beforeEach(() => {
  forgetWorkshopPace();
  forgetFinishedDays();
});

const load = (week?: string, id = COMPANY) =>
  loadWorkshopWeek(ds.manager, id, week, now);

describe('loadWorkshopWeek', () => {
  it('standart — oxirgi tugagan hafta; sonlar bir-biriga mos', async () => {
    const w = await load();
    expect(w).toMatchObject({
      week: addDays(monday, -7),
      last: true,
      current: false,
      next: monday,
    });
    const { flow } = w;
    // Tarixning shu haftaga tushgani + ok, slow, moved, back, gone.
    expect(flow.arrived - flow.finished).toBe(2);
    expect(flow.removed).toBe(1);
    expect(flow.before + flow.arrived - flow.finished - flow.removed).toBe(
      flow.after,
    );
    expect(flow.after - flow.before).toBe(1);
    expect(flow.days).toHaveLength(6);
  });

  it('keyin qayta yuvishga qaytgani o‘tgan haftada «tayyor» bo‘lib qoladi', async () => {
    const { flow } = await load();
    expect(flow.days[2].finished).toBeGreaterThanOrEqual(1);
    const cur = await load(monday);
    expect(cur.current).toBe(true);
    expect(cur.next).toBeNull();
    // back (qaytgan) va ertangi uchta.
    expect(cur.flow.arrived).toBe(4);
    expect(cur.flow.before).toBe(flow.after);
  });

  it('vaqtida: birinchi va’da bo‘yicha, tayyor emasi ham kechikkan', async () => {
    const w = await load();
    const last = w.onTime.at(-1)!;
    expect(last.week).toBe(w.week);
    expect(last.total - last.onTime).toBe(2);
    if (!w.reasons.ready) throw new Error('sabablar tayyor bo‘lishi kerak');
    expect(w.reasons.rows.reduce((n, r) => n + r.orders.length, 0)).toBe(2);
    expect(w.reasons.rows).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          type: 'wait',
          job: 'pack',
          minutes: 31 * 60,
          usual: 60,
        }),
        expect.objectContaining({ type: 'wait', job: 'wash' }),
      ]),
    );
  });

  it('begona korxona: o‘z sonlari, ish vaqti yozilmagan — sabab o‘rniga izoh', async () => {
    const w = await load(undefined, OTHER);
    expect(w.flow).toMatchObject({
      arrived: 1,
      finished: 1,
      before: 0,
      after: 0,
    });
    expect(w.reasons).toEqual({ ready: false, since: null, from: null });
    expect(w.prev).toBeNull();
  });

  it('kelajakdagi hafta so‘ralsa — joriy hafta', async () => {
    expect((await load(addDays(monday, 30))).week).toBe(monday);
  });
});

describe('loadWorkshopForecast', () => {
  const run = async (id: string) => {
    const { items, pace } = await loadWorkshopItems(ds.manager, id, +now);
    return loadWorkshopForecast(ds.manager, {
      companyId: id,
      now,
      items,
      pace,
      lines: [{ id: LINE, name: 'Rotor' }],
      lineIdOf: (l) => l ?? 'none',
      doneToday: [],
    });
  };

  it('ertangi uchta gilam odatdagi ikkitadan ko‘p', async () => {
    const f = await run(COMPANY);
    expect(f.tomorrow).toBe(true);
    expect(f.lines[0]).toMatchObject({ usual: 2, counts: [2, 3, 0, 0] });
    expect(f.lines[0].warning).toMatchObject({ day: 1, excess: 1 });
  });

  it('tarix kam — «odatda» aytilmaydi', async () => {
    const f = await run(OTHER);
    expect(f.lines[0]).toMatchObject({
      usual: null,
      daysKnown: 1,
      warning: null,
    });
  });
});
