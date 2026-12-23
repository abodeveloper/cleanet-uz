import type { MyLeadReport } from './api/analytics.api';
import { VERDICT_CLEAR_GAP, VERDICT_MIN_SAMPLE } from './lead-verdicts';

/**
 * «Natijalarim» sarlavhasi: operator javobi tezlashdimi va jamoaga nisbatan
 * qayerda. Kam murojaatda ham, kichik farqda ham hukm yo'q (`lead-verdicts`).
 */
export type MyLeadVerdict = {
  title: 'few' | 'faster' | 'fasterBehind' | 'slower' | 'slowerBehind' | 'behind' | 'ahead' | 'steady';
  /** Jamoadan sezilarli sekin — raqam rangi. */
  behind: boolean;
  /** Buyurtmaga aylanishi jamoadan sezilarli past. */
  lowRate: { mine: number; team: number } | null;
};

/** `a` vaqti `b` dan sezilarli uzun: kamida 5 daqiqa va 20%. */
const longer = (a: number, b: number) => a - b >= 5 && a >= b * 1.2;
const rate = (k: { contacted: number; converted: number }) => (k.converted / k.contacted) * 100;

export function myLeadVerdict({ kpi, previous, team }: Pick<MyLeadReport, 'kpi' | 'previous' | 'team'>): MyLeadVerdict {
  const enough = (k: { contacted: number } | null) => Boolean(k && k.contacted >= VERDICT_MIN_SAMPLE);
  const mine = kpi.medianFirstContactMin;
  if (!enough(kpi) || mine == null) return { title: 'few', behind: false, lowRate: null };

  const before = enough(previous) ? previous.medianFirstContactMin : null;
  const usual = enough(team) ? team!.medianFirstContactMin : null;
  const behind = usual != null && longer(mine, usual);
  const faster = before != null && longer(before, mine);
  const slower = before != null && longer(mine, before);
  const gap = enough(team) ? rate(team!) - rate(kpi) : 0;
  return {
    title: faster
      ? behind
        ? 'fasterBehind'
        : 'faster'
      : slower
        ? behind
          ? 'slowerBehind'
          : 'slower'
        : behind
          ? 'behind'
          : usual != null && longer(usual, mine)
            ? 'ahead'
            : 'steady',
    behind,
    lowRate: gap >= VERDICT_CLEAR_GAP ? { mine: Math.round(rate(kpi)), team: Math.round(rate(team!)) } : null,
  };
}

/** Haftalar bo'yicha: birinchi va oxirgi hafta orasidagi o'zgarish; bitta hafta — `null`. */
export function weeklySpeedVerdict(
  weekly: MyLeadReport['weekly'],
): { type: 'down' | 'up' | 'same'; from: number; to: number } | null {
  const known = weekly.map((w) => w.mine).filter((v): v is number => v != null);
  if (known.length < 2) return null;
  const from = known[0]!;
  const to = known[known.length - 1]!;
  return { type: longer(from, to) ? 'down' : longer(to, from) ? 'up' : 'same', from, to };
}
