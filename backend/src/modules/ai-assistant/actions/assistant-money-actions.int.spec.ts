import { join } from 'path';
import { DataSource } from 'typeorm';
import { ExpenseStatus, UserRole } from '../../../common/enums';
import type { AuthUser } from '../../../common/interfaces/auth.interface';
import { AssistantActionUse } from '../../../entities/assistant-action-use.entity';
import { Company } from '../../../entities/company.entity';
import { Customer } from '../../../entities/customer.entity';
import { Order } from '../../../entities/order.entity';
import { WaiverRequestsService } from '../../payments/waiver-requests.service';
import type { RecordExpenseParams } from './assistant-actions';
import { AssistantMoneyActionsService } from './assistant-money-actions.service';
import { parseMoneyRequest } from './money-action-rules';

/**
 * AI pul amallari haqiqiy bazada (owner 2026-12-07): rahbar o'chirgichi,
 * kassir qoidasi, qarzdan oshmaslik va — eng muhimi — bitta karta IKKI
 * MARTA bosilsa ham pul bir marta yoziladi.
 */
const DB = {
  host: process.env.DB_HOST ?? '127.0.0.1',
  port: Number(process.env.DB_PORT ?? 5433),
  username: process.env.DB_USERNAME ?? 'postgres',
  password: process.env.DB_PASSWORD ?? 'postgres',
  database: `${process.env.TEST_DB_NAME ?? 'cleanet_erp_test'}_ai_money`,
};
const COMPANY = '66666666-6666-6666-6666-666666666660';
const CUSTOMER = '66666666-6666-6666-6666-666666666661';
let ds: DataSource;
let service: AssistantMoneyActionsService;
const created: Array<{ amount: number }> = [];
const repaid: Array<{ customerId: string; amount: number }> = [];
let failNextExpense = false;

const owner: AuthUser = {
  sub: 'u1',
  userId: '66666666-6666-6666-6666-6666666666a1',
  role: UserRole.COMPANY_ADMIN,
  companyId: COMPANY,
  fullName: 'Rahbar',
};
const cashier: AuthUser = {
  ...owner,
  userId: '66666666-6666-6666-6666-6666666666a2',
  role: UserRole.CASHIER,
  fullName: 'Kassir',
};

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
    entities: [join(__dirname, '../../../entities/*.entity.{ts,js}')],
    synchronize: true,
    dropSchema: true,
  });
  await ds.initialize();
  await ds.getRepository(Company).save({ id: COMPANY, name: 'Sinov' });
  await ds.getRepository(Customer).save({
    id: CUSTOMER,
    companyId: COMPANY,
    fullName: 'Sardor Rahimov',
    phoneNumber: '+998901110000',
    debtBalance: '300000.00',
  } as never);
  await ds.query(
    `INSERT INTO orders (id, company_id, customer_id, order_number, total_amount, paid_amount, waived_amount)
     VALUES (gen_random_uuid(), $1, $2, 12, 300000, 0, 0)`,
    [COMPANY, CUSTOMER],
  );
  service = new AssistantMoneyActionsService(
    ds.getRepository(AssistantActionUse),
    ds.getRepository(Company),
    ds.getRepository(Order),
    ds.getRepository(Customer),
    {
      // Ekrandagi qoida: rahbarning o'z puli — xodim chiqimi emas.
      previewStatus: (
        dto: { paidBy?: string; payerId?: string },
        u: AuthUser,
      ) =>
        dto.paidBy === 'employee' && u.role === UserRole.COMPANY_ADMIN
          ? Promise.reject(new Error('Rahbarning o‘z puli xodim chiqimi emas'))
          : Promise.resolve('pending'),
      create: (dto: { amount: number }) => {
        if (failNextExpense) {
          failNextExpense = false;
          return Promise.reject(new Error('tarmoq'));
        }
        created.push({ amount: dto.amount });
        return Promise.resolve({
          id: `e${created.length}`,
          status: ExpenseStatus.PENDING,
        });
      },
    } as never,
    {
      repayDebt: (customerId: string, dto: { amount: number }) => {
        repaid.push({ customerId, amount: dto.amount });
        return Promise.resolve({});
      },
    } as never,
    // Qoldiq hisobi sof metod — konstruktor bog'liqliklari kerak emas.
    Object.create(WaiverRequestsService.prototype) as never,
    { isCheckoutReady: () => Promise.resolve(false) } as never,
    {} as never,
  );
});

afterAll(async () => {
  await ds?.destroy();
});

const sign = (type: string, params: unknown) =>
  Promise.resolve({ token: 't', type, params, expiresAt: '' } as never);

async function setSwitch(on: boolean) {
  await ds
    .getRepository(Company)
    .update({ id: COMPANY }, { aiMoneyActions: on });
}

describe('AI pul amallari', () => {
  it('o‘chirgich o‘chiq — karta chiqmaydi, sababi aytiladi', async () => {
    await setSwitch(false);
    const out = await service.propose(
      parseMoneyRequest('85 000 benzinga ketdi')!,
      null,
      owner,
      sign,
    );
    expect(out.proposals).toHaveLength(0);
    expect(out.rejected[0]).toContain('o‘chiq');
  });

  it('chiqim: summa so‘zdan; bitta karta ikki marta bosilsa — bir marta yoziladi', async () => {
    await setSwitch(true);
    const out = await service.propose(
      parseMoneyRequest('85 000 benzinga ketdi')!,
      null,
      owner,
      sign,
    );
    const params = (
      out.proposals[0] as unknown as { params: RecordExpenseParams }
    ).params;
    expect(params).toMatchObject({
      amount: 85_000,
      category: 'fuel',
      holds: false,
    });

    const first = await service.confirm('record_expense', params, owner);
    expect(first).toMatchObject({
      ok: true,
      status: 'pending',
      amount: 85_000,
    });
    await expect(
      service.confirm('record_expense', params, owner),
    ).rejects.toThrow('allaqachon bajarilgan');
    expect(created).toEqual([{ amount: 85_000 }]);
    const use = await ds
      .getRepository(AssistantActionUse)
      .findOneByOrFail({ id: params.jti });
    expect(use.refId).toBe('e1');
  });

  it('bajarilmagan karta (xato) qayta bosilishi mumkin', async () => {
    const out = await service.propose(
      parseMoneyRequest('40 000 tushlikka ketdi')!,
      null,
      owner,
      sign,
    );
    const params = (
      out.proposals[0] as unknown as { params: RecordExpenseParams }
    ).params;
    failNextExpense = true;
    await expect(
      service.confirm('record_expense', params, owner),
    ).rejects.toThrow('tarmoq');
    await expect(
      service.confirm('record_expense', params, owner),
    ).resolves.toMatchObject({
      ok: true,
    });
  });

  it('qarz: faqat kassir, qarzdan oshmaydi, buyurtma raqami bilan', async () => {
    const req = parseMoneyRequest('№ 12 qarzidan 200 000 naqd oldim')!;
    expect(
      (await service.propose(req, '12', owner, sign)).rejected[0],
    ).toContain('faqat kassir');
    const big = parseMoneyRequest('№ 12 qarzidan 500 000 oldim')!;
    expect(
      (await service.propose(big, '12', cashier, sign)).rejected[0],
    ).toContain('qarzdan katta');
    expect(
      (await service.propose(req, null, cashier, sign)).rejected[0],
    ).toContain('buyurtma raqami');
    const ok = await service.propose(req, '12', cashier, sign);
    const params = (
      ok.proposals[0] as unknown as { params: { amount: number; debt: number } }
    ).params;
    expect(params).toMatchObject({
      amount: 200_000,
      debt: 300_000,
      customerName: 'Sardor Rahimov',
    });
    await service.confirm('receive_debt', params as never, cashier);
    expect(repaid).toEqual([{ customerId: CUSTOMER, amount: 200_000 }]);
    // Rol taklifdan keyin o'zgargan bo'lsa ham — bajarishda qayta tekshiriladi.
    await expect(
      service.confirm('receive_debt', { ...params, jti: 'x' } as never, owner),
    ).rejects.toThrow('faqat kassir');
  });

  it('maosh va ikki xil summa — karta yo‘q', async () => {
    expect(
      (
        await service.propose(
          parseMoneyRequest('Umidga oylik 2 mln berildi xarajat')!,
          null,
          owner,
          sign,
        )
      ).rejected[0],
    ).toContain('Maosh');
    expect(
      (
        await service.propose(
          parseMoneyRequest('benzinga 85 000, taksiga 20 000 ketdi')!,
          null,
          owner,
          sign,
        )
      ).rejected[0],
    ).toContain('Bir nechta summa');
  });

  it('servis rad etsa (rahbarning o‘z puli) — javob yiqilmaydi, sababi aytiladi', async () => {
    const out = await service.propose(
      parseMoneyRequest('o‘z pulimdan 40 000 tushlikka ketdi')!,
      null,
      owner,
      sign,
    );
    expect(out.proposals).toHaveLength(0);
    expect(out.rejected[0]).toContain('Rahbarning o‘z puli');
  });
});
