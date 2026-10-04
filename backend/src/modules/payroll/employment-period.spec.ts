import { readFileSync } from 'fs';
import { join } from 'path';
import { computeBaseSegments } from './payroll-math';
import {
  firstChangedDay,
  isEmployedOn,
  openSpan,
  validateSpans,
} from './employment';

/**
 * Xodimning ISH DAVRLARI — asosiy maosh faqat shu kunlarda.
 *
 * Tarix:
 *  1. Faqat `is_active` bor edi (sanasiz): ketgan oylikchi har oy to'liq
 *     oklad olardi, jonli qoldiq esa nofaol qilingan zahoti ishlangan
 *     kunlarni ham yo'qotardi.
 *  2. Keyin bitta davr (`created_at` → `terminated_at`): qayta
 *     faollashtirishda oradagi kunlar ORQAGA qarab to'lanardi, ishga
 *     kirgan kunni esa qo'yib bo'lmasdi.
 *  3. Endi `employment_periods` — bir nechta davr, bloklashdan ALOHIDA.
 */
describe('ish davrlari — sof qoidalar', () => {
  const spring = { startedOn: '2026-03-01', endedOn: '2026-05-31' };
  const autumn = { startedOn: '2026-09-01', endedOn: null };

  it('kun faqat davr ichida hisoblanadi, oradagi mavsum to‘lanmaydi', () => {
    const spans = [spring, autumn];
    expect(isEmployedOn(spans, '2026-03-01')).toBe(true);
    expect(isEmployedOn(spans, '2026-05-31')).toBe(true);
    expect(isEmployedOn(spans, '2026-07-15')).toBe(false);
    expect(isEmployedOn(spans, '2026-09-24')).toBe(true);
    expect(openSpan(spans)).toBe(autumn);
  });

  it('davrlar kesishmaydi, ochiq davr faqat oxirida', () => {
    expect(validateSpans([spring, autumn])).toBeNull();
    expect(
      validateSpans([spring, { startedOn: '2026-05-20', endedOn: null }]),
    ).not.toBeNull();
    expect(
      validateSpans([{ startedOn: '2026-03-01', endedOn: null }, autumn]),
    ).not.toBeNull();
    expect(
      validateSpans([{ startedOn: '2026-09-10', endedOn: '2026-09-01' }]),
    ).not.toBeNull();
  });

  it('o‘zgargan eng erta kun — muhrlangan oyni himoya qilish uchun', () => {
    // Boshlanishni 23-sentabrdan 1-sentabrga surish: 1-sentabrdan o'zgaradi.
    expect(
      firstChangedDay(
        [{ startedOn: '2026-09-23', endedOn: null }],
        [{ startedOn: '2026-09-01', endedOn: null }],
      ),
    ).toBe('2026-09-01');
    // 15-sentabrda bo'shatish: 16-sentabrdan o'zgaradi.
    expect(
      firstChangedDay([autumn], [{ ...autumn, endedOn: '2026-09-15' }]),
    ).toBe('2026-09-16');
    expect(firstChangedDay([autumn], [autumn])).toBeNull();
  });

  it('ketgan xodim oyning FAQAT ishlagan kunlari uchun oklad oladi', () => {
    // 30 kunlik oy, xodim 10-kuni ketgan → 10/30 oklad.
    const days = Array.from({ length: 10 }, (_, i) => ({
      key: `2026-09-${String(i + 1).padStart(2, '0')}`,
      wageType: 'monthly',
      baseMonthly: 3_000_000,
      dailyRate: 0,
      worked: true,
    }));
    expect(computeBaseSegments({ days }).amount).toBe(1_000_000);
  });
});

describe('ish davrlari — ulanish', () => {
  const read = (...p: string[]) => readFileSync(join(__dirname, ...p), 'utf8');
  const service = read('payroll.service.ts');
  const users = read('..', 'users', 'users.service.ts');
  const employment = read('..', 'users', 'employment.service.ts');

  it('hisob-kitob va taxmin ish davri bo‘yicha filtrlaydi', () => {
    expect(service).toContain('isEmployedOn(spans, key)');
    expect(service).toContain('employment: EmploymentPeriod[]');
    expect(service).not.toContain('terminatedAt');
  });

  it('nofaollik xodimni hisobdan butunlay o‘tkazib yubormaydi', () => {
    expect(service).not.toContain('!u.isActive && !forceInclude');
  });

  it('bloklash ish davriga TEGMAYDI', () => {
    expect(users).not.toContain('terminatedAt');
    const update = users.slice(users.indexOf('  async update('));
    expect(update.slice(0, update.indexOf('\n  }\n'))).not.toMatch(
      /employment\./,
    );
  });

  it('migratsiya FAOL xodimni «ishdan ketgan» qilmaydi', () => {
    // Faol xodimda eski `terminated_at` to'lgan bo'lishi mumkin edi va unga
    // ishonilganda hamma xodim 23-sentabrda «ketgan» bo'lib ko'chgan —
    // oyligi jimgina kesilardi.
    const migration = read(
      '..',
      '..',
      'migrations',
      '1792150000000-EmploymentPeriods.ts',
    );
    expect(migration.match(/CASE WHEN u\."is_active" THEN NULL/g)?.length).toBe(
      2,
    );
  });

  it('yangi xodimga ishga kirgan kundan davr ochiladi', () => {
    expect(users).toContain(
      'this.employment.openInitial(user, startedOn, manager)',
    );
  });

  it('har o‘zgarish kesishma va muhrlangan oy tekshiruvidan o‘tadi', () => {
    for (const fn of [
      'async terminate(',
      'async rehire(',
      'async updatePeriod(',
      'async openInitial(',
    ]) {
      const body = employment.slice(employment.indexOf(fn));
      expect(body.slice(0, 2500)).toContain('this.assertChange(');
    }
    expect(employment).toContain('validateSpans(after)');
    expect(employment).toContain('lastSealedDayKey(');
  });
});
