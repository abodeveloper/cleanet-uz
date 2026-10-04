import { PayRateChangeService } from './pay-rate-change.service';
import {
  PayRateChangeSource,
  PayRateChangeStatus,
  type PayRateChange,
} from '../../../entities/pay-rate-change.entity';

/**
 * `submitChange` — haqiqiy oqim, soxta ombor bilan.
 *
 * Foydalanuvchi ko'rsatgan xato: haydovchi foizi ertaga 10 → 9 qilib
 * saqlangach, BOSHQA tarif saqlanganda forma 9 ni yana yubordi va server
 * uni hozirgi 10 bilan solishtirib ikkinchi marta rejalashtirdi — ekranda
 * bir xil ikki karta turardi.
 */
type State = Record<string, number>;

function setup(initial: State) {
  let current: State = { ...initial };
  const rows: PayRateChange[] = [];
  let seq = 0;
  const changeRepo = {
    create: (o: Partial<PayRateChange>) => ({ ...o }) as PayRateChange,
    save: async (row: PayRateChange) => {
      if (!row.id) {
        row.id = `c${++seq}`;
        row.createdAt = new Date(Date.now() + seq);
        rows.push(row);
      }
      return row;
    },
    findOne: async ({ where }: { where: { id: string } }) =>
      rows.find((r) => r.id === where.id) ?? null,
    find: async ({ where }: { where: Partial<PayRateChange> }) =>
      rows
        .filter(
          (r) =>
            r.source === where.source &&
            (where.status === undefined || r.status === where.status),
        )
        .sort(
          (a, b) =>
            new Date(a.effectiveAt).getTime() -
            new Date(b.effectiveAt).getTime(),
        ),
  };
  const svc = Object.create(
    PayRateChangeService.prototype,
  ) as PayRateChangeService;
  Object.assign(svc, {
    changeRepo,
    tenantService: { requireCompanyId: () => 'co1' },
    recipients: {
      actorById: async () => ({ name: 'Rahbar', role: 'company_admin' }),
    },
    notifications: { deliver: async () => undefined },
    // Butun korxona bo'yicha qayta hisob — alohida test (`netDiffs`).
    recomputeAll: async () => undefined,
  });

  const model = {
    source: PayRateChangeSource.SETTINGS,
    workerId: null,
    get current() {
      return current;
    },
    load: async () => current,
    apply: (s: State, flat: Record<string, unknown>) => ({
      ...s,
      ...(flat as State),
    }),
    read: (s: State, k: string) => s[k] ?? 0,
    fieldChanges: (a: State, b: State, flat: Record<string, unknown>) =>
      Object.keys(flat).map((k) => ({
        key: k,
        field: 'driverPickupPercent' as const,
        from: a[k] ?? 0,
        to: b[k] ?? 0,
      })),
    // Bitta xodim — har qanday farq unga ta'sir qiladi.
    workerDiffs: (a: State, b: State) => {
      const diffs = Object.keys(b)
        .filter((k) => a[k] !== b[k])
        .map((k) => ({
          key: k,
          field: 'driverPickupPercent' as const,
          from: a[k],
          to: b[k],
        }));
      return diffs.length ? { w1: diffs } : {};
    },
    toPatch: (flat: Record<string, unknown>) => flat,
    fromPatch: (patch: Record<string, unknown>) => patch,
    correctionScope: () => true,
  };
  const actor = { userId: 'admin', role: 'company_admin' } as never;
  const submit = (requested: State, effective: string) =>
    (
      svc as unknown as {
        submitChange: (...a: unknown[]) => Promise<{ status: string }>;
      }
    ).submitChange(model, requested, effective, actor, {
      applyNow: async (flat: State) => {
        current = { ...current, ...flat };
      },
    });
  const scheduled = () =>
    rows.filter((r) => r.status === PayRateChangeStatus.SCHEDULED);
  return { submit, scheduled, rows, getCurrent: () => current };
}

describe('rate change — rejalashtirilganni hisobga olish', () => {
  it('forma rejalashtirilgan qiymatni qayta yuborsa — ikkinchi reja YO‘Q', async () => {
    const t = setup({ pickup: 10, wash: 2600 });
    expect((await t.submit({ pickup: 9, wash: 2600 }, 'tomorrow')).status).toBe(
      'scheduled',
    );
    // Forma yangilanmagan: pickup hali 9, faqat wash o'zgardi.
    await t.submit({ pickup: 9, wash: 2200 }, 'tomorrow');
    const pending = t.scheduled();
    expect(pending).toHaveLength(1);
    expect(pending[0].patch).toEqual({ pickup: 9, wash: 2200 });
  });

  it('forma HOZIRGI qiymatni yuborsa ham reja bosilmaydi', async () => {
    const t = setup({ pickup: 10 });
    await t.submit({ pickup: 9 }, 'tomorrow');
    expect((await t.submit({ pickup: 10 }, 'tomorrow')).status).toBe('none');
    expect(t.scheduled()[0].patch).toEqual({ pickup: 9 });
  });

  it('bir sanaga — bitta yozuv (birlashadi)', async () => {
    const t = setup({ pickup: 10 });
    await t.submit({ pickup: 9 }, 'tomorrow');
    await t.submit({ pickup: 8 }, 'tomorrow');
    expect(t.scheduled()).toHaveLength(1);
    expect(t.scheduled()[0].patch).toEqual({ pickup: 8 });
    expect(t.scheduled()[0].fieldChanges[0]).toMatchObject({ from: 10, to: 8 });
  });

  it('«hozirdan» keyingi rejadagi o‘sha maydonni almashtiradi', async () => {
    const t = setup({ pickup: 10 });
    await t.submit({ pickup: 12 }, 'tomorrow');
    await t.submit({ pickup: 11 }, 'now');
    expect(t.getCurrent().pickup).toBe(11);
    // Ertangi 12 bekor — aks holda «hozirdan 11» ertaga bosilib ketardi.
    expect(t.scheduled()).toHaveLength(0);
  });
});

describe('rate change — xodim uchun bir lahzadagi natija', () => {
  it('korxona 5 → 4 va shaxsiy 5 → 10 bir kunda — xodim 5 → 10 ni ko‘radi', () => {
    const { netDiffs } = jest.requireActual('./pay-rate-change.service');
    const d = (from: number, to: number) => ({
      key: 'driverDeliveryPercent',
      field: 'driverDeliveryPercent',
      from,
      to,
    });
    expect(netDiffs([[d(5, 4)], [d(4, 10)]])).toEqual([d(5, 10)]);
    // Qaytib o'z joyiga kelsa — o'zgarish yo'q.
    expect(netDiffs([[d(5, 4)], [d(4, 5)]])).toEqual([]);
  });
});
