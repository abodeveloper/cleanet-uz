import { join } from 'path';
import { DataSource } from 'typeorm';
import { UserRole } from '../enums';
import { COMPANY_ACTIONS } from '../permissions/action-permissions';
import { Company } from '../../entities/company.entity';
import { User } from '../../entities/user.entity';
import { CompanyPermissionsService } from './company-permissions.service';
import { NotificationRecipientsService } from '../../modules/notifications/notification-recipients.service';

/**
 * Tsex ruxsati ISHGA qarab (egasi 2026-12-21): `packager` grant'i —
 * qadoqlaydiganlar, asosiy ishi yuvish bo'lsa ham. Rol va ishlar bazadan.
 */
const DB = {
  host: process.env.DB_HOST ?? '127.0.0.1',
  port: Number(process.env.DB_PORT ?? 5433),
  username: process.env.DB_USERNAME ?? 'postgres',
  password: process.env.DB_PASSWORD ?? 'postgres',
  database: `${process.env.TEST_DB_NAME ?? 'cleanet_erp_test'}_acting_roles`,
};
const COMPANY = '77777777-7777-7777-7777-777777777777';
const WAREHOUSE = COMPANY_ACTIONS.WAREHOUSE_DISPATCH;
let ds: DataSource;
let perms: CompanyPermissionsService;
let recipients: NotificationRecipientsService;
const ids: Record<string, string> = {};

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
  await companies.save(
    companies.create({
      id: COMPANY,
      name: 'Sinov',
      actionPermissions: {
        [WAREHOUSE]: { grants: [{ role: UserRole.PACKAGER }] },
      },
    }),
  );
  const users = ds.getRepository(User);
  const add = async (
    key: string,
    role: UserRole,
    workshopJobs: User['workshopJobs'] = null,
  ) => {
    const u = await users.save(
      users.create({
        companyId: COMPANY,
        fullName: key,
        phone: `+99890000${String(Object.keys(ids).length + 301)}`,
        passwordHash: 'x',
        role,
        workshopJobs,
      }),
    );
    ids[key] = u.id;
  };
  await add('soddaYuvuvchi', UserRole.WASHER);
  await add('ikkalasi', UserRole.WASHER, { wash: 'all', pack: 'all' });
  await add('qadoqlovchi', UserRole.PACKAGER);
  await add('faqatYuvadi', UserRole.PACKAGER, { wash: 'all' });
  perms = new CompanyPermissionsService(companies, users);
  recipients = Object.assign(
    Object.create(NotificationRecipientsService.prototype),
    {
      userRepo: users,
      companyPermissions: perms,
    },
  ) as NotificationRecipientsService;
});

afterAll(async () => {
  await ds?.destroy();
});

it('ruxsat — ishga qarab, chaqiruvchi bergan rolga emas', async () => {
  const can = (key: string, role: UserRole) =>
    perms.can(COMPANY, ids[key], role, WAREHOUSE);
  expect(await can('soddaYuvuvchi', UserRole.WASHER)).toBe(false);
  expect(await can('ikkalasi', UserRole.WASHER)).toBe(true);
  expect(await can('qadoqlovchi', UserRole.PACKAGER)).toBe(true);
  // Asosiy ishi qadoqlash, lekin faqat yuvadi — qadoqlash ruxsati yo'q.
  expect(await can('faqatYuvadi', UserRole.PACKAGER)).toBe(false);
});

it('sessiya ro‘yxati va xabar oluvchilar bir xil qoida bilan', async () => {
  expect(
    await perms.allowedActionsFor(COMPANY, ids.ikkalasi, UserRole.WASHER),
  ).toContain(WAREHOUSE);
  const byAction = await recipients.byAction(COMPANY, WAREHOUSE);
  expect(byAction.sort()).toEqual([ids.ikkalasi, ids.qadoqlovchi].sort());
  const byJob = await recipients.byActingRoles(COMPANY, [UserRole.WASHER]);
  expect(byJob.sort()).toEqual(
    [ids.soddaYuvuvchi, ids.ikkalasi, ids.faqatYuvadi].sort(),
  );
});
