import { join } from 'path';
import { DataSource } from 'typeorm';
import { UserRole } from '../../common/enums';
import type { AuthUser } from '../../common/interfaces/auth.interface';
import { AttendanceChallenge } from '../../entities/attendance-challenge.entity';
import { AttendanceEvent } from '../../entities/attendance-event.entity';
import { AttendancePhoto } from '../../entities/attendance-photo.entity';
import { AttendanceRecord } from '../../entities/attendance-record.entity';
import { Company } from '../../entities/company.entity';
import { CompensationBaseRate } from '../../entities/compensation-base-rate.entity';
import { CompensationPlan } from '../../entities/compensation-plan.entity';
import { EmployeePayment } from '../../entities/employee-payment.entity';
import { EmploymentPeriod } from '../../entities/employment-period.entity';
import { Expense } from '../../entities/expense.entity';
import { NotificationReminder } from '../../entities/notification-reminder.entity';
import { OrderItemWorkLog } from '../../entities/order-item-work-log.entity';
import { OrderItem } from '../../entities/order-item.entity';
import { Order } from '../../entities/order.entity';
import { PayrollAdjustment } from '../../entities/payroll-adjustment.entity';
import { PayrollEntry } from '../../entities/payroll-entry.entity';
import { PayrollSettings } from '../../entities/payroll-settings.entity';
import { Payroll } from '../../entities/payroll.entity';
import { Service } from '../../entities/service.entity';
import { StaffLiability } from '../../entities/staff-liability.entity';
import { User } from '../../entities/user.entity';
import { PayrollService } from '../payroll/payroll.service';
import { AttendanceLeaveService } from './attendance-leave.service';
import { AttendanceNotifier } from './attendance-notifier.service';
import { AttendanceService } from './attendance.service';

/**
 * Oldindan yozilgan ta'til — davomat, xabar va PUL bilan birga, haqiqiy
 * bazada. 5–14-yanvar 2027: 10 kun, bitta yakshanba (10-yanvar), 9 ish kuni.
 */
const DB = {
  host: process.env.DB_HOST ?? '127.0.0.1',
  port: Number(process.env.DB_PORT ?? 5433),
  username: process.env.DB_USERNAME ?? 'postgres',
  password: process.env.DB_PASSWORD ?? 'postgres',
  database: `${process.env.TEST_DB_NAME ?? 'cleanet_erp_test'}_attendance_leave`,
};
const FROM = '2027-01-05';
const TO = '2027-01-14';

let ds: DataSource;
let attendance: AttendanceService;
let leaves: AttendanceLeaveService;
let payroll: PayrollService;
let companyId: string;
let boss: AuthUser;
const deliver = jest.fn();

const at = (date: string, time: string) =>
  jest.setSystemTime(new Date(`${date}T${time}:00+05:00`));

async function insert(table: string, values: Record<string, unknown>) {
  const cols: { column_name: string; data_type: string }[] = await ds.query(
    `SELECT column_name, data_type FROM information_schema.columns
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

/** `wage`: `daily_fixed` — har kuni, `daily` — ishlagan kuni, `none` — faqat ish. */
async function worker(
  wage: 'daily_fixed' | 'daily' | 'none',
  role = wage === 'daily_fixed' ? UserRole.OPERATOR : UserRole.WASHER,
): Promise<User> {
  const id = await insert('users', {
    company_id: companyId,
    role,
    full_name: `Xodim ${wage}`,
    is_active: true,
  });
  await ds.query(
    `UPDATE users SET created_at = '2026-12-01T04:00:00Z' WHERE id = $1`,
    [id],
  );
  await insert('employment_periods', {
    company_id: companyId,
    worker_id: id,
    started_on: '2026-12-01',
  });
  await insert('compensation_plans', {
    company_id: companyId,
    worker_id: id,
    wage_type: wage,
    daily_rate: wage === 'none' ? 0 : 120000,
  });
  return ds.getRepository(User).findOneByOrFail({ id });
}

const give = (
  u: User,
  paid: boolean | null,
  extra: Partial<Parameters<AttendanceLeaveService['create']>[1]> = {},
) =>
  leaves.create(boss, {
    userId: u.id,
    kind: 'vacation',
    from: FROM,
    to: TO,
    paid,
    ...extra,
  });

/** Yanvarning 1–20-kunlari uchun asosiy haq. */
const base = async (u: User) =>
  (await payroll.getWorkforceValuation('2027-01-01', '2027-01-20')).find(
    (r) => r.workerId === u.id,
  )?.baseAmount ?? 0;

const days = async (u: User, from: string, to: string) =>
  (await attendance.timesheet(companyId, from, to, u.id)).rows[0].days;

type Sent = { type: string; recipientId: string; data: { msg: string } };
const sent = (type: RegExp) =>
  (deliver.mock.calls as [string, Sent[]][])
    .flatMap((c) => c[1])
    .filter((n) => type.test(n.type));

async function checkIn(u: User) {
  return attendance.mark({
    ctx: await attendance.loadCompany(companyId),
    user: u,
    direction: 'in',
    source: 'kiosk',
    geo: null,
  });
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
  jest.useFakeTimers({
    doNotFake: [
      'nextTick',
      'setImmediate',
      'clearImmediate',
      'setTimeout',
      'clearTimeout',
      'setInterval',
      'clearInterval',
      'queueMicrotask',
      'hrtime',
      'performance',
    ],
  });
  const notifier = new AttendanceNotifier(
    ds.getRepository(User),
    ds.getRepository(NotificationReminder),
    { deliver } as never,
  );
  const audit = { record: () => Promise.resolve() } as never;
  attendance = new AttendanceService(
    ds.getRepository(AttendanceRecord),
    ds.getRepository(AttendanceChallenge),
    ds.getRepository(AttendancePhoto),
    ds.getRepository(AttendanceEvent),
    ds.getRepository(User),
    ds.getRepository(Company),
    ds.getRepository(EmploymentPeriod),
    {
      engineReady: () => true,
      hasProfile: () => Promise.resolve(true),
      companyEmbeddings: () => Promise.resolve([]),
    } as never,
    audit,
    notifier,
    { assert: () => Promise.resolve() } as never,
  );
  const none = {} as never;
  payroll = new PayrollService(
    ds.getRepository(PayrollSettings),
    ds.getRepository(CompensationPlan),
    ds.getRepository(CompensationBaseRate),
    ds.getRepository(EmploymentPeriod),
    ds.getRepository(Payroll),
    ds.getRepository(PayrollEntry),
    ds.getRepository(OrderItemWorkLog),
    ds.getRepository(OrderItem),
    ds.getRepository(Order),
    ds.getRepository(User),
    ds.getRepository(Expense),
    ds.getRepository(EmployeePayment),
    ds.getRepository(PayrollAdjustment),
    ds.getRepository(StaffLiability),
    ds.getRepository(Service),
    {
      requireCompanyId: () => companyId,
      getCompanyId: () => companyId,
    } as never,
    ds,
    none,
    none,
    none,
    none,
    none,
    none,
    none,
    none,
    none,
    none,
    none,
  );
  leaves = new AttendanceLeaveService(ds, payroll, audit, notifier);
}, 120_000);

beforeEach(async () => {
  deliver.mockReset();
  at('2027-01-02', '10:00');
  companyId = await insert('companies', { name: 'Test', is_active: true });
  await ds.getRepository(Company).update(
    { id: companyId },
    {
      attendanceEnabled: true,
      attendanceEnabledAt: new Date('2026-12-01T02:00:00Z'),
    },
  );
  boss = {
    userId: await insert('users', {
      company_id: companyId,
      role: UserRole.COMPANY_ADMIN,
      full_name: 'Rahbar',
      is_active: true,
    }),
    companyId,
    role: UserRole.COMPANY_ADMIN,
    fullName: 'Rahbar',
  } as AuthUser;
});

afterAll(async () => {
  jest.useRealTimers();
  await ds?.destroy();
});

describe('ish haqi', () => {
  it('har kuni maosh: haqsiz ta’til yakshanba bilan 10 kun yozilmaydi', async () => {
    const u = await worker('daily_fixed');
    at('2027-01-20', '20:00');
    expect(await base(u)).toBe(20 * 120000);
    at('2027-01-02', '10:00');
    await give(u, false);
    at('2027-01-20', '20:00');
    expect(await base(u)).toBe(10 * 120000);
  });

  it('har kuni maosh: haqli ta’til hech narsani o‘zgartirmaydi', async () => {
    const u = await worker('daily_fixed');
    await give(u, true);
    at('2027-01-20', '20:00');
    expect(await base(u)).toBe(20 * 120000);
  });

  it('ishlagan kuni maosh: haqli ta’til 9 ish kunini qo‘shadi, haqsiz — hech narsa', async () => {
    const paid = await worker('daily');
    const unpaid = await worker('daily');
    await give(paid, true);
    await give(unpaid, false);
    at('2027-01-20', '20:00');
    expect(await base(paid)).toBe(9 * 120000);
    expect(await base(unpaid)).toBe(0);
  });

  it('kelajak kun hali yozilmaydi', async () => {
    const u = await worker('daily');
    await give(u, true);
    at('2027-01-07', '20:00');
    expect(await base(u)).toBe(3 * 120000);
  });

  it('ta’til kuni kelgan bo‘lsa o‘sha kun yoziladi va kechikish yo‘q', async () => {
    const u = await worker('daily_fixed');
    await give(u, false);
    at('2027-01-12', '11:00');
    await checkIn(u);
    at('2027-01-20', '20:00');
    expect(await base(u)).toBe(11 * 120000);
    const [day] = await days(u, '2027-01-12', '2027-01-12');
    expect(day).toMatchObject({ state: 'present', late: false });
  });

  it('erta qaytganda qisqartirilsa pul qaytadan yoziladi; bekor qilinsa hammasi', async () => {
    const u = await worker('daily_fixed');
    const { leaves: list } = await give(u, false);
    await leaves.update(boss, list[0].id, {
      kind: 'vacation',
      from: FROM,
      to: '2027-01-11',
      paid: false,
    });
    at('2027-01-20', '20:00');
    expect(await base(u)).toBe(13 * 120000);
    await leaves.cancel(boss, list[0].id);
    expect(await base(u)).toBe(20 * 120000);
  });

  it('«Ish kunlari» kalendari ham to‘lanadigan ta’tilni ko‘rsatadi', async () => {
    const u = await worker('daily');
    await give(u, true);
    at('2027-01-20', '20:00');
    const cal = await payroll.getWorkerActivityDays(
      u.id,
      '2027-01-01',
      '2027-01-20',
    );
    expect(cal.dayCount).toBe(9);
    expect(cal.days[0]).toMatchObject({ date: FROM, kinds: ['leave'] });
  });
});

describe('oyna va himoyalar', () => {
  it('natija: kun, ish kuni, summa va qaytish kuni; menejerga summa yo‘q', async () => {
    const u = await worker('daily_fixed');
    const input = { userId: u.id, from: FROM, to: TO };
    expect(await leaves.preview(boss, input)).toMatchObject({
      days: 10,
      workDays: 9,
      basis: 'every',
      amount: 1200000,
      before: null,
      returnsOn: '2027-01-15',
    });
    const manager = { ...boss, role: UserRole.MANAGER };
    expect((await leaves.preview(manager, input)).amount).toBeNull();
    const w = await worker('daily');
    expect(
      await leaves.preview(boss, { ...input, userId: w.id }),
    ).toMatchObject({ basis: 'worked', amount: 1080000 });
  });

  it('haq tanlanmasa saqlanmaydi; kunlik haqi yo‘q xodimda so‘ralmaydi', async () => {
    const u = await worker('daily_fixed');
    await expect(give(u, null)).rejects.toThrow('haq to‘lanadimi');
    const w = await worker('none');
    const { leaves: list } = await give(w, null);
    expect(list[0].paid).toBeNull();
  });

  it('kesishgan ta’til, o‘ziga yozish va teskari sana rad etiladi', async () => {
    const u = await worker('daily_fixed');
    await give(u, true);
    await expect(
      give(u, true, { from: '2027-01-14', to: '2027-01-16' }),
    ).rejects.toThrow('allaqachon yozilgan');
    await expect(
      give(u, true, { from: '2027-01-20', to: '2027-01-18' }),
    ).rejects.toThrow('oldin bo‘lmaydi');
    await expect(
      leaves.create(
        { ...boss, userId: u.id },
        { userId: u.id, kind: 'sick', from: FROM, to: TO, paid: true },
      ),
    ).rejects.toThrow('O‘zingizga');
  });

  it('bir vaqtda ikki marta yozilsa bittasi qoladi', async () => {
    const u = await worker('daily_fixed');
    const results = await Promise.allSettled([give(u, true), give(u, true)]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
  });

  it('ish haqi yopilgan kunga tegilmaydi, keyingi kunlari qisqaradi', async () => {
    const u = await worker('daily_fixed');
    const { leaves: list } = await give(u, false, {
      from: '2026-12-28',
      to: '2027-01-08',
    });
    await insert('payrolls', {
      company_id: companyId,
      status: 'finalized',
      scope: 'period',
      period_from: new Date('2026-11-30T19:00:00Z'),
      period_to: new Date('2026-12-31T18:59:59Z'),
    });
    await expect(leaves.cancel(boss, list[0].id)).rejects.toThrow('yopilgan');
    const after = await leaves.update(boss, list[0].id, {
      kind: 'vacation',
      from: '2026-12-28',
      to: '2027-01-05',
      paid: false,
    });
    expect(after.leaves[0]).toMatchObject({ to: '2027-01-05', editable: true });
  });
});

describe('davomat', () => {
  it('ta’til «kelmadi» emas, yakshanba dam olish kuni, eslatma va xabar yo‘q', async () => {
    const u = await worker('daily_fixed');
    await give(u, false);
    deliver.mockReset();
    at('2027-01-07', '12:00');
    await attendance.scanAbsences();
    // Baza bitta: oldingi testlar korxonasiga ketgan xabar sanalmaydi.
    expect(
      sent(/attendance_(absent|reminder)/).filter((n) =>
        [boss.userId, u.id].includes(n.recipientId),
      ),
    ).toHaveLength(0);
    const list = await days(u, '2027-01-04', '2027-01-11');
    expect(list.map((d) => d.state)).toEqual([
      'absent',
      'excused',
      'excused',
      'excused',
      'excused',
      'excused',
      'day_off',
      'excused',
    ]);
    const board = await attendance.today(companyId);
    expect(board.summary).toMatchObject({ absent: 0, excused: 1 });
    expect(board.rows[0].leave).toMatchObject({
      to: TO,
      paid: false,
      returnsOn: '2027-01-15',
    });
  });

  it('ta’til kuniga «kelmadi» yozilmaydi', async () => {
    const u = await worker('daily_fixed');
    await give(u, true);
    at('2027-01-07', '12:00');
    await expect(
      attendance.upsertManual(boss, {
        userId: u.id,
        workDate: '2027-01-06',
        absenceKind: 'unexcused',
        note: 'sabab',
      }),
    ).rejects.toThrow('ta’til');
  });

  it('xodimga xabar boradi; erta chiqsa rahbarga bir marta', async () => {
    const u = await worker('daily_fixed');
    await give(u, false);
    expect(sent(/leave_set/)).toMatchObject([
      { recipientId: u.id, data: { msg: 'attendance_leave_set_unpaid' } },
    ]);
    at('2027-01-08', '09:00');
    await checkIn(u);
    at('2027-01-09', '09:00');
    await checkIn(u);
    expect(sent(/leave_return/)).toMatchObject([{ recipientId: boss.userId }]);
  });
});
