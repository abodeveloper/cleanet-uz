import { readFileSync } from 'fs';
import { join } from 'path';
import { describe, expect, it } from 'vitest';
import {
  isPayoutDue,
  isoWeekdayOfKey,
  nextPayoutDay,
  payoutPeriodEndDay,
  PAYOUT_RHYTHMS,
  previousPayoutDay,
  resolvePayoutRhythm,
  payoutComponents,
  mergePayoutParts,
  payoutPartLabelKey,
} from './payout-rhythm';

/**
 * To'lov ritmi — backend `common/utils/payout-rhythm.util.ts` ning ko'zgusi.
 * Ikkisi ajralib ketsa sozlamalar oynasida ko'rsatilgan «keyingi to'lov»
 * kassirning ro'yxatidan farq qilardi va buni faqat pul berish kuni
 * sezilardi.
 */
describe("to'lov ritmi (web/mobil ko'zgusi)", () => {
  it('kunlik — har kuni', () => {
    expect(isPayoutDue('daily', '2026-09-20')).toBe(true);
  });

  it('haftalik — faqat tanlangan kunda', () => {
    expect(isoWeekdayOfKey('2026-09-21')).toBe(1);
    expect(
      isPayoutDue('weekly', '2026-09-21', { weekday: 1, dayOfMonth: 5 }),
    ).toBe(true);
    expect(
      isPayoutDue('weekly', '2026-09-22', { weekday: 1, dayOfMonth: 5 }),
    ).toBe(false);
  });

  it('«oyda ikki marta» yo‘q — tanlovda ham, o‘qishda ham oyda bir marta', () => {
    expect(PAYOUT_RHYTHMS).not.toContain('semi_monthly' as never);
    expect(isPayoutDue('semi_monthly', '2026-09-15')).toBe(false);
    expect(isPayoutDue('semi_monthly', '2026-09-05')).toBe(true);
    expect(resolvePayoutRhythm({ wageType: 'none', workRhythm: 'semi_monthly' })).toBe(
      'monthly',
    );
  });

  it('oylik 31-kun qisqa oyda oxirgi kunga qisiladi', () => {
    const s = { weekday: 1, dayOfMonth: 31 };
    expect(isPayoutDue('monthly', '2026-02-28', s)).toBe(true);
    expect(isPayoutDue('monthly', '2026-09-30', s)).toBe(true);
  });

  it('jadval HAMMAGA bitta — korxona sozlamasidan', () => {
    const base = { workRhythm: 'weekly' as const };
    for (const wageType of ['daily', 'daily_fixed', 'none']) {
      expect(resolvePayoutRhythm({ ...base, wageType })).toBe('weekly');
    }
    // Eski oklad (migratsiya qilinmagan reja) — oyda bir marta.
    expect(resolvePayoutRhythm({ ...base, wageType: 'monthly' })).toBe('monthly');
  });

  it('xodimga alohida ritm tanlovi YO‘Q — reja oynasida ham, so‘rovda ham', () => {
    const dialog = readFileSync(
      join(__dirname, '../../components/payroll/CompensationPlanDialog.tsx'),
      'utf8',
    );
    expect(dialog).not.toMatch(/payoutRhythm:|PAYOUT_RHYTHMS/);
    // Jadval KORXONANIKI — xodim oynasida «Pul beriladi» bloki YO'Q
    // (takror edi: oynada hech narsa uni o'zgartirmaydi).
    expect(dialog).not.toMatch(/payoutComponents\(|compensationPlan\.schedule\./);
  });

  it('keyingi to‘lov kuni topiladi (bugun ham bo‘lishi mumkin)', () => {
    const s = { weekday: 1, dayOfMonth: 5 };
    expect(nextPayoutDay('monthly', '2026-09-05', s)).toBe('2026-09-05');
    expect(nextPayoutDay('monthly', '2026-09-06', s)).toBe('2026-10-05');
    expect(nextPayoutDay('daily', '2026-09-06', s)).toBe('2026-09-06');
  });

  it('tanlov ro‘yxati backenddagi SELECTABLE_PAYOUT_RHYTHMS bilan bir xil', () => {
    const backend = readFileSync(
      join(__dirname, '../../../../backend/src/common/enums/index.ts'),
      'utf8',
    );
    const start = backend.indexOf('export const SELECTABLE_PAYOUT_RHYTHMS');
    const block = backend.slice(start, backend.indexOf('];', start));
    const values = [...block.matchAll(/PayoutRhythm\.([A-Z_]+)/g)].map((m) =>
      m[1]!.toLowerCase(),
    );
    // Ro'yxatda bo'lmagan qiymat — sozlamada tanlab bo'lmaydigan
    // «ko'rinmas» ritm; ortiqchasi — server rad etadigan tanlov.
    expect(values.sort()).toEqual([...PAYOUT_RHYTHMS].sort());
    expect(PAYOUT_RHYTHMS).not.toContain('on_demand' as never);
  });
});

describe('avans — faqat oylikchida', () => {
  it('to‘lov kuni bor xodimga avans turidagi pul «Avans», kunlikda — oddiy «Berildi»', async () => {
    const { isAdvancePayout } = await import('./account-statement');
    const row = { kind: 'payout' as const, paymentType: 'advance' };
    // Qaror YOZUVNING O'ZIDAN: joriy sozlama tarixni qayta o'qimasin.
    // Xodim oylikdan kunlikka o'tkazilganda o'tgan oylardagi «Avans»
    // qatorlari jimgina oddiy «Berildi» ga aylanib ketardi.
    expect(isAdvancePayout(row)).toBe(true);
    expect(isAdvancePayout({ ...row, paymentType: 'settlement' })).toBe(false);
    expect(isAdvancePayout({ ...row, kind: 'work' })).toBe(false);
  });

  it('to‘lov oynasi tanlovni maosh turidan quradi — «Hisob-kitob» tanlovi yo‘q', () => {
    const dialog = readFileSync(
      join(__dirname, '../../components/finance/RecordEmployeePaymentDialog.tsx'),
      'utf8',
    );
    expect(dialog).toMatch(/kindAdvance/);
    expect(dialog).toMatch(/kindSalary/);
    expect(dialog).not.toMatch(/payroll\.accounts\.settlement'/);
  });
});

/**
 * Kechikkan to'lov va davr chegarasi — backend ko'zgusi.
 *
 * Ikki qoida ikki joyda yozilsa kassir ekranidagi «kechikkan» belgisi
 * server ro'yxatidan farq qilardi.
 */
describe('kechikkan to‘lov — backend bilan bir xil', () => {
  const schedule = { weekday: 1, dayOfMonth: 5 };

  it('oylikda oldingi to‘lov kuni', () => {
    expect(previousPayoutDay('monthly', '2026-10-20', schedule)).toBe(
      '2026-10-05',
    );
    expect(previousPayoutDay('monthly', '2026-10-05', schedule)).toBe(
      '2026-09-05',
    );
  });

  it('kunlikda kechikish YO‘Q', () => {
    expect(previousPayoutDay('daily', '2026-10-07', schedule)).toBe(null);
    expect(payoutPeriodEndDay('daily', '2026-10-07')).toBe(null);
  });

  it('davr oxiri: oylikda o‘tgan oy, haftalikda kecha', () => {
    expect(payoutPeriodEndDay('monthly', '2026-10-05')).toBe('2026-09-30');
    expect(payoutPeriodEndDay('monthly', '2026-03-05')).toBe('2026-02-28');
    expect(payoutPeriodEndDay('weekly', '2026-10-05')).toBe('2026-10-04');
  });

  it('ekran kechikkanni KO‘RSATADI', () => {
    const page = readFileSync(
      join(__dirname, '..', '..', 'pages', 'PaydayPage.tsx'),
      'utf8',
    );
    expect(page).toContain('r.overdue');
    // Summa — BUGUN beriladigani (qoldiq emas).
    expect(page).toContain('formatMoney(r.payable)');
    // Qator NIMA UCHUN to'lanayotganini ODDIY gap bilan aytadi
    // («19–25 sentabr ish haqi», «Avgust oyligi») va tepada ish haqi /
    // oylik kuni ALOHIDA — `payday-reason.ts`.
    expect(page).toContain('paydayReasons(r.parts)');
    expect(page).toContain('paydayToday(');
    // «Hisobda yana …» qaytmasin — foydalanuvchi uni chalkash deb ko'rsatgan.
    expect(page).not.toContain('payday.later');
  });
});

describe('jadval PULNING TURIGA qarab — backend bilan bir xil', () => {
  it('oylik + ish: oklad oyda bir, ish haqi korxona jadvalida', () => {
    expect(
      payoutComponents({ wageType: 'monthly', workRatesEnabled: true, workRhythm: 'weekly' }),
    ).toEqual([
      { kind: 'base', rhythm: 'monthly', wage: 'monthly' },
      { kind: 'work', rhythm: 'weekly' },
    ]);
    // Kunlik stavka (ikkala rejim) — korxona jadvalida.
    expect(
      payoutComponents({ wageType: 'daily_fixed', workRatesEnabled: false, workRhythm: 'weekly' }),
    ).toEqual([{ kind: 'base', rhythm: 'weekly', wage: 'daily' }]);
    // Kunlik + ish — BITTA to'lov kuni: kunlik ham ish haqi jadvalida.
    expect(
      payoutComponents({ wageType: 'daily', workRatesEnabled: true, workRhythm: 'weekly' }),
    ).toEqual([
      { kind: 'base', rhythm: 'weekly', wage: 'daily' },
      { kind: 'work', rhythm: 'weekly' },
    ]);
    // Faqat kunlik stavka — ham korxona jadvalida (hammaga bitta).
    expect(
      payoutComponents({ wageType: 'daily', workRatesEnabled: false, workRhythm: 'weekly' }),
    ).toEqual([{ kind: 'base', rhythm: 'weekly', wage: 'daily' }]);
    expect(
      payoutComponents({ wageType: 'none', workRatesEnabled: true, workRhythm: null }),
    ).toEqual([{ kind: 'work', rhythm: 'weekly' }]);
    expect(
      payoutComponents({ wageType: 'monthly', workRatesEnabled: false, workRhythm: 'weekly' }),
    ).toEqual([{ kind: 'base', rhythm: 'monthly', wage: 'monthly' }]);
  });

  it('ekranda bir xil jadvalli qismlar BITTA qator, nomi «Kunlik va ish haqi»', () => {
    const merged = mergePayoutParts(
      payoutComponents({ wageType: 'daily', workRatesEnabled: true, workRhythm: 'weekly' }),
    );
    expect(merged).toHaveLength(1);
    expect(payoutPartLabelKey(merged[0]!)).toBe('payday.parts.dailyAndWork');
    // Oylik + ish (haftalik) — ikki qator qoladi, nomlari o'zgarmaydi.
    const two = mergePayoutParts(
      payoutComponents({ wageType: 'monthly', workRatesEnabled: true, workRhythm: 'weekly' }),
    );
    expect(two.map(payoutPartLabelKey)).toEqual(['payday.parts.salary', 'payday.parts.work']);
    // Kunlikning haftalik qismi «Oylik» bo'lib ko'rinmasin (nom ritmdan emas).
    expect(payoutPartLabelKey({ kind: 'base', rhythm: 'weekly', wage: 'daily' })).toBe(
      'payday.parts.daily',
    );
    expect(
      resolvePayoutRhythm({ wageType: 'daily', workRatesEnabled: true, workRhythm: 'weekly' }),
    ).toBe('weekly');
  });

  it('ekranlar ikkala qismni chizadi', () => {
    const read = (...p: string[]) =>
      readFileSync(join(__dirname, '..', '..', ...p), 'utf8');
    expect(read('components', 'payroll', 'AccountStatementView.tsx')).toContain(
      'payoutParts',
    );
    expect(read('modules', 'payroll', 'pay-terms.ts')).toContain('payout.components');
  });
});

describe('oylikchi — «to‘lov kuni taxminan qancha»', () => {
  // Qoldiq jonli: oy o'rtasida katta raqam «bugungacha ishlab topilgan».
  // To'lov kuni esa o'tgan oy uchun beriladi, shuning uchun ikkinchi raqam
  // (taxmin) SERVERDA hisoblanadi va ikkala ekranda ham chiziladi.
  const read = (rel: string) => readFileSync(join(__dirname, rel), 'utf8');

  it('server taxminni davr oxirigacha qolgan oklad bilan beradi', () => {
    const service = read('../../../../backend/src/modules/payroll/payroll.service.ts');
    expect(service).toMatch(/payout: await this\.payoutWithForecast\(/);
    const fn = service.slice(service.indexOf('private async payoutWithForecast'));
    expect(fn).toMatch(/payoutPeriodEndDay\(/);
    expect(fn).toMatch(/periodEnd <= todayKey/);
    // Ish davri chegarasi — hisob-kitob bilan bir xil.
    expect(fn).toMatch(/isEmployedOn\(spans, key\)/);
  });

  it('web va mobil taxminni chizadi', () => {
    for (const rel of [
      '../../components/payroll/AccountStatementView.tsx',
      '../../../../mobile/src/features/payroll/AccountStatementList.tsx',
    ]) {
      const src = read(rel);
      expect(src).toMatch(/payout\??\.forecast/);
      expect(src).toMatch(/payroll\.statement\.forecast\.hint/);
      expect(src).toMatch(/payroll\.statement\.forecast\.earned/);
    }
  });
});
