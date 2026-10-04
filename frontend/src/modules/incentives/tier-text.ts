import { formatNumber } from '@/lib/number-format';
import { tierLabelKey, tierLadder } from './progress';
import type { IncentiveTier } from './types';

/**
 * Pog'ona MATNI — web, mobil va bildirishnoma BIR XIL yozsin (UI import
 * qilmaydi). Birlik (`{{unit}}`) chaqiruvchining `t` idan yoki `extra` dan.
 */
type Translate = (key: string, params?: Record<string, string | number>) => string;

/** «12 safar — 100 000 so'm», chegara bo'yicha o'sib boradi. */
export function tierLines(
  t: Translate,
  scope: string | undefined,
  rewardKind: string | undefined,
  tiers: IncentiveTier[],
  extra: Record<string, string | number> = {},
): string[] {
  return tierLadder(tiers).map((row) =>
    t(tierLabelKey(scope, rewardKind), {
      ...extra,
      threshold: formatNumber(row.threshold),
      reward: formatNumber(row.reward),
    }),
  );
}
