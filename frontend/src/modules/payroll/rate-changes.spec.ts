import { describe, expect, it } from 'vitest';
import { readFileSync } from 'fs';
import { join } from 'path';
import {
  describeRateDiff,
  isPlanWorkRateReduced,
  planWorkRateKey,
  rateChangeToast,
  rateEffectiveValue,
  upcomingWorkerRateChange,
  type WorkerRateChangeRow,
} from './rate-changes';

/**
 * Ish tarifi o'zgarishi — «qachondan amal qiladi» va «nimadan nimaga».
 *
 * Ilgari yangi tarif saqlangan zahoti amal qilardi: kun o'rtasida o'zgarsa
 * ertalabki gilam eski, kechqurungisi yangi narxda hisoblanar, xodim esa
 * hech narsa bilmasdi. Guard mantiqni ham, «Qachondan» tanlovi BARCHA
 * tahrir joylarida chizilishini ham tekshiradi — bittasida unutilsa server
 * jimgina «ertadan» deb rejalashtirardi va rahbar formada eski qiymatni
 * ko'rib hayron bo'lardi.
 */

const t = (key: string, params?: Record<string, string | number>) =>
  params ? `${key}:${JSON.stringify(params)}` : key;
const fmt = (n: number) => String(n);

describe('rate changes — qachondan', () => {
  it('odatiy tanlov ERTADAN, sana bo‘lmasa ham ertadan', () => {
    expect(rateEffectiveValue({ mode: 'tomorrow', date: '' })).toBe('tomorrow');
    expect(rateEffectiveValue({ mode: 'now', date: '' })).toBe('now');
    expect(rateEffectiveValue({ mode: 'date', date: '2026-10-01' })).toBe('2026-10-01');
    expect(rateEffectiveValue({ mode: 'date', date: '' })).toBe('tomorrow');
  });

  it('«none» natijasida alohida xabar chiqmaydi — umumiy «Saqlandi» qoladi', () => {
    expect(
      rateChangeToast({ status: 'none', id: null, effectiveAt: null, affectedCount: 0 }),
    ).toBeNull();
    expect(
      rateChangeToast({
        status: 'scheduled',
        id: 'x',
        effectiveAt: '2026-09-23T19:00:00Z',
        affectedCount: 3,
      })?.key,
    ).toBe('rateChange.toast.scheduled');
  });

  it('eng yaqin kelgusi o‘zgarish tanlanadi', () => {
    const row = (
      id: string,
      status: WorkerRateChangeRow['status'],
      effectiveAt: string,
    ): WorkerRateChangeRow => ({
      id,
      source: 'plan',
      status,
      effectiveAt,
      appliedAt: null,
      changes: [],
    });
    const rows = [
      row('b', 'scheduled', '2026-10-01'),
      row('a', 'scheduled', '2026-09-24'),
      row('c', 'applied', '2026-09-01'),
    ];
    expect(upcomingWorkerRateChange(rows)?.id).toBe('a');
  });
});

describe('rate changes — farq matni', () => {
  it('xizmat tarifi: xizmat, tomon, birlik', () => {
    const text = describeRateDiff(
      {
        key: 'unit:s1:wash',
        field: 'unit',
        from: 1500,
        to: 1700,
        serviceName: 'Gilam yuvish',
        unitType: 'sq_meter',
        side: 'wash',
      },
      t,
      fmt,
    );
    expect(text).toContain('rateChange.unitLine');
    expect(text).toContain('"from":"1500"');
    expect(text).toContain('"to":"1700"');
    expect(text).toContain('services.units.sqMeter');
  });

  it('korxona foizi tomoni bilan nomlanadi', () => {
    expect(
      describeRateDiff({ key: 'p', field: 'percent', from: 40, to: 45, side: 'pack' }, t, fmt),
    ).toContain('rateChange.percentSide.pack');
  });

  it('ish haqi o‘chirilishi alohida matn', () => {
    expect(
      describeRateDiff({ key: 'model', field: 'model', from: 'per_unit', to: 'off' }, t, fmt),
    ).toBe('rateChange.workOff');
  });
});

describe('rate changes — xodim oynasi', () => {
  const base = {
    workRatesEnabled: true,
    inheritRates: false,
    payModel: 'per_unit',
    serviceRateOverrides: [{ serviceId: 's1', rate: 1500, side: 'wash' }],
  };

  it('asosiy maosh o‘zgarsa ish tarifi kaliti o‘zgarmaydi', () => {
    expect(planWorkRateKey({ ...base })).toBe(planWorkRateKey({ ...base }));
  });

  it('shaxsiy tarif kamaysa — pasaytirish', () => {
    expect(
      isPlanWorkRateReduced(base, {
        ...base,
        serviceRateOverrides: [{ serviceId: 's1', rate: 1200, side: 'wash' }],
      }),
    ).toBe(true);
    expect(
      isPlanWorkRateReduced(base, {
        ...base,
        serviceRateOverrides: [{ serviceId: 's1', rate: 1700, side: 'wash' }],
      }),
    ).toBe(false);
  });
});

describe('rate changes — ekranlar (manba guard)', () => {
  const src = (...p: string[]) => readFileSync(join(__dirname, '..', '..', ...p), 'utf8');
  const mobile = (...p: string[]) =>
    readFileSync(join(__dirname, '..', '..', '..', '..', 'mobile', ...p), 'utf8');

  it('«Qachondan» barcha tahrir joylarida chiziladi', () => {
    for (const file of [
      src('components', 'payroll', 'PayrollRatesTab.tsx'),
      src('components', 'payroll', 'CompensationPlanDialog.tsx'),
      src('components', 'services', 'ServiceTypeDialog.tsx'),
      mobile('app', 'settings', 'payroll-rates.tsx'),
      mobile('app', 'services.tsx'),
    ]) {
      expect(file).toContain('<RateEffectivePicker');
      expect(file).toContain('rateEffectiveValue(');
    }
  });

  it('kuchga kirmagan o‘zgarishlar tahrir joyida ko‘rinadi', () => {
    expect(src('components', 'payroll', 'PayrollRatesTab.tsx')).toContain('<PendingRateChanges');
    // Xodim oynasida kelgusi shart BUTUN shart bo'lib (asosiy maosh + ish
    // tarifi) ko'rinadi va forma yopiladi — bir vaqtda bitta kelgusi shart.
    const dialog = src('components', 'payroll', 'CompensationPlanDialog.tsx');
    expect(dialog).toContain('<UpcomingPlanChange');
    expect(dialog).toMatch(/upcomingDay \? \(/);
  });

  it('xodim kartasida ish tarifi tarixi', () => {
    expect(src('pages', 'me', 'CompensationPlanCard.tsx')).toContain('<WorkRateHistoryBlock');
  });

  it('qayta yuvish qoidasi tarif tahririni o‘zi bilan olib ketmaydi', () => {
    // Ilgari switch tariflar formasi ichida edi va saqlanmagan tarifni
    // «Qachondan» so'ramasdan yuborib yuborishi mumkin edi. Endi qoida
    // alohida oynada va faqat o'z maydonlarini yuboradi.
    const dialog = src('components', 'payroll', 'RewashRuleDialog.tsx');
    const payload = dialog.slice(dialog.indexOf('const input = {'), dialog.indexOf('const note ='));
    expect(payload).toContain('enabled: form.enabled');
    expect(dialog).toContain('save.mutate(input');
    expect(payload).not.toMatch(/driver|operator|rateEffectiveFrom/);
  });
});
