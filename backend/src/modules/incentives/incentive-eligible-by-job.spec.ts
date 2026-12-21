import { UserRole } from '../../common/enums';
import { evaluateIncentive } from './incentive-math';
import { IncentivesService } from './incentives.service';

/**
 * Tsex rejasi ISHGA qarab (egasi 2026-12-21): qadoqlash rejasida qadoqlagan
 * har bir tsex xodimi qatnashadi, asosiy ishi yuvish bo'lsa ham. O'lchov
 * allaqachon ish turi bo'yicha (`log.role`) — bu yerda faqat kim qatnashishi.
 */
type Row = { workerId: string; role: string; measure: number };
const sum = (rows: Row[], roles: string[]) =>
  (
    Object.create(IncentivesService.prototype) as {
      sumByWorker: (
        r: Row[],
        x: string[],
      ) => { workerId: string; measure: number; eligible: boolean }[];
    }
  ).sumByWorker(rows, roles);

it('qadoqlagan yuvuvchi qadoqlash rejasida qatnashadi', () => {
  const out = sum(
    [
      { workerId: 'a', role: UserRole.WASHER, measure: 10 },
      { workerId: 'b', role: UserRole.PACKAGER, measure: 5 },
      { workerId: 'c', role: UserRole.COMPANY_ADMIN, measure: 3 },
    ],
    [UserRole.PACKAGER],
  );
  expect(out.map((r) => [r.workerId, r.eligible])).toEqual([
    ['a', true],
    ['b', true],
    ['c', false],
  ]);
});

it('haydovchi rejasi o‘zgarmagan — faqat haydovchi', () => {
  const out = sum(
    [
      { workerId: 'd', role: UserRole.DRIVER, measure: 2 },
      { workerId: 'a', role: UserRole.WASHER, measure: 1 },
    ],
    [UserRole.DRIVER],
  );
  expect(out.map((r) => r.eligible)).toEqual([true, false]);
});

it('jamoa umumiy summasi: yuvgan qadoqlovchi minimumdan o‘tsa ulush oladi', () => {
  const rows = [
    { workerId: 'yuvuvchi', role: UserRole.WASHER, measure: 60 },
    { workerId: 'qadoqlovchi', role: UserRole.PACKAGER, measure: 40 },
    { workerId: 'kam', role: UserRole.PACKAGER, measure: 3 },
  ];
  const result = evaluateIncentive({
    scope: 'team',
    rewardKind: 'fixed',
    contributions: sum(rows, [UserRole.WASHER]),
    tiers: [{ threshold: 100, reward: 100000 }],
    minMeasure: 10,
    rewardMode: 'flat',
  });
  const paid = Object.fromEntries(
    result.awards.map((a) => [a.workerId, a.amount]),
  );
  // 100 000 × 60 ÷ 100 va 100 000 × 40 ÷ 100; minimumdan o'tmagan — 0.
  expect(paid).toEqual({ yuvuvchi: 60000, qadoqlovchi: 40000, kam: 0 });
  expect(result.pool).toBe(100000);
});
