import { BadRequestException } from '@nestjs/common';
import { UserRole } from '../../common/enums';
import { AuthUser } from '../../common/interfaces/auth.interface';
import { Company } from '../../entities/company.entity';
import { CompaniesService } from './companies.service';

const ACTOR: AuthUser = {
  sub: 'u1',
  userId: 'u1',
  role: UserRole.SUPER_ADMIN,
  companyId: 'platform',
  fullName: 'Super Admin',
};

function makeCompany(overrides: Partial<Company> = {}): Company {
  return { id: 'c1', name: 'Test', isActive: true, ...overrides } as Company;
}

/**
 * Korxona hayotiy sikli: arxivlash va o'chirishning chegarasi.
 * Bu yerdagi asosiy kafolat — ish ma'lumoti bor korxona HECH QACHON
 * o'chmasligi. Xato bo'lsa mijozning buyurtma/to'lov tarixi yo'qoladi.
 */
function makeService(
  counts: Record<string, number>,
  companyOverrides: Partial<Company> = {},
  purgeAfterDays = 365,
  paidInvoice = false,
) {
  const company = makeCompany(companyOverrides);
  const deleted: string[] = [];

  const companyRepo = {
    findOne: jest.fn().mockResolvedValue(company),
    save: jest.fn().mockImplementation((c: Company) => Promise.resolve(c)),
  };
  const dataSource = {
    query: jest.fn().mockImplementation((sql: string, params?: unknown[]) => {
      const table = /FROM "?(\w+)"?/.exec(sql)?.[1] ?? '';
      if (sql.includes('COUNT(*)')) {
        return Promise.resolve([{ c: counts[table] ?? 0 }]);
      }
      if (sql.includes('SELECT 1 FROM "subscription_invoices"')) {
        return Promise.resolve(paidInvoice ? [{}] : []);
      }
      return Promise.resolve([]);
    }),
    transaction: jest
      .fn()
      .mockImplementation(async (fn: (m: unknown) => unknown) =>
        fn({
          query: jest.fn().mockImplementation((sql: string) => {
            if (sql.includes('information_schema')) {
              return Promise.resolve([
                { table_name: 'users' },
                { table_name: 'services' },
              ]);
            }
            const table = /DELETE FROM "(\w+)"/.exec(sql)?.[1];
            if (table) deleted.push(table);
            return Promise.resolve([]);
          }),
        }),
      ),
  };

  const service = new CompaniesService(
    companyRepo as never,
    {} as never,
    dataSource as never,
    {} as never,
    {} as never,
    {} as never,
    { record: jest.fn().mockResolvedValue(undefined) } as never,
    {
      invalidate: jest.fn(),
      getTrialDays: jest.fn(),
      getWarnDays: jest.fn(),
      getDefaults: jest.fn(),
      getRetention: jest.fn().mockResolvedValue({
        autoArchiveDays: 90,
        purgeAfterDays,
      }),
    } as never,
    {
      isPlatform: jest.fn().mockResolvedValue(false),
      getIds: jest.fn().mockResolvedValue([]),
      applyCustomerScope: jest.fn(),
    } as never,
    { record: jest.fn().mockResolvedValue(undefined) } as never,
    { getOverviewSummary: jest.fn().mockResolvedValue({}) } as never,
    {} as never,
    {} as never,
    {} as never,
    { get: () => undefined } as never,
    { has: async () => true, withPlan: async (_c: string, s: unknown) => s, assert: async () => undefined } as never,
  );

  return { service, company, deleted };
}

describe('Korxona hayotiy sikli', () => {
  describe("o'chirish", () => {
    it("ish ma'lumoti bor korxona o'chirilmaydi", async () => {
      const { service } = makeService({ orders: 12 });

      await expect(service.remove('c1', ACTOR)).rejects.toThrow(
        BadRequestException,
      );
    });

    it.each(['orders', 'customers', 'payments', 'expenses'])(
      '%s bo’lsa ham o’chirilmaydi',
      async (table) => {
        const { service } = makeService({ [table]: 1 });

        await expect(service.remove('c1', ACTOR)).rejects.toThrow(
          BadRequestException,
        );
      },
    );

    it.each(['money_transfers', 'employee_payments', 'subscription_invoices'])(
      'buyurtmasiz, lekin %s bor korxona ham «bo’sh» emas',
      async (table) => {
        const { service } = makeService({ [table]: 1 });

        await expect(service.remove('c1', ACTOR)).rejects.toThrow(
          BadRequestException,
        );
      },
    );

    it("faqat rahbari bor bo'sh korxona o'chiriladi", async () => {
      // Korxona yaratilganda rahbar avtomatik ochiladi — u to'siq bo'lmasligi kerak.
      const { service, deleted } = makeService({ users: 1 });

      const result = await service.remove('c1', ACTOR);

      expect(result.deleted).toBe(true);
      // Tenant jadvallari ham tozalanadi — yetim qator qolmaydi.
      expect(deleted).toContain('users');
      expect(deleted).toContain('companies');
    });
  });

  describe('arxivlash', () => {
    it("arxivlanganda kirish yopiladi, ma'lumot saqlanadi", async () => {
      const { service, company, deleted } = makeService({ orders: 100 });

      await service.archive('c1', ACTOR, true);

      expect(company.isActive).toBe(false);
      expect(deleted).toEqual([]);
    });

    it('arxivdan qaytarilganda yana faol bo’ladi', async () => {
      const { service, company } = makeService({});
      company.isActive = false;

      await service.archive('c1', ACTOR, false);

      expect(company.isActive).toBe(true);
    });
  });
  describe("ma'lumotli korxonani tozalash", () => {
    const DAY = 24 * 60 * 60 * 1000;

    it('faol korxonani o’chirib bo’lmaydi — avval arxivlash kerak', async () => {
      const { service } = makeService({ orders: 5 });

      await expect(service.remove('c1', ACTOR, 'Test')).rejects.toThrow(
        /arxivlang/i,
      );
    });

    it('arxiv muddati o’tmagan bo’lsa o’chirilmaydi', async () => {
      const { service } = makeService(
        { orders: 5 },
        { isActive: false, archivedAt: new Date(Date.now() - 10 * DAY) },
      );

      await expect(service.remove('c1', ACTOR, 'Test')).rejects.toThrow(
        /yana 355 kun/,
      );
    });

    it('muddat o’tgan bo’lsa ham nom tasdiqlanmasa o’chirilmaydi', async () => {
      const { service } = makeService(
        { orders: 5 },
        { isActive: false, archivedAt: new Date(Date.now() - 400 * DAY) },
      );

      await expect(service.remove('c1', ACTOR, 'boshqa nom')).rejects.toThrow(
        /nomini aynan yozing/,
      );
    });

    it('muddat o’tgan va nom to’g’ri bo’lsa o’chiriladi', async () => {
      const { service, deleted } = makeService(
        { orders: 5 },
        { isActive: false, archivedAt: new Date(Date.now() - 400 * DAY) },
      );

      const result = await service.remove('c1', ACTOR, 'Test');

      expect(result.deleted).toBe(true);
      expect(deleted).toContain('companies');
    });

    it('demo korxona arxivsiz ham o’chiriladi, lekin nom tasdig’i bilan', async () => {
      const { service } = makeService({ orders: 5 }, { isDemo: true });

      await expect(service.remove('c1', ACTOR)).rejects.toThrow(
        BadRequestException,
      );
      const result = await service.remove('c1', ACTOR, 'Test');
      expect(result.deleted).toBe(true);
    });

    it('obuna to’lagan korxonada demo belgisi o’chirishga yo’l ochmaydi', async () => {
      const { service } = makeService(
        { orders: 5 },
        { isDemo: true },
        365,
        true,
      );

      await expect(service.remove('c1', ACTOR, 'Test')).rejects.toThrow(
        BadRequestException,
      );
    });

    it('obuna to’lagan korxonani demo deb belgilab bo’lmaydi', async () => {
      const { service } = makeService({}, {}, 365, true);

      await expect(
        service.update('c1', { isDemo: true }, ACTOR),
      ).rejects.toThrow(BadRequestException);
    });

    it('arxivlashda sana yoziladi, qaytarilganda tozalanadi', async () => {
      const { service, company } = makeService({});

      await service.archive('c1', ACTOR, true);
      expect(company.archivedAt).toBeInstanceOf(Date);

      await service.archive('c1', ACTOR, false);
      expect(company.archivedAt).toBeNull();
    });
  });
});
