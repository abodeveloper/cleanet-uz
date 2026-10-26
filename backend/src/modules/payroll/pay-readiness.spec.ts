import { readFileSync } from 'fs';
import { join } from 'path';
import { BadRequestException } from '@nestjs/common';
import { UserRole, WorkLogRole } from '../../common/enums';
import { PayReadinessService } from './pay-readiness.service';

type Row = Record<string, unknown>;

function build(opts: {
  users: Row[];
  plans: Row[];
  services?: Row[];
  /** workerId:serviceId → muzlatiladigan tarif. */
  rates?: Record<string, number>;
}) {
  const byIds = (rows: Row[]) => ({
    find: ({ where }: { where: Record<string, unknown> }) => {
      const key = Object.keys(where).find((k) => k !== 'companyId')!;
      const ids = (where[key] as { _value: string[] })._value;
      return Promise.resolve(
        rows.filter((r) => ids.includes(r[key] as string)),
      );
    },
  });
  const payroll = {
    getSettings: () => Promise.resolve({}),
    snapshotWorkCompletionRates: (
      worker: Row,
      _s: unknown,
      _p: unknown,
      svc: Row,
    ) => ({
      unitRate: String(
        opts.rates?.[`${String(worker.id)}:${String(svc.id)}`] ?? 0,
      ),
      percent: null,
    }),
  };
  return new PayReadinessService(
    byIds(opts.users) as never,
    byIds(opts.plans) as never,
    byIds(opts.services ?? []) as never,
    payroll as never,
  );
}

const washer = { id: 'w1', fullName: 'Bekzod', role: UserRole.WASHER };
const admin = { id: 'a1', fullName: 'Rahbar', role: UserRole.COMPANY_ADMIN };
const configured = (workerId: string, extra: Row = {}) => ({
  workerId,
  configuredAt: new Date(),
  ...extra,
});
const wash = { role: WorkLogRole.WASHER, serviceIds: ['s1'] };
const gilam = { id: 's1', name: 'Gilam' };

describe('PayReadinessService — ishga qo‘yishdan oldin ish haqi', () => {
  it('rejasi tasdiqlanmagan xodim ishga qo‘yilmaydi', async () => {
    const svc = build({
      users: [washer],
      plans: [{ workerId: 'w1', configuredAt: null }],
    });
    await expect(svc.assertCanWork('c', ['w1'], 'w1')).rejects.toThrow(
      /Ish haqingiz hali sozlanmagan/,
    );
    await expect(svc.assertCanWork('c', ['w1'], 'op')).rejects.toThrow(
      /«Bekzod» ning ish haqi/,
    );
  });

  it('rahbar tekshirilmaydi', async () => {
    const svc = build({ users: [admin], plans: [] });
    await expect(
      svc.assertCanWork('c', ['a1'], 'a1', wash),
    ).resolves.toBeUndefined();
  });

  it('xizmatda tarif 0 bo‘lsa ish boshlanmaydi', async () => {
    const svc = build({
      users: [washer],
      plans: [configured('w1')],
      services: [gilam],
    });
    await expect(svc.assertCanWork('c', ['w1'], 'w1', wash)).rejects.toThrow(
      BadRequestException,
    );
    await expect(svc.assertCanWork('c', ['w1'], 'w1', wash)).rejects.toThrow(
      /«Gilam» xizmatida yuvish tarifi/,
    );
  });

  it('tarif bor (yoki shaxsiy) bo‘lsa o‘tadi', async () => {
    const svc = build({
      users: [washer],
      plans: [configured('w1')],
      services: [gilam],
      rates: { 'w1:s1': 5000 },
    });
    await expect(
      svc.assertCanWork('c', ['w1'], 'w1', wash),
    ).resolves.toBeUndefined();
  });

  it('«faqat asosiy maosh» xodimga xizmat tarifi talab qilinmaydi', async () => {
    const svc = build({
      users: [washer],
      plans: [configured('w1', { workRatesEnabled: false })],
      services: [gilam],
    });
    await expect(
      svc.assertCanWork('c', ['w1'], 'w1', wash),
    ).resolves.toBeUndefined();
  });
});

/**
 * Drift-guard: to'siq har ishga qo'yish/tayinlash nuqtasida turishi SHART.
 * Bittasi tushib qolsa xodim o'sha yo'l bilan rejasiz ishlab, haqi 0
 * yozilardi — va tarif ish tugaganda muzlagani uchun tuzatib bo'lmasdi.
 */
describe('ish haqi to‘sig‘i — ulanish nuqtalari', () => {
  const read = (rel: string) =>
    readFileSync(join(__dirname, '..', 'orders', rel), 'utf8');
  const method = (src: string, name: string) => {
    const start = src.indexOf(`  async ${name}(`);
    expect(start).toBeGreaterThan(-1);
    const next = src.indexOf('\n  async ', start + 5);
    return src.slice(start, next === -1 ? undefined : next);
  };
  const cases: Record<string, string[]> = {
    'order-workshop.service.ts': [
      'measureAndWash',
      'joinWash',
      'setWashers',
      'startPackaging',
      'joinPackaging',
      'setPackagers',
    ],
    'order-on-site.service.ts': [
      'assignOnSiteWasher',
      'claimOnSite',
      'startOnSiteWork',
      'joinOnSite',
      'setOnSiteWashers',
      'addOnSiteItems',
    ],
    'order-intake.service.ts': ['assignDriver', 'claimPickup'],
    'order-delivery.service.ts': ['assignDeliveryDriver', 'claimDelivery'],
  };

  for (const [file, names] of Object.entries(cases)) {
    for (const name of names) {
      it(`${file} → ${name}`, () => {
        expect(method(read(file), name)).toContain(
          'this.payReadiness.assertCanWork(',
        );
      });
    }
  }

  it('buyurtma ochishda katalog, xodim va ish haqi tekshiriladi', () => {
    const src = read('orders.service.ts');
    expect(method(src, 'create')).toContain('this.assertCanOpenOrder(');
    const fn = src.slice(src.indexOf('private async assertCanOpenOrder('));
    expect(fn).toContain('noPricedServiceMessage');
    expect(fn).toContain('requiredStaffRoleForOrder');
    expect(fn).toContain('this.payReadiness.assertCanWork(');
  });

  it('«sozlangan» belgisi faqat rahbar saqlaganda qo‘yiladi', () => {
    const payroll = readFileSync(join(__dirname, 'payroll.service.ts'), 'utf8');
    expect(method(payroll, 'updateCompensationPlan')).toContain(
      'plan.configuredAt ??= new Date()',
    );
    const users = readFileSync(
      join(__dirname, '..', 'users', 'users.service.ts'),
      'utf8',
    );
    const sync = users.slice(users.indexOf('private async syncPlanBase('));
    expect(sync.slice(0, sync.indexOf('\n  }\n'))).not.toContain(
      'configuredAt',
    );
  });

  /**
   * «Sozlangan» ni ma'lumot aytadi, belgi emas. Ilgari band yopilishi avval
   * «ko'rib chiqdim» tugmasiga, keyin «saqlash bosildi» belgisiga bog'langan
   * edi — foydalanuvchi ikkalasini ham rad etdi. Bu mexanizm qaytmasin.
   */
  it('tayyorlikni tugma yoki belgi emas, BAZA aytadi', () => {
    const src = (rel: string) =>
      readFileSync(join(__dirname, '..', rel), 'utf8');
    for (const rel of [
      'readiness/readiness.controller.ts',
      'readiness/readiness.service.ts',
      'companies/companies.service.ts',
      'payroll/payroll.controller.ts',
    ]) {
      expect(src(rel)).not.toMatch(/setupReviewed|savedSection|markSaved/);
    }
    expect(src('readiness/readiness.controller.ts')).not.toContain('@Post(');
    // 0 so'm ham kiritilgan qiymat — kassa «kiritilmagan» bo'lib qolmasin.
    expect(
      method(src('ledger/money-places.service.ts'), 'setOpening'),
    ).toContain('place.openingConfirmedAt ??= new Date()');
  });
});
