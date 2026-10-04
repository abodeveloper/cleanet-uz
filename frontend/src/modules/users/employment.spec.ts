import { describe, expect, it } from 'vitest';
import { readFileSync } from 'fs';
import { join } from 'path';
import {
  currentPeriod,
  gapBefore,
  isPeriodLocked,
  periodDuration,
  lastEndedPeriod,
  rehireBounds,
  terminateBounds,
  type EmploymentInfo,
} from './employment';

/**
 * Ish davri — bloklashdan ALOHIDA. Asosiy maosh faqat davr ichidagi
 * kunlarda; ekran sana chegaralarini TAKLIF qiladi, qaror serverda.
 */
const info = (over: Partial<EmploymentInfo> = {}): EmploymentInfo => ({
  workerId: 'w',
  employed: true,
  sealedThrough: '2026-08-31',
  periods: [
    { id: 'b', startedOn: '2026-09-01', endedOn: null, endReason: null, endedByName: null },
    { id: 'a', startedOn: '2026-03-01', endedOn: '2026-05-31', endReason: 'mavsum', endedByName: null },
  ],
  ...over,
});

describe('ish davri — ekran qoidalari', () => {
  it('hozirgi va oxirgi yopilgan davr', () => {
    expect(currentPeriod(info())?.id).toBe('b');
    expect(lastEndedPeriod(info())?.id).toBe('a');
  });

  it('bo‘shatish sanasi ishga kirgan kundan va muhrdan oldin emas, bugundan keyin emas', () => {
    expect(terminateBounds(info(), '2026-09-24')).toEqual({
      min: '2026-09-01',
      max: '2026-09-24',
    });
  });

  it('qayta ishga olish oxirgi ish kunidan va muhrdan keyin', () => {
    const left = info({
      employed: false,
      periods: [
        { id: 'b', startedOn: '2026-09-01', endedOn: '2026-09-15', endReason: null, endedByName: null },
      ],
    });
    expect(rehireBounds(left).min).toBe('2026-09-16');
    expect(rehireBounds(info({ sealedThrough: '2026-09-30', periods: left.periods })).min).toBe(
      '2026-10-01',
    );
  });

  it('butunlay muhrlangan davr tahrirlanmaydi', () => {
    expect(isPeriodLocked(info().periods[1]!, info())).toBe(true);
    expect(isPeriodLocked(info().periods[0]!, info())).toBe(false);
  });
});

describe('ish davri — davomiylik va tanaffus', () => {
  it('ikkala chegara ham kiradi, uzun davr oy + kun', () => {
    expect(periodDuration({ startedOn: '2026-09-23', endedOn: '2026-09-24' }, '2026-09-25')).toEqual({ months: 0, days: 2 });
    expect(periodDuration({ startedOn: '2026-09-25', endedOn: null }, '2026-09-25')).toEqual({ months: 0, days: 1 });
    expect(periodDuration({ startedOn: '2026-03-01', endedOn: '2026-05-31' }, '2026-09-25')).toEqual({ months: 3, days: 0 });
    expect(periodDuration({ startedOn: '2026-01-15', endedOn: '2026-03-20' }, '2026-09-25')).toEqual({ months: 2, days: 6 });
  });

  it('tanaffus — oradagi TO‘LANMAGAN kunlar; ketma-ket davrda yo‘q', () => {
    const periods = [
      { id: 'c', startedOn: '2026-09-25', endedOn: null, endReason: null, endedByName: null },
      { id: 'b', startedOn: '2026-09-01', endedOn: '2026-09-24', endReason: null, endedByName: null },
      { id: 'a', startedOn: '2026-03-01', endedOn: '2026-05-31', endReason: null, endedByName: null },
    ];
    expect(gapBefore(periods, 0)).toBeNull();
    expect(gapBefore(periods, 1)).toBe(92); // 1-iyun … 31-avgust
    expect(gapBefore(periods, 2)).toBeNull();
  });
});

describe('ish davri — ekranlar', () => {
  const read = (rel: string) => readFileSync(join(__dirname, rel), 'utf8');

  it('web xodim sahifasi kartani chizadi, yaratish formasi kunni so‘raydi', () => {
    expect(read('../../pages/UserDetailPage.tsx')).toContain('<EmploymentCard');
    expect(read('../../pages/UsersPage.tsx')).toContain('name="startedOn"');
  });

  it('mobil ham ish davrini ko‘rsatadi va yaratishda kunni so‘raydi', () => {
    expect(read('../../../../mobile/app/users/[id].tsx')).toContain('<EmploymentSection');
    expect(read('../../../../mobile/app/users.tsx')).toContain('startedOn: pickedDayKey(');
  });

  it('ro‘yxatda «ishdan ketgan» bloklanganidan alohida', () => {
    const page = read('../../pages/UsersPage.tsx');
    expect(page).toContain('u.leftOn');
    // Sana belgining ICHIDA emas — tor ustunda belgi 5 qatorga bo'linardi.
    expect(page).toContain("t('users.employment.leftBadge')");
    expect(page).not.toMatch(/<Badge[^>]*>\s*\{t\('users\.employment\.leftOn'/);
    expect(read('../../../../mobile/app/users.tsx')).toContain('user.leftOn');
  });

  it('xodim hisoblari ham ishdan ketganini ko‘rsatadi (yakuniy hisob)', () => {
    // Ilgari bo'shatilgan kassir hisoblar ro'yxatida faol xodimdek turardi.
    for (const rel of ['../../pages/EmployeeAccountsPage.tsx', '../../pages/PaydayPage.tsx']) {
      expect(read(rel)).toContain('<LeftOnLine');
    }
    expect(read('../../components/payroll/AccountStatementView.tsx')).toContain('statement.leftOn');
    expect(read('../../../../mobile/src/features/payroll/AccountStatementList.tsx')).toContain(
      'statement.leftOn',
    );
    expect(read('../../../../mobile/app/payroll/accounts.tsx')).toContain('row.leftOn');
  });
});
