import { BadRequestException } from '@nestjs/common';
import { SubscriptionStatus, UserRole } from '../../common/enums';
import { businessDayEndUtc } from '../../common/utils/business-time.util';
import { Company } from '../../entities/company.entity';
import { AuthUser } from '../../common/interfaces/auth.interface';
import { SubscriptionsService } from './subscriptions.service';

const DAY_MS = 24 * 60 * 60 * 1000;

const ACTOR: AuthUser = {
  sub: 'u1',
  userId: 'u1',
  role: UserRole.SUPER_ADMIN,
  companyId: null as unknown as string,
  fullName: 'Super Admin',
};

function makeCompany(overrides: Partial<Company> = {}): Company {
  return {
    id: 'c1',
    name: 'Test korxona',
    subscriptionStatus: SubscriptionStatus.ACTIVE,
    isActive: true,
    subscriptionStartedAt: new Date(),
    subscriptionExpiresAt: null,
    isUnlimited: false,
    suspendedAt: null,
    graceDays: null,
    monthlyFee: null,
    billingNote: null,
    ...overrides,
  } as Company;
}

/**
 * Servis testi — repozitoriylar soddalashtirilgan.
 * Maqsad: obuna holatlari orasidagi o'tishlar (muzlatish, cheksizlik) pul va
 * muddat bilan bog'liq bo'lgani uchun jimgina buzilmasin.
 */
function makeService(
  company: Company,
  lastPaidPeriodEnd: Date | null = null,
  storedInvoices: Record<string, unknown>[] = [],
) {
  const invoices: Record<string, unknown>[] = [];

  const companyRepo = {
    findOne: jest.fn().mockResolvedValue(company),
    save: jest.fn().mockImplementation((c: Company) => Promise.resolve(c)),
  };
  const invoiceRepo = {
    create: jest.fn().mockImplementation((v: Record<string, unknown>) => v),
    save: jest.fn().mockImplementation((v: Record<string, unknown>) => {
      invoices.push(v);
      return Promise.resolve({ ...v, id: `inv${invoices.length}` });
    }),
    find: jest.fn().mockResolvedValue([]),
    // To'langan oxirgi davr — «qayergacha to'langan» shundan olinadi.
    findOne: jest.fn().mockImplementation(({ where }) => {
      // `id` bo'yicha — aniq yozuv; aks holda oxirgi to'langan davr.
      if (where?.id) {
        return Promise.resolve(
          storedInvoices.find((i) => i.id === where.id) ?? null,
        );
      }
      const paid = storedInvoices.filter((i) => i.status === 'paid');
      if (paid.length) {
        return Promise.resolve(
          [...paid].sort(
            (a, b) =>
              (b.periodEnd as Date).getTime() - (a.periodEnd as Date).getTime(),
          )[0],
        );
      }
      return Promise.resolve(
        lastPaidPeriodEnd ? { periodEnd: lastPaidPeriodEnd } : null,
      );
    }),
  };
  const companyAccess = {
    getSnapshot: jest.fn().mockResolvedValue({}),
    getSupportContacts: jest.fn().mockResolvedValue({}),
    invalidate: jest.fn(),
  };
  const domainAudit = { record: jest.fn().mockResolvedValue(undefined) };
  const tenantService = { requireCompanyId: jest.fn() };
  const notifications = { deliver: jest.fn().mockResolvedValue(undefined) };
  const recipients = { byRole: jest.fn().mockResolvedValue([]) };

  // Korxona kartasi javobida rahbar kontakti ham bor — servis uni
  // `CompaniesService` dan oladi.
  const companiesService = {
    findPrimaryAdmins: jest.fn().mockResolvedValue(new Map()),
  };

  const service = new SubscriptionsService(
    companyRepo as never,
    invoiceRepo as never,
    companyAccess as never,
    domainAudit as never,
    tenantService as never,
    notifications as never,
    recipients as never,
    companiesService as never,
  );

  return { service, company, invoices, companyAccess };
}

describe('SubscriptionsService', () => {
  describe("to'xtatish va tiklash", () => {
    it("tiklashda to'xtab turgan vaqt muddatga qaytariladi", async () => {
      const expiresAt = new Date(Date.now() + 20 * DAY_MS);
      const { service, company } = makeService(
        makeCompany({ subscriptionExpiresAt: expiresAt }),
      );

      await service.suspend('c1', {}, ACTOR);
      expect(company.subscriptionStatus).toBe(SubscriptionStatus.SUSPENDED);
      expect(company.suspendedAt).not.toBeNull();

      // 5 kun to'xtab turdi.
      company.suspendedAt = new Date(Date.now() - 5 * DAY_MS);
      await service.resume('c1', {}, ACTOR);

      // Solishtirish KUN bilan: muddat har doim biznes kunining oxiriga
      // tekislanadi, shuning uchun millisekund farqi test vaqtiga bog'liq
      // bo'lib qolardi (yarim tunda 5 kun 6 ga aylanardi).
      expect(company.subscriptionExpiresAt).toEqual(
        businessDayEndUtc(new Date(expiresAt.getTime() + 5 * DAY_MS)),
      );
      expect(company.suspendedAt).toBeNull();
      expect(company.subscriptionStatus).toBe(SubscriptionStatus.ACTIVE);
    });

    it("bir kun ichida to'xtatib tiklash qo'shimcha kun bermaydi", async () => {
      // Muddat kalendar KUN bilan yuritiladi. Millisekund qo'shilganda
      // bir necha soniyalik to'xtatish ham muddatni 23:59 dan keyingi kunga
      // surib yuborardi — «necha kun qoldi» bir kunga oshib ketardi.
      const expiresAt = businessDayEndUtc(new Date(Date.now() + 20 * DAY_MS));
      const { service, company } = makeService(
        makeCompany({ subscriptionExpiresAt: expiresAt }),
      );

      await service.suspend('c1', {}, ACTOR);
      await service.resume('c1', {}, ACTOR);

      expect(company.subscriptionExpiresAt).toEqual(expiresAt);
    });

    it('tiklashda muddat kun oxirida qoladi', async () => {
      const expiresAt = businessDayEndUtc(new Date(Date.now() + 20 * DAY_MS));
      const { service, company } = makeService(
        makeCompany({ subscriptionExpiresAt: expiresAt }),
      );

      await service.suspend('c1', {}, ACTOR);
      company.suspendedAt = new Date(Date.now() - 5 * DAY_MS);
      await service.resume('c1', {}, ACTOR);

      const restored = company.subscriptionExpiresAt as Date;
      expect(restored).toEqual(
        businessDayEndUtc(new Date(expiresAt.getTime() + 5 * DAY_MS)),
      );
      expect(restored.getTime()).toBe(businessDayEndUtc(restored).getTime());
    });

    it("to'xtatilmagan korxonani tiklash muddatni uzaytirmaydi", async () => {
      const expiresAt = new Date(Date.now() + 20 * DAY_MS);
      const { service, company } = makeService(
        makeCompany({
          subscriptionExpiresAt: expiresAt,
          // Eskirib qolgan belgi — kredit berilmasligi kerak.
          suspendedAt: new Date(Date.now() - 100 * DAY_MS),
        }),
      );

      await service.resume('c1', {}, ACTOR);

      expect(company.subscriptionExpiresAt).toEqual(expiresAt);
      expect(company.suspendedAt).toBeNull();
    });

    it("muddati allaqachon tugagan bo'lsa kredit berilmaydi", async () => {
      const expiresAt = new Date(Date.now() - 30 * DAY_MS);
      const { service, company } = makeService(
        makeCompany({
          subscriptionStatus: SubscriptionStatus.SUSPENDED,
          subscriptionExpiresAt: expiresAt,
          suspendedAt: new Date(Date.now() - 5 * DAY_MS),
        }),
      );

      await service.resume('c1', {}, ACTOR);

      expect(company.subscriptionExpiresAt).toEqual(expiresAt);
    });
  });

  describe('cheksiz rejim', () => {
    it("yoqilganda muddat sanasi o'chirilmaydi", async () => {
      const expiresAt = new Date(Date.now() + 20 * DAY_MS);
      const { service, company } = makeService(
        makeCompany({ subscriptionExpiresAt: expiresAt }),
      );

      await service.updateSubscription('c1', { unlimited: true }, ACTOR);

      expect(company.isUnlimited).toBe(true);
      expect(company.subscriptionExpiresAt).toEqual(expiresAt);
    });

    it("bekor qilinganda saqlangan sana kuchga qaytadi", async () => {
      const expiresAt = new Date(Date.now() + 20 * DAY_MS);
      const { service, company } = makeService(
        makeCompany({ isUnlimited: true, subscriptionExpiresAt: expiresAt }),
      );

      await service.updateSubscription('c1', { unlimited: false }, ACTOR);

      expect(company.isUnlimited).toBe(false);
      expect(company.subscriptionExpiresAt).toEqual(expiresAt);
    });

    it("sana saqlanmagan bo'lsa to'lovlar jurnalidan tiklanadi", async () => {
      // Eski kod cheksiz qilinganda sanani o'chirib yuborardi. Jurnal esa
      // qolgan: korxona to'lagan, muddati hali tugamagan bo'lishi mumkin.
      const paidThrough = new Date(Date.now() + 90 * DAY_MS);
      const { service, company } = makeService(
        makeCompany({ isUnlimited: true, subscriptionExpiresAt: null }),
        paidThrough,
      );

      await service.updateSubscription('c1', { unlimited: false }, ACTOR);

      expect(company.isUnlimited).toBe(false);
      expect(company.subscriptionExpiresAt).toEqual(paidThrough);
    });

    it("sana ham, to'lov tarixi ham bo'lmasa sana so'raladi", async () => {
      const { service } = makeService(
        makeCompany({ isUnlimited: true, subscriptionExpiresAt: null }),
        null,
      );

      await expect(
        service.updateSubscription('c1', { unlimited: false }, ACTOR),
      ).rejects.toThrow(BadRequestException);
    });

    it("cheksiz qilish to'xtatilgan korxonani o'z-o'zidan tiklamaydi", async () => {
      const suspendedAt = new Date(Date.now() - 3 * DAY_MS);
      const { service, company } = makeService(
        makeCompany({
          subscriptionStatus: SubscriptionStatus.SUSPENDED,
          suspendedAt,
          subscriptionExpiresAt: new Date(Date.now() + 10 * DAY_MS),
        }),
      );

      await service.updateSubscription('c1', { unlimited: true }, ACTOR);

      expect(company.subscriptionStatus).toBe(SubscriptionStatus.SUSPENDED);
      expect(company.suspendedAt).toEqual(suspendedAt);
    });
  });

  describe('uzaytirish', () => {
    it('kunlik davr aynan kun bilan qo’shiladi', async () => {
      const { service, company } = makeService(
        makeCompany({ subscriptionExpiresAt: null }),
      );

      await service.renew(
        'c1',
        { unit: 'day', count: 15, amount: 250000 },
        ACTOR,
      );

      expect(company.subscriptionExpiresAt).toEqual(
        businessDayEndUtc(new Date(Date.now() + 15 * DAY_MS)),
      );
      expect(company.isUnlimited).toBe(false);
    });

    it('muddati tugamagan obunada qolgan kunlar yonmaydi', async () => {
      const expiresAt = new Date(Date.now() + 20 * DAY_MS);
      const { service, company } = makeService(
        makeCompany({ subscriptionExpiresAt: expiresAt }),
      );

      await service.renew('c1', { unit: 'day', count: 10, amount: 1 }, ACTOR);

      // Qolgan 20 kun ustiga 10 kun qo'shildi.
      expect(company.subscriptionExpiresAt).toEqual(
        businessDayEndUtc(new Date(expiresAt.getTime() + 10 * DAY_MS)),
      );
    });

    it("oylik to'lovda oylik narx eslab qolinadi", async () => {
      const { service, company } = makeService(makeCompany());

      await service.renew(
        'c1',
        { unit: 'month', count: 3, amount: 1500000 },
        ACTOR,
      );

      expect(company.monthlyFee).toBe('500000.00');
    });

    it("kunlik to'lovda oylik narx taxmin qilinmaydi", async () => {
      const { service, company } = makeService(makeCompany());

      await service.renew('c1', { unit: 'day', count: 7, amount: 100000 }, ACTOR);

      expect(company.monthlyFee).toBeNull();
    });

    it("uzaytirish cheksiz rejimni o'chiradi", async () => {
      const { service, company } = makeService(
        makeCompany({ isUnlimited: true }),
      );

      await service.renew('c1', { unit: 'month', count: 1, amount: 1 }, ACTOR);

      expect(company.isUnlimited).toBe(false);
    });

    it("davr ham, sana ham berilmasa xato", async () => {
      const { service } = makeService(makeCompany());

      await expect(
        service.renew('c1', { amount: 1 }, ACTOR),
      ).rejects.toThrow(BadRequestException);
    });
  });
  describe("to'lov yozuvini tuzatish va bekor qilish", () => {
    const periodStart = new Date(Date.now() + 10 * DAY_MS);
    const periodEnd = new Date(Date.now() + 40 * DAY_MS);

    function withInvoice(status = 'paid') {
      const invoice = {
        id: 'inv1',
        companyId: 'c1',
        periodStart,
        periodEnd,
        amount: '500000.00',
        method: 'cash',
        status,
        paidAt: new Date(),
        note: null,
      };
      const ctx = makeService(
        makeCompany({ subscriptionExpiresAt: periodEnd }),
        null,
        [invoice],
      );
      return { ...ctx, invoice };
    }

    it('summani tuzatish muddatga tegmaydi', async () => {
      const { service, company, invoice } = withInvoice();

      await service.updateInvoice(
        'c1',
        'inv1',
        { amount: 400000 },
        ACTOR,
      );

      expect(invoice.amount).toBe('400000.00');
      expect(company.subscriptionExpiresAt).toEqual(periodEnd);
    });

    it("bekor qilinganda muddat davr boshiga qaytariladi", async () => {
      const { service, company, invoice } = withInvoice();

      await service.cancelInvoice('c1', 'inv1', {}, ACTOR);

      expect(invoice.status).toBe('cancelled');
      // Yozuv o'chirilmaydi — jurnalda qoladi.
      expect(company.subscriptionExpiresAt).toEqual(periodStart);
    });

    it("muddat to'lovdan keyin surilgan bo'lsa ham davr qaytariladi", async () => {
      // To'xtatib turilgan kunlar qaytarilgach muddat `periodEnd` ga teng
      // bo'lmay qoladi. Ilgari shunda bekor qilingan to'lov korxonada
      // tekinga qolib ketardi — endi davr uzunligi ayiriladi.
      const { service, company, invoice } = withInvoice();
      company.subscriptionExpiresAt = new Date(periodEnd.getTime() + 3 * DAY_MS);

      await service.cancelInvoice('c1', 'inv1', {}, ACTOR);

      expect(invoice.status).toBe('cancelled');
      // 30 kunlik davr ayirildi: qo'lda qo'shilgan 3 kun saqlanadi.
      expect(company.subscriptionExpiresAt).toEqual(
        businessDayEndUtc(new Date(periodStart.getTime() + 3 * DAY_MS)),
      );
    });

    it("to'lov sanasi kelajakda bo'lsa qabul qilinmaydi", async () => {
      const { service } = withInvoice();

      await expect(
        service.updateInvoice(
          'c1',
          'inv1',
          { paidAt: new Date(Date.now() + 5 * DAY_MS).toISOString() },
          ACTOR,
        ),
      ).rejects.toThrow(BadRequestException);
    });

    it('bekor qilingan yozuvni tahrirlab bo\'lmaydi', async () => {
      const { service } = withInvoice('cancelled');

      await expect(
        service.updateInvoice('c1', 'inv1', { amount: 1 }, ACTOR),
      ).rejects.toThrow(BadRequestException);
    });

    it("faqat oxirgi to'lovni bekor qilish mumkin", async () => {
      const older = {
        id: 'inv0',
        companyId: 'c1',
        periodStart: new Date(Date.now() - 40 * DAY_MS),
        periodEnd: new Date(Date.now() - 10 * DAY_MS),
        amount: '1.00',
        method: 'cash',
        status: 'paid',
        paidAt: new Date(),
        note: null,
      };
      const newer = {
        id: 'inv1',
        companyId: 'c1',
        periodStart,
        periodEnd,
        amount: '1.00',
        method: 'cash',
        status: 'paid',
        paidAt: new Date(),
        note: null,
      };
      const { service } = makeService(
        makeCompany({ subscriptionExpiresAt: periodEnd }),
        null,
        [older, newer],
      );

      await expect(
        service.cancelInvoice('c1', 'inv0', {}, ACTOR),
      ).rejects.toThrow(BadRequestException);
    });
  });
});
