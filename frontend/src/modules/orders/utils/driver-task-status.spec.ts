import { describe, expect, it } from 'vitest';
import { driverCardTimingBadges } from './driver-task-status';

describe('driverCardTimingBadges', () => {
  it('yetkazish oralig‘i ko‘rinsa DeadlineBadge delivery manbasini yashiradi', () => {
    expect(
      driverCardTimingBadges({
        phase: 'delivery',
        hasTimeWindow: true,
        deadlineSource: 'delivery',
        onRoute: false,
        routeLate: false,
      }),
    ).toEqual({ timeWindow: true, deadline: false });
  });

  it('va’da muddati boshqa — DeadlineBadge qoladi', () => {
    expect(
      driverCardTimingBadges({
        phase: 'delivery',
        hasTimeWindow: true,
        deadlineSource: 'promise',
        onRoute: false,
        routeLate: false,
      }),
    ).toEqual({ timeWindow: true, deadline: true });
  });

  it('reys «kech yetasiz» desa oraliq badge takrorlanmaydi', () => {
    expect(
      driverCardTimingBadges({
        phase: 'delivery',
        hasTimeWindow: true,
        deadlineSource: 'delivery',
        onRoute: true,
        routeLate: true,
      }),
    ).toEqual({ timeWindow: false, deadline: false });
  });

  it('olib kelishda delivery qoidasi tegmaydi', () => {
    expect(
      driverCardTimingBadges({
        phase: 'pickup',
        hasTimeWindow: true,
        deadlineSource: 'promise',
        onRoute: true,
        routeLate: true,
      }),
    ).toEqual({ timeWindow: false, deadline: true });
  });
});
