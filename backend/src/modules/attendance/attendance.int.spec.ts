import { join } from 'path';
import { DataSource } from 'typeorm';
import { OrderActivityType, UserRole } from '../../common/enums';
import type { AuthUser } from '../../common/interfaces/auth.interface';
import type { AttendanceUserSchedule } from '../../common/settings/attendance-rules';
import { AttendanceChallenge } from '../../entities/attendance-challenge.entity';
import { AttendanceEvent } from '../../entities/attendance-event.entity';
import { AttendancePhoto } from '../../entities/attendance-photo.entity';
import { AttendanceRecord } from '../../entities/attendance-record.entity';
import { Company } from '../../entities/company.entity';
import { EmploymentPeriod } from '../../entities/employment-period.entity';
import { NotificationReminder } from '../../entities/notification-reminder.entity';
import { User } from '../../entities/user.entity';
import { AttendanceNotifier } from './attendance-notifier.service';
import { AttendanceService } from './attendance.service';

/**
 * Davomat — haqiqiy bazada, soat surib. 2026-12-29 da topilgan to'qqiz xato
 * shu yerda: birortasi qoidalar testida ko'rinmagan edi, chunki hammasi
 * yozish, o'qish va VAQT tutashgan joyda.
 */
const DB = {
  host: process.env.DB_HOST ?? '127.0.0.1',
  port: Number(process.env.DB_PORT ?? 5433),
  username: process.env.DB_USERNAME ?? 'postgres',
  password: process.env.DB_PASSWORD ?? 'postgres',
  database: `${process.env.TEST_DB_NAME ?? 'cleanet_erp_test'}_attendance`,
};

const NIGHT: AttendanceUserSchedule = { workStart: 22 * 60, workEnd: 6 * 60 };
const INSIDE = { lat: 41.3, lng: 69.2, accuracy: 10 };
const FAR = { lat: 41.35, lng: 69.2, accuracy: 10 };

let ds: DataSource;
let service: AttendanceService;
let companyId: string;
let boss: AuthUser;
const deliver = jest.fn();

/** Toshkent vaqti. */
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

async function worker(
  name: string,
  schedule: AttendanceUserSchedule | null = null,
  created = new Date('2026-11-01T04:00:00Z'),
): Promise<User> {
  const id = await insert('users', {
    company_id: companyId,
    role: UserRole.WASHER,
    full_name: name,
    is_active: true,
    attendance_schedule: schedule ? JSON.stringify(schedule) : null,
  });
  await ds.query(`UPDATE users SET created_at = $2 WHERE id = $1`, [
    id,
    created,
  ]);
  return ds.getRepository(User).findOneByOrFail({ id });
}

/** Jurnal qatori; buyurtmaning o'zi shart emas — bog'lanish tekshirilmaydi. */
async function activity(user: User, createdAt: string) {
  await ds.transaction(async (m) => {
    await m.query(`SET LOCAL session_replication_role = replica`);
    await m.query(
      `INSERT INTO order_activity_logs
         (company_id, order_id, performed_by_id, activity_type, created_at)
       VALUES ($1, '00000000-0000-0000-0000-000000000001', $2, $3,
               $4::timestamptz AT TIME ZONE current_setting('TimeZone'))`,
      [companyId, user.id, OrderActivityType.ORDER_STATUS_CHANGED, createdAt],
    );
  });
}

async function mark(
  user: User,
  direction: 'in' | 'out',
  geo: typeof INSIDE | null = null,
) {
  return service.mark({
    ctx: await service.loadCompany(companyId),
    user,
    direction,
    source: geo ? 'phone' : 'kiosk',
    geo,
  });
}

const kiosk = async (user: User) =>
  service.kioskStepFor(user, (await service.loadCompany(companyId)).rules);

const month = async (user: User, from: string, to: string) =>
  (await service.timesheet(companyId, from, to, user.id)).rows[0];

const day = async (user: User, date: string) =>
  (await month(user, date, date))?.days[0];

const rules = (r: Record<string, unknown>) =>
  service.updateSettings(boss, { rules: r });

type Sent = { type: string; recipientId: string; data?: { names?: string } };
function sent(type: string): Sent[] {
  const calls = deliver.mock.calls as [string, Sent[]][];
  // Baza bitta: oldingi testlar korxonasiga ketgan xabar sanalmaydi.
  return calls
    .flatMap((c) => c[1])
    .filter((n) => n.type === type && n.recipientId === boss.userId);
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
  // Faqat SANA soxta — baza ulanishi haqiqiy taymerlar bilan ishlaydi.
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
  service = new AttendanceService(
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
    { record: () => Promise.resolve() } as never,
    new AttendanceNotifier(
      ds.getRepository(User),
      ds.getRepository(NotificationReminder),
      { deliver } as never,
    ),
    { assert: () => Promise.resolve() } as never,
  );
}, 60_000);

/** Har test — yangi korxona: 2026-11-02 ertalab yoqilgan, Du–Sha 09–18. */
beforeEach(async () => {
  deliver.mockReset();
  at('2026-12-01', '08:00');
  companyId = await insert('companies', { name: 'Test', is_active: true });
  await ds.getRepository(Company).update(
    { id: companyId },
    {
      attendanceEnabled: true,
      attendanceEnabledAt: new Date('2026-11-02T02:00:00Z'),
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

it('oddiy kun: 09:23 da kelgan 23 daqiqa kechikkan', async () => {
  const u = await worker('Oddiy');
  at('2026-12-01', '09:23');
  await mark(u, 'in');
  at('2026-12-01', '18:02');
  await mark(u, 'out');
  expect(await day(u, '2026-12-01')).toMatchObject({
    state: 'left',
    late: true,
    earlyLeave: false,
    record: { lateMinutes: 23, workedMinutes: 519 },
  });
});

describe('yarim tundan keyin', () => {
  it('00:20 da ketish KECHAGI kunga yoziladi, ertalab — yangi kelish', async () => {
    const u = await worker('Kech');
    at('2026-12-02', '09:00');
    await mark(u, 'in');
    at('2026-12-03', '00:20');
    expect(await kiosk(u)).toEqual({ action: 'out', earlyMinutes: 0 });
    expect((await day(u, '2026-12-02')).missingCheckout).toBe(false);
    await mark(u, 'out');
    expect(await day(u, '2026-12-02')).toMatchObject({
      state: 'left',
      record: { workedMinutes: 15 * 60 + 20 },
    });
    at('2026-12-03', '09:00');
    expect(await kiosk(u)).toEqual({ action: 'in' });
    await mark(u, 'in');
    expect(await day(u, '2026-12-03')).toMatchObject({ state: 'present' });
  });

  it('ketib, o‘sha tunda qaytsa kechagi kun davom etadi', async () => {
    const u = await worker('Qaytgan');
    at('2026-12-02', '09:00');
    await mark(u, 'in');
    at('2026-12-02', '18:00');
    await mark(u, 'out');
    at('2026-12-03', '00:30');
    await mark(u, 'in');
    at('2026-12-03', '02:00');
    await mark(u, 'out');
    const d = await day(u, '2026-12-02');
    expect(d.record?.breaks).toHaveLength(1);
    expect(d.record?.workedMinutes).toBe(9 * 60 + 90);
    expect((await day(u, '2026-12-03')).record).toBeNull();
  });

  it('kecha ketishni unutgan odam ertalab «ketyapti» deb o‘qilmaydi', async () => {
    const u = await worker('Unutgan');
    at('2026-12-02', '14:00');
    await mark(u, 'in');
    at('2026-12-03', '08:50');
    expect(await kiosk(u)).toEqual({ action: 'in' });
    expect((await day(u, '2026-12-02')).missingCheckout).toBe(true);
  });
});

describe('tungi smena (22:00–06:00)', () => {
  it('00:15 da kelgan — o‘sha smenaga kechikkan; keyingi smena alohida', async () => {
    const u = await worker('Tun', NIGHT);
    at('2026-12-03', '00:15');
    await mark(u, 'in');
    at('2026-12-03', '06:00');
    await mark(u, 'out');
    expect(await day(u, '2026-12-02')).toMatchObject({
      state: 'left',
      record: { lateMinutes: 135, workedMinutes: 345 },
    });
    at('2026-12-03', '21:55');
    await mark(u, 'in');
    expect(await day(u, '2026-12-03')).toMatchObject({
      state: 'present',
      late: false,
      record: { breaks: [] },
    });
  });

  it('ishlab turgan odam «ketishi belgilanmagan» emas, tugagach — ha', async () => {
    const u = await worker('Tun', NIGHT);
    at('2026-12-02', '21:58');
    await mark(u, 'in');
    at('2026-12-03', '02:00');
    expect((await day(u, '2026-12-02')).missingCheckout).toBe(false);
    at('2026-12-03', '13:00');
    expect((await day(u, '2026-12-02')).missingCheckout).toBe(true);
  });

  it('kelmagani haqida rahbarga BIR marta xabar — yarim tundan keyin ham', async () => {
    const early = await worker('Erta', { ...NIGHT });
    const late = await worker('Kech', {
      workStart: 23 * 60 + 30,
      workEnd: 420,
    });
    for (const [d, t] of [
      ['2026-12-02', '22:30'],
      ['2026-12-02', '22:45'],
      ['2026-12-03', '00:15'],
      ['2026-12-03', '03:00'],
      ['2026-12-03', '12:00'],
    ]) {
      at(d, t);
      await service.scanAbsences();
    }
    const names = sent('attendance_absent').map((n) => n.data?.names);
    expect(names).toEqual([early.fullName, late.fullName]);
  });

  it('rahbar 00:15 ni kiritsa — vaqt ertasi kunniki, kun o‘sha smena', async () => {
    const u = await worker('Tun', NIGHT);
    at('2026-12-03', '12:00');
    await service.upsertManual(boss, {
      userId: u.id,
      workDate: '2026-12-02',
      checkInMinute: 15,
      checkOutMinute: 360,
      note: 'unutgan',
    });
    expect(await day(u, '2026-12-02')).toMatchObject({
      record: { lateMinutes: 135, workedMinutes: 345, earlyLeaveMinutes: 0 },
    });
  });
});

describe('oy bo‘yicha', () => {
  it('belgilamasdan ishlagan kun «kelmadi» emas — «Bugun» bilan bir xil', async () => {
    const u = await worker('Belgilamagan');
    await activity(u, '2026-12-02T05:30:00Z');
    at('2026-12-04', '08:00');
    const row = await month(u, '2026-12-01', '2026-12-03');
    expect(row.totals).toMatchObject({ absentDays: 2, unmarkedDays: 1 });
    const board = await service.today(companyId, '2026-12-02');
    expect(board.summary).toMatchObject({ absent: 0, workedUnmarked: 1 });
    expect(board.rows[0].firstActivityAt).toBe(row.days[1].firstActivityAt);
  });

  it('ishdan bo‘shagan xodimning ishlagan kunlari qoladi, keyingisi sanalmaydi', async () => {
    const u = await worker('Ketgan');
    await insert('employment_periods', {
      company_id: companyId,
      worker_id: u.id,
      started_on: '2026-11-01',
      ended_on: '2026-12-02',
    });
    at('2026-12-01', '09:00');
    await mark(u, 'in');
    at('2026-12-01', '18:00');
    await mark(u, 'out');
    await ds.getRepository(User).update({ id: u.id }, { isActive: false });
    at('2026-12-10', '12:00');
    const row = await month(u, '2026-12-01', '2026-12-09');
    expect(row.days.map((d) => d.state)).toEqual([
      'left',
      'absent',
      ...Array<string>(7).fill('none'),
    ]);
    // Yozuvi yo'q davrda ro'yxatda turmaydi, unga xabar ham ketmaydi.
    expect(await month(u, '2026-12-05', '2026-12-09')).toBeUndefined();
  });

  it('bugun 15:00 da qo‘shilgan xodim bugun «kelmadi» emas', async () => {
    at('2026-12-02', '15:00');
    const u = await worker('Yangi', null, new Date());
    await service.scanAbsences();
    expect(sent('attendance_absent')).toHaveLength(0);
    at('2026-12-03', '12:00');
    expect((await day(u, '2026-12-02')).state).toBe('none');
    expect((await day(u, '2026-12-03')).state).toBe('absent');
  });
});

it('tungi smenada 02:00 dagi amal o‘sha smenaniki', async () => {
  const u = await worker('Tun', NIGHT);
  await activity(u, '2026-12-02T21:00:00Z');
  at('2026-12-04', '12:00');
  const row = await month(u, '2026-12-02', '2026-12-03');
  expect(row.days.map((d) => d.workedUnmarked)).toEqual([true, false]);
});

describe('sozlama o‘tgan kunlarni o‘zgartirmaydi', () => {
  it('yakshanba ish kuni bo‘lsa — faqat bugundan', async () => {
    const u = await worker('J');
    at('2026-12-15', '12:00');
    const before = await month(u, '2026-12-01', '2026-12-14');
    await rules({ workDays: [1, 2, 3, 4, 5, 6, 7] });
    const after = await month(u, '2026-12-01', '2026-12-14');
    expect(after.totals.absentDays).toBe(before.totals.absentDays);
    at('2026-12-21', '12:00');
    expect((await day(u, '2026-12-13')).state).toBe('day_off');
    expect((await day(u, '2026-12-20')).state).toBe('absent');
  });

  it('shaxsiy jadval ham faqat bugundan', async () => {
    const u = await worker('K');
    at('2026-12-15', '12:00');
    await service.setUserSchedule(boss, u.id, { workDays: [1] });
    expect((await day(u, '2026-12-10')).state).toBe('absent');
    at('2026-12-18', '12:00');
    expect((await day(u, '2026-12-17')).state).toBe('day_off');
  });

  it('o‘chirib yoqilsa eski kunlar qoladi, o‘chiq kunlar sanalmaydi', async () => {
    const u = await worker('P');
    at('2026-12-08', '12:00');
    await service.updateSettings(boss, { enabled: false });
    at('2026-12-10', '12:00');
    await service.updateSettings(boss, { enabled: true });
    at('2026-12-12', '12:00');
    const row = await month(u, '2026-12-07', '2026-12-11');
    expect(row.days.map((d) => d.state)).toEqual([
      'absent',
      'none',
      'none',
      'none',
      'absent',
    ]);
    const board = await service.today(companyId, '2026-12-10');
    expect(board).toMatchObject({
      trackedFrom: '2026-12-11',
      enabledDate: '2026-11-02',
    });
  });

  it('bir kunda adashib o‘chirib yoqilsa kun yo‘qolmaydi', async () => {
    const u = await worker('Q');
    at('2026-12-08', '12:00');
    await service.updateSettings(boss, { enabled: false });
    await service.updateSettings(boss, { enabled: true });
    expect((await day(u, '2026-12-08')).state).toBe('absent');
  });
});

describe('qo‘lda tuzatish', () => {
  const manual = (u: User, checkInMinute: number) =>
    service.upsertManual(boss, {
      userId: u.id,
      workDate: '2026-12-02',
      checkInMinute,
      note: 'sabab',
    });

  it('«kasal» kun 09:05 ga tuzatilsa ruxsat hisobga olinadi', async () => {
    const u = await worker('G');
    at('2026-12-02', '12:00');
    await service.upsertManual(boss, {
      userId: u.id,
      workDate: '2026-12-02',
      absenceKind: 'sick',
      note: 'kasal',
    });
    await manual(u, 9 * 60 + 5);
    expect((await day(u, '2026-12-02')).late).toBe(false);
    await manual(u, 9 * 60 + 15);
    expect((await day(u, '2026-12-02')).record?.lateMinutes).toBe(15);
  });

  it('kelish vaqti kelajakka yozilmaydi', async () => {
    const u = await worker('H');
    at('2026-12-02', '12:00');
    await expect(manual(u, 20 * 60)).rejects.toThrow('kelajakda');
  });
});

describe('rahbar ko‘rib chiqadigan rejim', () => {
  beforeEach(() =>
    ds.getRepository(Company).update(
      { id: companyId },
      {
        attendanceRules: {
          locationMode: 'review',
          location: { lat: 41.3, lng: 69.2, radius: 100 },
        } as never,
      },
    ),
  );

  it('uzoqdan «qaytdim» — qaror kutadi va rahbarga xabar boradi', async () => {
    const u = await worker('E');
    at('2026-12-02', '09:00');
    await mark(u, 'in', INSIDE);
    at('2026-12-02', '12:00');
    await mark(u, 'out', INSIDE);
    at('2026-12-02', '13:00');
    const r = await mark(u, 'in', FAR);
    expect(r).toMatchObject({
      underReview: true,
      record: { reviewStatus: 'pending', reviewReasons: ['in:outside_zone'] },
    });
    expect(sent('attendance_review_pending')).toHaveLength(1);
  });

  it('shubhali ketish bekor bo‘lsa qaror ham kutilmaydi', async () => {
    const u = await worker('F');
    at('2026-12-02', '09:00');
    await mark(u, 'in', INSIDE);
    at('2026-12-02', '12:00');
    await mark(u, 'out', FAR);
    at('2026-12-02', '12:05');
    const r = await mark(u, 'in', INSIDE);
    expect(r.record).toMatchObject({ reviewStatus: 'none', reviewReasons: [] });
  });
});
