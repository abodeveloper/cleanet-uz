import { join } from 'path';
import { DataSource } from 'typeorm';
import { UserRole } from '../../common/enums';
import { Company } from '../../entities/company.entity';
import { CompensationPlan } from '../../entities/compensation-plan.entity';
import { EmploymentPeriod } from '../../entities/employment-period.entity';
import { User } from '../../entities/user.entity';
import { UsersService } from './users.service';

/**
 * «Xodimlar» chipi «Tsex xodimi» (`role=workshop`) — yuvuvchi va
 * qadoqlovchi BIRGA, sahifalash serverda (egasi 2026-12-21). Haqiqiy rol
 * bilan so'rov (mobil ilova) avvalgidek ishlaydi.
 */
const DB = {
  host: process.env.DB_HOST ?? '127.0.0.1',
  port: Number(process.env.DB_PORT ?? 5433),
  username: process.env.DB_USERNAME ?? 'postgres',
  password: process.env.DB_PASSWORD ?? 'postgres',
  database: `${process.env.TEST_DB_NAME ?? 'cleanet_erp_test'}_users_workshop`,
};
const COMPANY = '88888888-8888-8888-8888-888888888888';
let ds: DataSource;
let service: UsersService;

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
  await ds
    .getRepository(Company)
    .save(ds.getRepository(Company).create({ id: COMPANY, name: 'Sinov' }));
  const users = ds.getRepository(User);
  const add = (fullName: string, phone: string, role: UserRole) =>
    users.save(
      users.create({
        companyId: COMPANY,
        fullName,
        phone,
        passwordHash: 'x',
        role,
      }),
    );
  await add('Yuvuvchi', '+998900000201', UserRole.WASHER);
  await add('Qadoqlovchi', '+998900000202', UserRole.PACKAGER);
  await add('Haydovchi', '+998900000203', UserRole.DRIVER);
  service = Object.assign(Object.create(UsersService.prototype), {
    userRepo: users,
    companyRepo: ds.getRepository(Company),
    planRepo: ds.getRepository(CompensationPlan),
    periodRepo: ds.getRepository(EmploymentPeriod),
    tenantService: { requireCompanyId: () => COMPANY },
  }) as UsersService;
});

afterAll(async () => {
  await ds?.destroy();
});

const names = async (role?: string) =>
  (
    (await service.findAll({ role } as never)) as unknown as {
      data: { fullName: string }[];
    }
  ).data
    .map((u) => u.fullName)
    .sort();

it('«workshop» — yuvuvchi va qadoqlovchi birga', async () => {
  expect(await names('workshop')).toEqual(['Qadoqlovchi', 'Yuvuvchi']);
});

it('haqiqiy rol bilan filtr o‘zgarmagan', async () => {
  expect(await names(UserRole.PACKAGER)).toEqual(['Qadoqlovchi']);
  expect(await names()).toEqual(['Haydovchi', 'Qadoqlovchi', 'Yuvuvchi']);
});
