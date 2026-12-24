import { join } from 'path';
import { DataSource } from 'typeorm';
import { UserRole } from '../../../common/enums';
import type { AuthUser } from '../../../common/interfaces/auth.interface';
import { AssistantReminder } from '../../../entities/assistant-reminder.entity';
import { AssistantWatch } from '../../../entities/assistant-watch.entity';
import { Order } from '../../../entities/order.entity';
import { AssistantAlertsService } from './assistant-alerts.service';
import { ReportUnavailable } from './assistant-report.service';
import { loadDayPlan, planCounts } from '../tools/day-plan.query';
import { AssistantReminderService } from './assistant-reminder.service';
import { AssistantWatchService } from './assistant-watch.service';

/** Takror, hamkasbga eslatma va «tayyor bo'lganda» — haqiqiy bazada. */
const DB = {
  host: process.env.DB_HOST ?? '127.0.0.1',
  port: Number(process.env.DB_PORT ?? 5433),
  username: process.env.DB_USERNAME ?? 'postgres',
  password: process.env.DB_PASSWORD ?? 'postgres',
  database: `${process.env.TEST_DB_NAME ?? 'cleanet_erp_test'}_ai_reminders`,
};

let ds: DataSource;
let reminders: AssistantReminderService;
let watches: AssistantWatchService;
let alerts: AssistantAlertsService;
let boss: AuthUser;
let washer: AuthUser;
let companyId: string;
const deliver = jest.fn();
const build = jest.fn();

/** Majburiy ustunlarni o'zi to'ldirib qo'yadi — sxema o'zgarsa sinmasin. */
async function insert(
  table: string,
  values: Record<string, unknown>,
): Promise<string> {
  const cols: { column_name: string; data_type: string; udt_name: string }[] =
    await ds.query(
      `SELECT column_name, data_type, udt_name FROM information_schema.columns
        WHERE table_name = $1 AND table_schema = 'public'
          AND is_nullable = 'NO' AND column_default IS NULL`,
      [table],
    );
  const row: Record<string, unknown> = { ...values };
  for (const c of cols) {
    if (c.column_name in row) continue;
    row[c.column_name] = /char|text/.test(c.data_type)
      ? `x${Math.round(Math.random() * 1e8)}`
      : /timestamp|date/.test(c.data_type)
        ? new Date()
        : c.data_type === 'boolean'
          ? false
          : 0;
  }
  const keys = Object.keys(row);
  const [r]: { id: string }[] = await ds.query(
    `INSERT INTO "${table}" (${keys.map((k) => `"${k}"`).join(', ')})
     VALUES (${keys.map((_, i) => `$${i + 1}`).join(', ')}) RETURNING id`,
    keys.map((k) => row[k]),
  );
  return r.id;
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
    entities: [join(__dirname, '../../../entities/*.entity.{ts,js}')],
    synchronize: true,
    dropSchema: true,
  });
  await ds.initialize();
  const notifications = { deliver } as never;
  reminders = new AssistantReminderService(
    ds,
    ds.getRepository(AssistantReminder),
    notifications,
    { build } as never,
  );
  watches = new AssistantWatchService(
    ds,
    ds.getRepository(AssistantWatch),
    ds.getRepository(Order),
    notifications,
  );
  alerts = new AssistantAlertsService(reminders, watches, {
    listOpen: () => Promise.resolve([]),
  } as never);

  companyId = await insert('companies', { name: 'Test' });
  const make = async (role: UserRole, full_name: string) =>
    ({
      userId: await insert('users', {
        company_id: companyId,
        role,
        full_name,
        is_active: true,
      }),
      companyId,
      role,
    }) as AuthUser;
  boss = await make(UserRole.COMPANY_ADMIN, 'Abbos');
  washer = await make(UserRole.WASHER, 'Umid');
}, 60_000);

beforeEach(async () => {
  deliver.mockReset();
  build.mockReset();
  await ds.query('TRUNCATE assistant_reminders, assistant_watches');
});
afterAll(() => ds?.destroy());

const later = (min: number) => new Date(Date.now() + min * 60_000);
type Row = { due: string; sent_at: Date | null; ahead: boolean };
const row = async (id: string): Promise<Row> => {
  const rows: Row[] = await ds.query(
    `SELECT to_char(due_at AT TIME ZONE 'Asia/Tashkent', 'YYYY-MM-DD HH24:MI') AS due,
            sent_at, due_at > now() AS ahead FROM assistant_reminders WHERE id = $1`,
    [id],
  );
  return rows[0];
};
const setDue = (id: string, sql: string) =>
  ds.query(`UPDATE assistant_reminders SET due_at = ${sql} WHERE id = $1`, [
    id,
  ]);

describe('takrorlanadigan eslatma', () => {
  it('xabar bir marta ketadi, vaqti keyingi kelajakdagisiga suriladi', async () => {
    const { id } = await reminders.create(
      { text: 'Kassani yop', dueAt: later(5), repeat: 'daily' },
      boss,
    );
    // Server uch kun to'xtab turgan: uchta emas, bitta xabar.
    await setDue(id, `now() - interval '3 days 1 minute'`);
    await Promise.all([reminders.sendDue(), reminders.sendDue()]);
    await reminders.sendDue();
    expect(deliver).toHaveBeenCalledTimes(1);
    expect(await row(id)).toMatchObject({ sent_at: null, ahead: true });
    const [[, [n]]] = deliver.mock.calls as [string, [{ data: object }]][];
    expect(n.data).toMatchObject({ alertKind: 'reminder', alertId: id });
  });

  it('oylik: 31-yanvar → 28-fevral → 31-mart, soati o‘zgarmaydi', async () => {
    const { id } = await reminders.create(
      { text: 'Ijara', dueAt: later(5), repeat: 'monthly', repeatDay: 31 },
      boss,
    );
    await setDue(id, `timestamptz '2026-01-31 09:00+05'`);
    await reminders.sendDue();
    expect((await row(id)).due).toBe('2026-02-28 09:00');
    await reminders.sendDue();
    expect((await row(id)).due).toBe('2026-03-31 09:00');
  });

  it('haftalik — o‘sha hafta kuni va soat', async () => {
    const { id } = await reminders.create(
      { text: 'Hisobot', dueAt: later(5), repeat: 'weekly' },
      boss,
    );
    await setDue(id, `now() - interval '1 minute'`);
    const before = (await row(id)).due;
    await reminders.sendDue();
    const after = (await row(id)).due;
    expect(Date.parse(after) - Date.parse(before)).toBe(7 * 86_400_000);
  });

  it('dam olish kunida «har ish kuni» jim, navbat suriladi', async () => {
    const today = new Date(Date.now() + 5 * 3_600_000).getUTCDay() || 7;
    await ds.query(`UPDATE companies SET attendance_rules = $1 WHERE id = $2`, [
      JSON.stringify({
        workDays: [1, 2, 3, 4, 5, 6, 7].filter((d) => d !== today),
      }),
      companyId,
    ]);
    const { id } = await reminders.create(
      { text: 'Davomat', dueAt: later(5), repeat: 'workdays' },
      boss,
    );
    await setDue(id, `now() - interval '1 minute'`);
    await reminders.sendDue();
    expect(deliver).not.toHaveBeenCalled();
    expect((await row(id)).ahead).toBe(true);
    await ds.query(
      `UPDATE companies SET attendance_rules = '{}' WHERE id = $1`,
      [companyId],
    );
  });

  it('tahrir: takror berilmasa saqlanadi, null — o‘chadi', async () => {
    const { id } = await reminders.create(
      { text: 'A', dueAt: later(60), repeat: 'weekly' },
      boss,
    );
    const at = (r: object) => ({
      text: 'B',
      dueAt: later(90).toISOString(),
      ...r,
    });
    await alerts.updateReminder(id, at({}), boss);
    expect((await reminders.listOpen(boss))[0].repeat).toBe('weekly');
    await alerts.updateReminder(id, at({ repeat: null }), boss);
    expect((await reminders.listOpen(boss))[0].repeat).toBeNull();
  });
});

describe('o‘zi keladigan hisobot', () => {
  const make = () =>
    reminders.create(
      {
        text: 'kunlik natija',
        dueAt: later(5),
        repeat: 'daily',
        report: 'day_result',
      },
      boss,
    );
  const built = {
    title: 'T',
    body: 'B',
    data: { created: 3 },
    url: '/insights',
  };

  it('raqam yuborish paytida, bazadagi HOZIRGI rol bilan olinadi', async () => {
    build.mockResolvedValue(built);
    const { id } = await make();
    await setDue(id, `now() - interval '1 minute'`);
    await ds.query(`UPDATE users SET role = 'manager' WHERE id = $1`, [
      boss.userId,
    ]);
    await reminders.sendDue();
    await ds.query(`UPDATE users SET role = 'company_admin' WHERE id = $1`, [
      boss.userId,
    ]);
    expect(build).toHaveBeenCalledWith(
      'day_result',
      expect.objectContaining({ userId: boss.userId, role: 'manager' }),
    );
    const [[, [n]]] = deliver.mock.calls as [string, [{ data: object }]][];
    expect(n).toMatchObject({
      title: 'T',
      data: { msg: 'assistant_report_day_result', created: 3, alertId: id },
    });
    expect((await row(id)).ahead).toBe(true);
  });

  it('huquqi yoki ma’lumoti yo‘q bo‘lsa — jim, navbat baribir suriladi', async () => {
    build.mockRejectedValue(new ReportUnavailable('yo‘q'));
    const { id } = await make();
    await setDue(id, `now() - interval '1 minute'`);
    await reminders.sendDue();
    expect(deliver).not.toHaveBeenCalled();
    expect((await row(id)).ahead).toBe(true);
  });
});

describe('kun rejasi', () => {
  it('Toshkent kuni bo‘yicha; mijoz o‘zi olib keladigani va bekor qilingani kirmaydi', async () => {
    const customer = await insert('customers', {
      company_id: companyId,
      full_name: 'Reja',
    });
    const base = { company_id: companyId, customer_id: customer };
    const order = (n: number, v: object) =>
      insert('orders', { ...base, order_number: n, status: 'pending', ...v });
    // Toshkentda 25-dekabr 00:30 (UTC hali 24-dekabr).
    const at = '2026-12-24T19:30:00Z';
    await order(101, { pickup_scheduled_at: at, pickup_mode: 'driver' });
    await order(102, { pickup_scheduled_at: at, pickup_mode: 'customer' });
    await order(103, {
      pickup_scheduled_at: at,
      pickup_mode: 'driver',
      status: 'cancelled',
    });
    await order(104, {
      delivery_scheduled_at: at,
      delivery_mode: 'driver',
      status: 'completed',
    });
    await order(105, {
      on_site_scheduled_at: at,
      fulfillment_mode: 'on_site',
    });
    const rows = await loadDayPlan(ds, companyId, '2026-12-25');
    expect(rows.map((r) => r.order_number).sort()).toEqual([101, 104, 105]);
    expect(planCounts(rows)).toEqual({
      pickups: 1,
      deliveries: 0,
      visits: 1,
      done: 1,
    });
    expect(await loadDayPlan(ds, companyId, '2026-12-24')).toEqual([]);
  });
});

describe('hamkasbga eslatma', () => {
  it('ikkalasi ko‘radi, matnini faqat qo‘ygan odam o‘zgartiradi, chegara unga sanaladi', async () => {
    const { id } = await reminders.create(
      { text: 'Hisobot', dueAt: later(60), forUserId: washer.userId },
      boss,
    );
    expect(await reminders.listOpen(boss)).toMatchObject([
      { id, forName: 'Umid', fromName: null },
    ]);
    expect(await reminders.listOpen(washer)).toMatchObject([
      { id, forName: null, fromName: 'Abbos' },
    ]);
    expect(await alerts.countOpen(washer)).toBe(0);
    expect(await alerts.countOpen(boss)).toBe(1);
    await expect(
      alerts.updateReminder(
        id,
        { text: 'x', dueAt: later(9).toISOString() },
        washer,
      ),
    ).rejects.toThrow();
    await setDue(id, `now() - interval '1 minute'`);
    await reminders.sendDue();
    const [[, [n]]] = deliver.mock.calls as [
      string,
      [Record<string, unknown>],
    ][];
    expect(n).toMatchObject({
      recipientId: washer.userId,
      body: expect.stringContaining('Abbos qo‘ygan eslatma') as string,
      data: { msg: 'assistant_reminder_from', actorName: 'Abbos' },
    });
  });

  it('kelgan eslatma yana eslatiladi — endi o‘ziniki', async () => {
    const { id } = await reminders.create(
      { text: 'Hisobot', dueAt: later(60), forUserId: washer.userId },
      boss,
    );
    await expect(alerts.snooze(id, 60, boss)).rejects.toThrow();
    await alerts.snooze(id, 60, washer);
    expect(
      (await reminders.listOpen(washer)).filter((r) => !r.fromName),
    ).toMatchObject([{ text: 'Hisobot', repeat: null }]);
  });

  it('oluvchi hamkasbining takrorini o‘zi to‘xtatadi, begona — yo‘q', async () => {
    const make = () =>
      reminders.create(
        {
          text: 'X',
          dueAt: later(5),
          repeat: 'daily',
          forUserId: washer.userId,
        },
        boss,
      );
    const { id } = await make();
    const stranger = {
      ...washer,
      userId: '99999999-8888-4888-8888-888888888801',
    };
    await expect(alerts.remove('reminder', id, stranger)).rejects.toThrow();
    await setDue(id, `now() - interval '1 minute'`);
    await reminders.sendDue();
    const [[, [n]]] = deliver.mock.calls as [string, [{ data: object }]][];
    expect(n.data).toMatchObject({ alertKind: 'reminder', alertId: id });
    await alerts.remove('reminder', id, washer);
    expect(await reminders.listOpen(boss)).toEqual([]);
    await alerts.remove('reminder', (await make()).id, boss);
  });

  it('ishdan ketgan odam qo‘ygan takror to‘xtaydi', async () => {
    const { id } = await reminders.create(
      { text: 'X', dueAt: later(5), repeat: 'daily', forUserId: washer.userId },
      boss,
    );
    await setDue(id, `now() - interval '1 minute'`);
    await ds.query(`UPDATE users SET is_active = false WHERE id = $1`, [
      boss.userId,
    ]);
    await reminders.sendDue();
    expect(deliver).not.toHaveBeenCalled();
    await ds.query(`UPDATE users SET is_active = true WHERE id = $1`, [
      boss.userId,
    ]);
    await reminders.sendDue();
    expect(deliver).toHaveBeenCalledTimes(1);
  });
});

describe('buyurtma bosqichga yetganda', () => {
  it('oraliq o‘zgarishda jim, yetganda (sakrab o‘tsa ham) va bekor bo‘lganda — bir xabar', async () => {
    const customer = await insert('customers', {
      company_id: companyId,
      full_name: 'Sardor',
    });
    const order = (n: number) =>
      insert('orders', {
        company_id: companyId,
        customer_id: customer,
        order_number: n,
        status: 'queued',
      });
    const [a, b] = [await order(1), await order(2)];
    const target = 'packaged' as never;
    for (const orderId of [a, b]) {
      await watches.create(
        { orderId, kind: 'reaches', minutes: 30, target },
        washer,
      );
    }
    // Ikki xil bosqich — ikkala kuzatuv qoladi, takrorlangani almashtiriladi.
    await watches.create(
      {
        orderId: a,
        kind: 'reaches',
        minutes: 30,
        target: 'completed' as never,
      },
      washer,
    );
    await watches.create(
      { orderId: a, kind: 'reaches', minutes: 30, target },
      washer,
    );
    expect(await watches.listOpen(washer)).toHaveLength(3);
    const to = (id: string, status: string) =>
      ds.query(`UPDATE orders SET status = $2 WHERE id = $1`, [id, status]);
    await to(a, 'washing');
    await watches.checkDue();
    expect(deliver).not.toHaveBeenCalled();
    await to(a, 'ready_for_delivery');
    await to(b, 'cancelled');
    await watches.checkDue();
    await watches.checkDue();
    expect(deliver).toHaveBeenCalledTimes(2);
    expect(await watches.listOpen(washer)).toMatchObject([
      { orderNumber: 1, target: 'completed' },
    ]);
  });

  it('to‘lansa: qisman to‘lovda jim, to‘liq (kechish bilan ham) to‘langanda bir marta', async () => {
    const customer = await insert('customers', {
      company_id: companyId,
      full_name: 'Kamola',
    });
    const order = (n: number) =>
      insert('orders', {
        company_id: companyId,
        order_number: n,
        customer_id: customer,
        status: 'completed',
        total_amount: 100000,
        paid_amount: 0,
      });
    const [a, b, zero] = [await order(11), await order(12), await order(13)];
    await ds.query(`UPDATE orders SET total_amount = 0 WHERE id = $1`, [zero]);
    for (const orderId of [a, b, zero]) {
      await watches.create(
        { orderId, kind: 'reaches', minutes: 30, target: 'paid' },
        washer,
      );
    }
    const before = deliver.mock.calls.length;
    const pay = (id: string, paid: number, waived = 0) =>
      ds.query(
        `UPDATE orders SET paid_amount = $2, waived_amount = $3 WHERE id = $1`,
        [id, paid, waived],
      );
    await pay(a, 60000);
    await watches.checkDue();
    expect(deliver.mock.calls.length).toBe(before);
    await pay(a, 100000);
    await pay(b, 92000, 8000);
    await watches.checkDue();
    await watches.checkDue();
    const sent = deliver.mock.calls.slice(before) as unknown as Array<
      [string, Array<{ data: { msg: string; orderNumber: number } }>]
    >;
    expect(sent.map((c) => c[1][0].data)).toMatchObject([
      { msg: 'assistant_watch_paid', orderNumber: 11 },
      { msg: 'assistant_watch_paid', orderNumber: 12 },
    ]);
  });
});
