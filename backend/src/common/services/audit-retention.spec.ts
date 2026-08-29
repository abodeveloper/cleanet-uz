import { AuditRetentionService } from './audit-retention.service';

/**
 * Tozalash siyosati — nizoda dalil bo'ladigan yozuvlar noto'g'ri muddat
 * bo'yicha o'chib ketmasin.
 */
describe('AuditRetentionService', () => {
  function makeService(platformAuditRetentionDays: number) {
    /** Har bir `createQueryBuilder()` chaqiruvi uchun shartlarni yig'adi. */
    const builders: Array<{ conditions: string[]; executed: boolean }> = [];
    const makeBuilder = () => {
      const state = { conditions: [] as string[], executed: false };
      builders.push(state);
      const qb: Record<string, unknown> = {
        delete: () => qb,
        where: (c: string) => {
          state.conditions.push(c);
          return qb;
        },
        andWhere: (c: string) => {
          state.conditions.push(c);
          return qb;
        },
        execute: () => {
          state.executed = true;
          return Promise.resolve({ affected: 0 });
        },
      };
      return qb;
    };

    const repo = () => ({
      delete: jest.fn().mockResolvedValue({ affected: 0 }),
      createQueryBuilder: jest.fn().mockImplementation(makeBuilder),
    });

    const companyRepo = {
      find: jest.fn().mockResolvedValue([
        { id: 'c1', auditRetentionDays: 30, orderHistoryRetentionDays: 0 },
      ]),
    };
    const domainRepo = repo();

    const service = new AuditRetentionService(
      companyRepo as never,
      repo() as never,
      repo() as never,
      domainRepo as never,
      repo() as never,
      {
        getRetention: jest
          .fn()
          .mockResolvedValue({ platformAuditRetentionDays }),
      } as never,
    );

    return { service, builders };
  }

  it("korxona muddati platforma dalilini o'chirmaydi", async () => {
    // Mijoz o'z auditini 30 kunga tushirsa ham, obuna/super admin yozuvlari
    // qolishi kerak — aks holda to'lov tarixi izini mijoz o'chirib yuborardi.
    const { service, builders } = makeService(0);

    await service.purgeOldLogs();

    const companyPurge = builders[0];
    expect(companyPurge.conditions.join(' ')).toContain('company_id');
    expect(companyPurge.conditions.join(' ')).toContain(
      "NOT (entity_type = 'subscription' OR actor_role = 'super_admin')",
    );
  });

  it('platforma jurnali standart holatda cheksiz saqlanadi (0)', async () => {
    const { service, builders } = makeService(0);

    await service.purgeOldLogs();

    // Faqat korxona tozalashi bo'ldi — platforma dalili uchun so'rov yo'q.
    expect(builders).toHaveLength(1);
  });

  it('muddat qo‘yilsa platforma jurnali ham tozalanadi', async () => {
    const { service, builders } = makeService(730);

    await service.purgeOldLogs();

    expect(builders).toHaveLength(2);
    const platformPurge = builders[1];
    expect(platformPurge.conditions.join(' ')).toContain(
      "(entity_type = 'subscription' OR actor_role = 'super_admin')",
    );
    expect(platformPurge.conditions.join(' ')).not.toContain('company_id');
    expect(platformPurge.executed).toBe(true);
  });
});
