import { join } from 'path';
import * as bcrypt from 'bcrypt';
import { DataSource } from 'typeorm';
import { UserRole } from '../../common/enums';
import { SecurityAuditService } from '../../common/services/security-audit.service';
import { AuthOtpCode } from '../../entities/auth-otp-code.entity';
import { Company } from '../../entities/company.entity';
import { SecurityAuditLog } from '../../entities/security-audit-log.entity';
import { UserPushToken } from '../../entities/user-push-token.entity';
import { UserSession } from '../../entities/user-session.entity';
import { User } from '../../entities/user.entity';
import { AuthOtpService } from './auth-otp.service';
import { AuthService } from './auth.service';
import { JwtStrategy } from './jwt.strategy';
import { LOGIN_MAX_FAILURES } from './login-attempts';
import { SessionsService } from './sessions.service';

/**
 * Hisobni egallash yo'llari — haqiqiy bazada: tiklash kodini taxmin qilish
 * (parallel ham), kunlik chegara Telegram'da ham, eski rolli token.
 */
const DB = {
  host: process.env.DB_HOST ?? '127.0.0.1',
  port: Number(process.env.DB_PORT ?? 5433),
  username: process.env.DB_USERNAME ?? 'postgres',
  password: process.env.DB_PASSWORD ?? 'postgres',
  database: `${process.env.TEST_DB_NAME ?? 'cleanet_erp_test'}_auth_security`,
};
const COMPANY = '77777777-7777-7777-7777-777777777771';
const PHONE = '+998900000001';
const HOME = { ipAddress: '10.0.0.1', userAgent: 'jest' };
const STRANGER = { ipAddress: '10.9.9.9', userAgent: 'jest' };

let ds: DataSource;
let otp: AuthOtpService;
let auth: AuthService;
let sessions: SessionsService;
let audit: SecurityAuditService;
let userId: string;
let lastCode = '';
const codes = () => ds.getRepository(AuthOtpCode);
const users = () => ds.getRepository(User);
const wrong = (code: string) => (code === '1000' ? '1001' : '1000');
/** 60 soniyalik kutishni o'tkazib yuborish — kod hali amal qiladi. */
const age = () =>
  ds.query(
    `UPDATE auth_otp_codes SET created_at = now() - interval '2 minutes'`,
  );

beforeAll(async () => {
  const admin = new DataSource({
    type: 'postgres',
    ...DB,
    database: 'postgres',
  });
  await admin.initialize();
  const exists = await admin.query(
    'SELECT 1 FROM pg_database WHERE datname = $1',
    [DB.database],
  );
  if (exists.length === 0)
    await admin.query(`CREATE DATABASE "${DB.database}"`);
  await admin.destroy();
  ds = new DataSource({
    type: 'postgres',
    ...DB,
    entities: [join(__dirname, '../../entities/*.entity.{ts,js}')],
    synchronize: true,
    dropSchema: true,
  });
  await ds.initialize();
  const companies = ds.getRepository(Company);
  await companies.save(companies.create({ id: COMPANY, name: 'Navoiy Gilam' }));
});

afterAll(async () => {
  await ds?.destroy();
});

beforeEach(async () => {
  await ds.query(
    'TRUNCATE users, auth_otp_codes, user_sessions, security_audit_logs CASCADE',
  );
  const user = await users().save(
    users().create({
      companyId: COMPANY,
      fullName: 'Ali',
      phone: PHONE,
      role: UserRole.MANAGER,
      passwordHash: await bcrypt.hash('togri-parol', 4),
      telegramChatId: '111',
    }),
  );
  userId = user.id;

  audit = new SecurityAuditService(
    ds.getRepository(SecurityAuditLog),
    {} as never,
  );
  sessions = new SessionsService(
    ds.getRepository(UserSession),
    users(),
    ds.getRepository(UserPushToken),
    { close: () => undefined } as never,
    audit,
  );
  const telegram = {
    getToken: async () => 'token',
    sendMessage: async (_chat: string, text: string) => {
      lastCode = /\b(\d{4})\b/.exec(text)?.[1] ?? '';
    },
  };
  otp = new AuthOtpService(
    codes(),
    users(),
    telegram as never,
    audit,
    sessions,
    { isActive: async () => false } as never,
  );
  auth = new AuthService(
    users(),
    {
      signAsync: async () => 'jwt',
      decode: () => ({ exp: 4102444800 }),
    } as never,
    { getSnapshot: async () => ({ mode: 'full' }) } as never,
    audit,
    {
      maybeNotifyBruteforce: async () => undefined,
      notifyFirstLogin: async () => undefined,
      notifyNewDeviceLogin: async () => undefined,
    } as never,
    { touchNow: async () => undefined } as never,
    { requiresFace: () => false } as never,
    sessions,
    {} as never,
  );
});

describe('Parol tiklash kodi', () => {
  it('bir vaqtda yuborilgan taxminlar ham 5 tadan oshmaydi', async () => {
    await otp.requestPasswordReset(PHONE, STRANGER);
    const bad = wrong(lastCode);
    const results = await Promise.allSettled(
      Array.from({ length: 20 }, () =>
        otp.verifyPasswordResetCode(PHONE, bad, STRANGER),
      ),
    );
    const statuses = results.map(
      (r) => (r as PromiseRejectedResult).reason.getStatus() as number,
    );
    expect(statuses.filter((s) => s === 401)).toHaveLength(5);
    expect(statuses.filter((s) => s === 429)).toHaveLength(15);
    // To'g'ri kod ham endi o'tmaydi.
    await expect(
      otp.verifyPasswordResetCode(PHONE, lastCode, STRANGER),
    ).rejects.toMatchObject({ status: 429 });
  });

  it('Telegram kanalida ham sutkada 5 ta kod', async () => {
    for (let i = 0; i < 5; i += 1) {
      await otp.requestPasswordReset(PHONE, STRANGER);
      await age();
    }
    await expect(
      otp.requestPasswordReset(PHONE, STRANGER),
    ).rejects.toMatchObject({
      status: 429,
    });
  });

  it('4 xatodan keyin to‘g‘ri kod: tekshirish va yangi parol o‘tadi, kod bir martalik', async () => {
    await otp.requestPasswordReset(PHONE, HOME);
    for (let i = 0; i < 4; i += 1) {
      await expect(
        otp.verifyPasswordResetCode(PHONE, wrong(lastCode), HOME),
      ).rejects.toMatchObject({ status: 401 });
    }
    await otp.verifyPasswordResetCode(PHONE, lastCode, HOME);
    const both = await Promise.allSettled([
      otp.resetPassword(PHONE, lastCode, 'yangi-parol-1', HOME),
      otp.resetPassword(PHONE, lastCode, 'yangi-parol-2', HOME),
    ]);
    expect(both.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
  });
});

describe('Kirish chegarasi', () => {
  const login = (password: string, meta = STRANGER, phone = PHONE) =>
    auth.login({ phone, password } as never, meta);

  it('begona manzil to‘xtaydi, egasi odatdagi joyidan kiraveradi', async () => {
    await login('togri-parol', HOME);
    for (let i = 0; i < LOGIN_MAX_FAILURES; i += 1) {
      await expect(login('xato-parol')).rejects.toMatchObject({ status: 401 });
    }
    // Endi begona to'g'ri parolni topsa ham kira olmaydi.
    await expect(login('togri-parol')).rejects.toMatchObject({ status: 429 });
    await expect(login('togri-parol', HOME)).resolves.toMatchObject({
      accessToken: 'jwt',
    });
  });

  it('tizimda yo‘q raqam ham xuddi shunday javob oladi', async () => {
    const ghost = '+998900000099';
    for (let i = 0; i < LOGIN_MAX_FAILURES; i += 1) {
      await expect(login('x', STRANGER, ghost)).rejects.toMatchObject({
        status: 401,
      });
    }
    await expect(login('x', STRANGER, ghost)).rejects.toMatchObject({
      status: 429,
    });
  });
});

describe('Lavozim o‘zgarishi', () => {
  it('eski rolli token rad etiladi, yangisi o‘tadi', async () => {
    const jwt = new JwtStrategy(
      { get: () => 'int-test-secret' } as never,
      users(),
      sessions,
    );
    const token = (role: UserRole) => ({
      sub: userId,
      companyId: COMPANY,
      role,
      fullName: 'Ali',
      iat: Math.floor(Date.now() / 1000) + 5,
    });
    const req = { headers: {}, socket: {} } as never;
    await expect(
      jwt.validate(req, token(UserRole.MANAGER) as never),
    ).resolves.toMatchObject({ role: UserRole.MANAGER });

    await users().update({ id: userId }, { role: UserRole.WASHER });
    await sessions.revokeAll(userId, 'role_changed' as never);
    await expect(
      jwt.validate(req, token(UserRole.MANAGER) as never),
    ).rejects.toMatchObject({ status: 401 });
    await expect(
      jwt.validate(req, token(UserRole.WASHER) as never),
    ).resolves.toMatchObject({ role: UserRole.WASHER });
  });
});
