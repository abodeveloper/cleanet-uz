import { readFileSync } from 'fs';
import { join } from 'path';
import { weeksToSeal } from './payroll-close.scheduler';

/**
 * Haftalik jadvalda varaqa TO'LOV DAVRI bo'yicha (foydalanuvchi: «haftalik
 * to'lanyapti-yu, nega oylik varaqa?»). Hafta ikki oyga tushsa xarajat
 * kunlarga qarab ikki oyga bo'linadi — oylik foyda to'g'ri qolsin.
 */
describe('haftalik varaqa — to‘lov davri bo‘yicha', () => {
  const sat = { weekday: 6, dayOfMonth: 5 };

  it('avgust muhrlangan: 1-sentabrdan qisman hafta, keyin dushanba–yakshanba haftalari', () => {
    // Shanba to'lovda ham hafta dushanba–yakshanba; 21–27 sentabr haftasi
    // 3-oktabr (to'lov kuni) muhrlanadi — 27-sentabrda hali emas.
    expect(weeksToSeal('2026-08-31', '2026-09-27', sat)).toEqual([
      { from: '2026-09-01', to: '2026-09-06', monthKey: '2026-09-01', partial: true },
      { from: '2026-09-07', to: '2026-09-13', monthKey: '2026-09-07', partial: false },
      { from: '2026-09-14', to: '2026-09-20', monthKey: '2026-09-14', partial: false },
    ]);
  });

  it('hafta TO‘LOV KUNI muhrlanadi, undan oldin — yo‘q', () => {
    expect(weeksToSeal('2026-09-13', '2026-09-26', sat).map((p) => p.from)).toEqual([
      '2026-09-14',
    ]);
    // Hafta 20-sentabrda tugagan, lekin to'lov kuni (26-sentabr) hali kelmagan.
    expect(weeksToSeal('2026-09-13', '2026-09-25', sat)).toEqual([]);
  });

  it('muhrlovchi haftalikda guruhsiz, finalize xarajatni oylarga bo‘ladi', () => {
    const scheduler = readFileSync(join(__dirname, 'payroll-close.scheduler.ts'), 'utf8');
    expect(scheduler).toContain('weeksToSeal(lastSealedTo, todayKey, schedule)');
    expect(scheduler).toContain('this.sealMonth(companyId, period, undefined, actor)');
    const service = readFileSync(join(__dirname, 'payroll.service.ts'), 'utf8');
    expect(service).toContain('firstMonthPart');
    expect(service).toContain('qismi`');
  });
});
