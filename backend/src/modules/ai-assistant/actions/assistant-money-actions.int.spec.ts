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
import { AssistantActionUseService } from './assistant-action-use.service';
import { AssistantCustomerFinderService } from './assistant-customer-finder.service';
import { askText, directCommandOf } from './direct-command';
import { AssistantMoneyActionsService } from './assistant-money-actions.service';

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
    new AssistantCustomerFinderService(ds.getRepository(Customer)),
    new AssistantActionUseService(ds.getRepository(AssistantActionUse)),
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
      directCommandOf('85 000 benzinga ketdi')!,
      owner,
      sign,
    );
    expect(out.proposals).toHaveLength(0);
    expect(out.rejected[0]).toContain('o‘chiq');
  });

  it('chiqim: summa so‘zdan; bitta karta ikki marta bosilsa — bir marta yoziladi', async () => {
    await setSwitch(true);
    const out = await service.propose(
      directCommandOf('85 000 benzinga ketdi')!,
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
      directCommandOf('40 000 tushlikka ketdi')!,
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
    const req = directCommandOf('№ 12 qarzidan 200 000 naqd oldim')!;
    expect((await service.propose(req, owner, sign)).rejected[0]).toContain(
      'faqat kassir',
    );
    const big = directCommandOf('№ 12 qarzidan 500 000 oldim')!;
    expect((await service.propose(big, cashier, sign)).rejected[0]).toContain(
      'qarzdan katta',
    );
    const ok = await service.propose(req, cashier, sign);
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

  it('qarz: ism yoki telefon bilan ham topiladi; ikki qarzdor bo‘lsa — so‘raydi', async () => {
    const say = (m: string, history = [] as never[]) =>
      service.propose(directCommandOf(m, history)!, cashier, sign);
    const paramsOf = async (m: string) =>
      (
        (await say(m)).proposals[0] as unknown as {
          params: { customerId: string };
        }
      ).params;
    expect(await paramsOf('Sardor qarzidan 100 ming berdi')).toMatchObject({
      customerId: CUSTOMER,
      amount: 100_000,
    });
    expect(
      await paramsOf('90 111 00 00 qarzidan 100 ming oldim'),
    ).toMatchObject({ customerId: CUSTOMER });
    expect((await say('Kamola qarzidan 100 ming berdi')).rejected[0]).toContain(
      'topilmadi',
    );
    expect((await say('Sardor qarzini to‘ladi')).ask?.id).toBe('money_amount');

    // Pul bizga keldi — hech qachon chiqim emas (2026-12-25).
    expect(await paramsOf('Sardor 100 ming berib ketdi')).toMatchObject({
      customerId: CUSTOMER,
      amount: 100_000,
    });
    expect(await paramsOf('Sardor qarzini hammasini to‘ladi')).toMatchObject({
      amount: 300_000,
      debt: 300_000,
    });
    expect((await say('yana 50 ming berdi')).ask?.id).toBe('money_debtor');
    // Shu ismli XODIM bor: pul adash mijozning qarziga yozilmasin.
    await ds.query(
      `INSERT INTO users (id, company_id, full_name, phone, role, password_hash)
       VALUES ('99999999-9999-4999-8999-999999999999', $1, 'Sardor Haydovchi', '+998907770001', 'driver', 'x')`,
      [COMPANY],
    );
    const fromStaff = await say('Sardor 100 ming berdi');
    expect(fromStaff.proposals).toEqual([]);
    expect(fromStaff.rejected[0]).toContain('To‘lov qabul qilish');
    expect(await paramsOf('Sardor qarzidan 100 ming berdi')).toMatchObject({
      customerId: CUSTOMER,
    });
    await ds.query(`DELETE FROM users WHERE phone = '+998907770001'`);
    const byOwner = await service.propose(
      directCommandOf('Sardor 100 ming berib ketdi')!,
      owner,
      sign,
    );
    expect(byOwner.proposals).toEqual([]);
    expect(byOwner.rejected[0]).toContain('faqat kassir');

    // Qarzi yo'q adash e'tiborga olinmaydi, qarzi borida esa so'raladi.
    const repo = ds.getRepository(Customer);
    const twin = await repo.save({
      companyId: COMPANY,
      fullName: 'Сардор Алиев',
      phoneNumber: '+998901112222',
      debtBalance: '0',
    } as never as Customer);
    expect(await paramsOf('Sardor qarzidan 100 ming berdi')).toMatchObject({
      customerId: CUSTOMER,
    });
    await repo.update({ id: twin.id }, { debtBalance: '50000.00' });
    const asked = await say('Sardor qarzidan 40 ming berdi');
    expect(asked.ask?.options).toHaveLength(2);
    const next = await say('2222', [
      { role: 'user', text: 'Sardor qarzidan 40 ming berdi' },
      { role: 'assistant', text: askText(asked.ask!, 'uz-latn') },
    ] as never[]);
    expect(
      (next.proposals[0] as unknown as { params: unknown }).params,
    ).toMatchObject({ customerId: twin.id, amount: 40_000 });
    await repo.delete({ id: twin.id });
  });

  it('mijoz to‘lovi chiqim bo‘lib yozilmaydi', async () => {
    const out = await service.propose(
      directCommandOf('№ 12 uchun 200 000 to‘landi')!,
      owner,
      sign,
    );
    expect(out.proposals).toHaveLength(0);
    expect(out.rejected[0]).toContain('№\u00a012 buyurtma sahifasida');
  });

  it('pul yozilgach izi yozilmasa ham belgi qoladi — ikkinchi bosish pulni ikkilamaydi', async () => {
    const uses = ds.getRepository(AssistantActionUse);
    const once = new AssistantActionUseService(uses);
    const spy = jest
      .spyOn(uses, 'update')
      .mockRejectedValueOnce(new Error('uzilish'));
    let paid = 0;
    const work = () => {
      paid++;
      return Promise.resolve({ result: 'ok', refId: 'r' });
    };
    const jti = '77777777-7777-7777-7777-777777777777';
    await expect(once.once(jti, 'receive_debt', cashier, work)).resolves.toBe(
      'ok',
    );
    await expect(once.once(jti, 'receive_debt', cashier, work)).rejects.toThrow(
      'allaqachon bajarilgan',
    );
    expect(paid).toBe(1);
    spy.mockRestore();
    // Baza uzilishi «allaqachon bajarilgan» demaydi.
    const ins = jest
      .spyOn(uses, 'insert')
      .mockRejectedValueOnce(new Error('ulanish yo‘q'));
    await expect(once.once(jti, 'receive_debt', cashier, work)).rejects.toThrow(
      'ulanish yo‘q',
    );
    ins.mockRestore();
  });

  it('maosh va ikki xil summa — karta yo‘q', async () => {
    expect(
      (
        await service.propose(
          directCommandOf('Umidga oylik 2 mln berildi xarajat')!,
          owner,
          sign,
        )
      ).rejected[0],
    ).toContain('Maosh');
    expect(
      (
        await service.propose(
          directCommandOf('benzinga 85 000, taksiga 20 000 ketdi')!,
          owner,
          sign,
        )
      ).rejected[0],
    ).toContain('Bir nechta summa');
  });

  it('servis rad etsa (rahbarning o‘z puli) — javob yiqilmaydi, sababi aytiladi', async () => {
    const out = await service.propose(
      directCommandOf('o‘z pulimdan 40 000 tushlikka ketdi')!,
      owner,
      sign,
    );
    expect(out.proposals).toHaveLength(0);
    expect(out.rejected[0]).toContain('Rahbarning o‘z puli');
  });

  it('bajarilgan ishlar: mazmuni bilan, faqat o‘ziniki, o‘chirilgani belgilanadi', async () => {
    const uses = new AssistantActionUseService(
      ds.getRepository(AssistantActionUse),
    );
    await ds.getRepository(AssistantActionUse).clear();
    const jti = '66666666-6666-6666-6666-6666666666d1';
    // Bir martalik karta: qator bor — ikkinchisi yozilmaydi, mazmuni to'ladi.
    await uses.once(jti, 'create_order_draft', owner, () =>
      Promise.resolve({ result: 1, refId: 'o1' }),
    );
    await uses.remember(
      { jti, type: 'create_order_draft', refId: 'o1', summary: '№ 17 ochildi' },
      owner,
    );
    await uses.remember(
      { type: 'remind_me', refId: 'r1', summary: 'Eslatma qo‘yildi' },
      owner,
    );
    await uses.remember(
      { type: 'assign_driver', refId: 'o1', summary: 'boshqa xodimniki' },
      cashier,
    );
    expect((await uses.recent(owner)).map((d) => d.text)).toEqual([
      'Eslatma qo‘yildi',
      '№ 17 ochildi',
    ]);
    await uses.undone('r1', cashier);
    expect((await uses.recent(owner))[0].text).toBe('Eslatma qo‘yildi');
    await uses.undone('r1', owner);
    expect((await uses.recent(owner))[0].text).toBe(
      'Eslatma qo‘yildi (keyin o‘chirilgan)',
    );
  });
});
