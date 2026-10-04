import { Check } from 'lucide-react';
import { formatNumber } from '@/lib/number-format';
import { cn } from '@/lib/utils';
import {
  compactAmount,
  tierLadder,
  useIncentiveT,
  type IncentiveTier,
  type IncentiveUnit,
} from '@/modules/incentives';

/**
 * Pog'ona YO'LAGI — Uber Quest / Yandex Pro uslubi: bitta yo'l, ustida
 * bosqichlar, har bosqich ostida chegara va summa. Bosqichlar ketma-ket
 * turgani uchun ular qo'shiladigan ikki mukofot bo'lib o'qilmaydi — izoh
 * kerak emas.
 *
 * - Bo'laklar TENG kenglikda: yaqin chegaralarda (400 / 450) yozuvlar bir-
 *   birini bosmaydi.
 * - Jamoa qat'iy summasi — «Jamoaga 500 000 so'm»: tepadagi summa esa
 *   xodimning ULUSHI, ikkalasi aralashmasin.
 * - 3+ pog'onada tor kartada QISQA yozuv («1 mln»): telefonda har bo'lakka
 *   ~60 px qoladi va to'liq summa uch qatorga sinardi (`@container`).
 */
export function IncentiveMilestoneTrack({
  tiers,
  measured,
  unit,
  rewardKind,
  team = false,
}: {
  tiers: IncentiveTier[];
  measured: number;
  unit: IncentiveUnit;
  rewardKind: string;
  /** Jamoa rejasi — chegara jamoaniki («Jamoa 800 m²»). */
  team?: boolean;
}) {
  const t = useIncentiveT(unit);
  const rows = tierLadder(tiers, measured);
  const unitLabel = t(`incentives.unit.${unit}`);
  const currency = t('incentives.progress.currency');
  const fixed = rewardKind === 'fixed';
  const pool = team && fixed;
  const crowded = rows.length >= 3;
  if (!rows.length) return null;

  // 3+ pog'onada «Jamoaga» va «Jamoa» har bosqichda takrorlanmaydi — bir
  // marta, yo'lak ostida (`poolNote`); aks holda besh marta bir so'z edi.
  const full = (reward: number) =>
    pool && !crowded
      ? t('incentives.progress.trackPool', { amount: formatNumber(reward) })
      : `${formatNumber(reward)} ${currency}${fixed ? '' : `/${unitLabel}`}`;
  const short = (reward: number) => {
    const c = compactAmount(reward);
    const value = c.unit ? t(`incentives.progress.compact.${c.unit}`, { value: c.value }) : c.value;
    return fixed ? value : `${value}/${unitLabel}`;
  };

  return (
    <div className="@container">
      <div
        className="grid gap-x-1.5"
        style={{ gridTemplateColumns: `repeat(${rows.length}, minmax(0, 1fr))` }}
      >
        {rows.map((row) => {
          const span = row.threshold - row.from;
          const fill = span > 0 ? Math.max(0, Math.min(1, (measured - row.from) / span)) : 0;
          return (
            <div key={row.threshold} className="min-w-0">
              <div className="relative flex h-5 items-center">
                <div className="h-2 flex-1 overflow-hidden rounded-full bg-muted dark:bg-white/10">
                  <div
                    className={cn(
                      'h-full rounded-full transition-all',
                      row.reached ? 'bg-emerald-500' : 'bg-primary',
                    )}
                    style={{ width: `${Math.round(fill * 100)}%` }}
                  />
                </div>
                <span
                  className={cn(
                    'absolute right-0 flex size-5 items-center justify-center rounded-full ring-2 ring-card',
                    row.reached
                      ? 'bg-emerald-500 text-white'
                      : 'bg-muted text-muted-foreground dark:bg-white/15',
                  )}
                >
                  {row.reached ? <Check className="size-3" strokeWidth={3} /> : null}
                </span>
              </div>
              <div className="mt-1.5 text-right">
                <p
                  className={cn(
                    'truncate tabular-nums text-muted-foreground',
                    crowded ? 'text-[11px] @2xl:text-xs' : 'text-xs',
                  )}
                >
                  {team && !crowded
                    ? t('incentives.progress.trackTeam', { value: formatNumber(row.threshold) })
                    : `${formatNumber(row.threshold)} ${unitLabel}`}
                </p>
                <p
                  className={cn(
                    'truncate font-semibold tabular-nums',
                    crowded ? 'text-xs @2xl:text-sm' : 'text-sm',
                    row.reached && 'text-emerald-700 dark:text-emerald-400',
                  )}
                >
                  {crowded ? (
                    <>
                      <span className="hidden @2xl:inline">{full(row.reward)}</span>
                      <span className="@2xl:hidden">{short(row.reward)}</span>
                    </>
                  ) : (
                    full(row.reward)
                  )}
                </p>
              </div>
            </div>
          );
        })}
      </div>
      {/* Ko'p pog'onada «Jamoaga» summalardan tushib qoladi — bir marta. */}
      {team && crowded ? (
        <p className="mt-1 text-right text-[11px] text-muted-foreground">
          {t(pool ? 'incentives.progress.poolNote' : 'incentives.progress.teamNote')}
        </p>
      ) : null}
    </div>
  );
}
