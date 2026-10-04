import { payoutPeriodEndDay, weeklyPeriodContaining } from './payout-rhythm.util';
import { PayoutRhythm } from '../enums';
import { buildStatementRange } from '../../modules/payroll/account-statement';

/**
 * Xodim hisobi haftalik jadvalda TO'LOV DAVRI bo'yicha ko'rsatiladi
 * (foydalanuvchi: «haftada yopyapmiz, nega oylik hisobot?»). Hafta —
 * DOIM dushanba–yakshanba, to'lov kunidan qat'i nazar; to'lov kuni —
 * yakshanbadan keyingi birinchi sozlangan kun. Ilgari davr «to'lov kunidan
 * oldingi 7 kun» edi va shanba to'lovda hafta «shanba–juma» bo'lardi.
 */
describe('haftalik to‘lov davri', () => {
  const sat = { weekday: 6, dayOfMonth: 5 };
  const mon = { weekday: 1, dayOfMonth: 5 };

  it('shanba to‘lovda ham hafta dushanba–yakshanba, to‘lov keyingi shanba', () => {
    expect(weeklyPeriodContaining('2026-09-22', sat)).toEqual({
      from: '2026-09-21',
      to: '2026-09-27',
      payday: '2026-10-03',
    });
  });

  it('dushanba to‘lovda — kechikishsiz: yakshanbaning ertasi', () => {
    expect(weeklyPeriodContaining('2026-09-22', mon)).toEqual({
      from: '2026-09-21',
      to: '2026-09-27',
      payday: '2026-09-28',
    });
  });

  it('to‘lov kuni o‘tgan dushanba–yakshanbani to‘laydi', () => {
    // Shanba 3-oktabr: 21–27 sentabr haftasi; 28-sentabr–2-oktabr keyingisiga.
    expect(payoutPeriodEndDay(PayoutRhythm.WEEKLY, '2026-10-03')).toBe('2026-09-27');
    // Dushanba to'lovda — kechagi yakshanbagacha.
    expect(payoutPeriodEndDay(PayoutRhythm.WEEKLY, '2026-09-28')).toBe('2026-09-27');
  });

  it('hafta oy chegarasini kesib o‘tadi', () => {
    expect(weeklyPeriodContaining('2026-09-30', sat)).toMatchObject({
      from: '2026-09-28',
      to: '2026-10-04',
    });
  });

  it('davr ko‘chirmasi: boshi + qatorlar = oxiri, joriyda oxiri = qoldiq', () => {
    const events = [
      { kind: 'daily', day: '2026-09-20', amount: 70000 },
      { kind: 'payout', day: '2026-09-19', amount: 490000 },
      { kind: 'daily', day: '2026-09-26', amount: 70000 },
    ] as never[];
    const st = buildStatementRange({
      balance: 70000,
      key: '2026-09-19',
      from: '2026-09-19',
      to: '2026-09-25',
      events,
    });
    // balance 70 000 − (−490 000 + 70 000 + 70 000) = 420 000
    expect(st.opening).toBe(420000);
    expect(st.closing).toBe(0);
    expect(st.days.map((d) => d.day)).toEqual(['2026-09-20', '2026-09-19']);
  });
});

describe('odatiy to‘lov kuni — dushanba', () => {
  it('yangi korxonada to‘lov kuni dushanba: hafta kechikishsiz to‘lanadi', () => {
    // Hafta dushanba–yakshanba; dushanba — yakshanbaning ertasi, kutish yo'q.
    // Boshqa kun tanlansa hafta tugagach kutiladi (sozlamada yoziladi).
    const { DEFAULT_PAYOUT_SCHEDULE } = require('./payout-rhythm.util');
    expect(DEFAULT_PAYOUT_SCHEDULE.weekday).toBe(1);
    const entity = require('node:fs').readFileSync(
      require('node:path').join(__dirname, '..', '..', 'entities', 'payroll-settings.entity.ts'),
      'utf8',
    ) as string;
    expect(entity).toMatch(/name: 'payout_weekday', type: 'int', default: 1/);
  });
});
