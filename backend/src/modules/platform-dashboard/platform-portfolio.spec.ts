import { SubscriptionState, SubscriptionStatus } from '../../common/enums';
import { buildPortfolio, type PortfolioCompany } from './platform-portfolio';

const DAY = 24 * 60 * 60 * 1000;
const now = new Date('2026-08-23T12:00:00.000Z');
const defaults = { graceDays: 3, warnDays: 7 };
const purgeThreshold = new Date(now.getTime() - 365 * DAY);

function company(over: Partial<PortfolioCompany> = {}): PortfolioCompany {
  return {
    id: over.id ?? 'c1',
    name: over.name ?? 'Korxona',
    isActive: true,
    subscriptionStatus: SubscriptionStatus.ACTIVE,
    subscriptionExpiresAt: new Date(now.getTime() + 60 * DAY),
    isUnlimited: false,
    suspendedAt: null,
    graceDays: null,
    archivedAt: null,
    monthlyFee: null,
    ...over,
  };
}

function build(
  rows: PortfolioCompany[],
  admins: string[] = rows.map((r) => r.id),
) {
  return buildPortfolio(rows, {
    defaults,
    now,
    purgeThreshold,
    hasAdmin: (id) => admins.includes(id),
  });
}

describe('buildPortfolio', () => {
  it('ko‘rsatkichlar hisoblangan holatdan chiqadi (xom statusdan emas)', () => {
    // Muddati o'tgan korxonaning ustuni hali `active` bo'lib turadi —
    // «Faol obunalar» uni sanamasligi kerak, aks holda ekranda ikki xil
    // haqiqat paydo bo'ladi (kartada 4, diagrammada 3).
    const rows = [
      company({ id: 'a' }),
      company({
        id: 'b',
        subscriptionExpiresAt: new Date(now.getTime() - 30 * DAY),
      }),
      company({
        id: 'c',
        subscriptionStatus: SubscriptionStatus.TRIAL,
        subscriptionExpiresAt: new Date(now.getTime() + 5 * DAY),
      }),
    ];

    const { counts, distribution } = build(rows);

    expect(counts.total).toBe(3);
    expect(counts.active).toBe(1);
    expect(counts.expired).toBe(1);
    // Sinov muddati tugashiga 5 kun — «tugash arafasida».
    expect(counts.expiringSoon).toBe(1);
    const byState = Object.fromEntries(
      distribution.map((d) => [d.state, d.count]),
    );
    expect(byState[SubscriptionState.ACTIVE]).toBe(counts.active);
    expect(byState[SubscriptionState.EXPIRED]).toBe(counts.expired);
  });

  it('MRR faqat pul to‘layotgan mijozlardan yig‘iladi', () => {
    const rows = [
      company({ id: 'a', monthlyFee: '500000.00' }),
      // Muhlatdagi — hali mijoz, lekin daromad xavf ostida.
      company({
        id: 'b',
        monthlyFee: '300000.00',
        subscriptionExpiresAt: new Date(now.getTime() - 1 * DAY),
      }),
      // Muddati butunlay o'tgan — daromad emas.
      company({
        id: 'c',
        monthlyFee: '900000.00',
        subscriptionExpiresAt: new Date(now.getTime() - 30 * DAY),
      }),
      // To'xtatilgan va arxivlangan ham hisobga kirmaydi.
      company({
        id: 'd',
        monthlyFee: '800000.00',
        subscriptionStatus: SubscriptionStatus.SUSPENDED,
        suspendedAt: new Date(now.getTime() - 2 * DAY),
      }),
      company({ id: 'e', monthlyFee: '700000.00', isActive: false }),
    ];

    const { mrr, mrrAtRisk } = build(rows);

    expect(mrr).toBe(800000);
    expect(mrrAtRisk).toBe(300000);
  });

  it('rahbari yo‘q korxona alohida sanaladi va ish navbatida birinchi turadi', () => {
    const rows = [
      company({
        id: 'expired',
        subscriptionExpiresAt: new Date(now.getTime() - 30 * DAY),
      }),
      company({ id: 'orphan' }),
    ];

    const { counts, worklist } = build(rows, ['expired']);

    expect(counts.noAdmin).toBe(1);
    expect(worklist[0]).toMatchObject({
      companyId: 'orphan',
      reason: 'no_admin',
    });
    expect(worklist[1]).toMatchObject({
      companyId: 'expired',
      reason: 'expired',
    });
  });

  it('arxivdagi korxona rahbarsizlik uchun ogohlantirmaydi', () => {
    const rows = [company({ id: 'arxiv', isActive: false })];
    const { counts, worklist } = build(rows, []);

    expect(counts.noAdmin).toBe(0);
    expect(counts.archived).toBe(1);
    expect(worklist).toHaveLength(0);
  });

  it('saqlash muddatini o‘tagan arxiv tozalash navbatiga tushadi', () => {
    const rows = [
      company({
        id: 'old',
        isActive: false,
        archivedAt: new Date(now.getTime() - 400 * DAY),
      }),
      company({
        id: 'fresh',
        isActive: false,
        archivedAt: new Date(now.getTime() - 10 * DAY),
      }),
    ];

    const { counts, worklist } = build(rows, []);

    expect(counts.purgeReady).toBe(1);
    expect(worklist.map((w) => w.companyId)).toEqual(['old']);
  });

  it('cheksiz obuna faqat arxivlanmagan korxonada sanaladi', () => {
    const rows = [
      company({ id: 'a', isUnlimited: true }),
      company({ id: 'b', subscriptionExpiresAt: null }),
      company({ id: 'c', isUnlimited: true, isActive: false }),
    ];

    expect(build(rows).counts.unlimited).toBe(2);
  });
});
