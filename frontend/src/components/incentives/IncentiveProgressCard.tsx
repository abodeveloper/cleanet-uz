import { Target, Trophy, Users } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { useFormatDate } from '@/i18n';
import { formatNumber } from '@/lib/number-format';
import { cn } from '@/lib/utils';
import {
  incentiveSettleDay,
  measuredOf,
  nextTierSelfAmount,
  selfStatus,
  useIncentiveProgress,
  useIncentiveT,
  type IncentiveProgress,
} from '@/modules/incentives';
import { IncentiveTierLadder } from './IncentiveTierLadder';
import { IncentiveMilestoneTrack } from './IncentiveMilestoneTrack';
import { useIncentivePeriodName } from './period-name';

/**
 * Rag'bat kartasi — xodim eng ko'p qaraydigan joylarda (bosh sahifa, sex
 * navbati tepasi). HAMMA tur bir xil chiziladi, izohsiz (foydalanuvchi:
 * «bir ko'rganda tushunarli bo'lsin»):
 * - tepada o'ngda BITTA summa — xodimga «hozircha», kuzatuvchiga
 *   «xodimlarga»;
 * - o'rtada pog'ona YO'LAGI (`IncentiveMilestoneTrack`);
 * - pastda bitta qator — hozirgi hajm, keyingi qadam va pul qachon
 *   yoziladi.
 * O'tgan davr natijasi kartada YO'Q — u bildirishnoma bilan keladi va
 * «Hisobim» da «Rag'bat» qatori. Faol qoida bo'lmasa karta chizilmaydi.
 */
export function IncentiveProgressCard({
  className,
  metrics,
}: {
  className?: string;
  /** Faqat shu o'lchovlar (masalan sex navbatining bo'limi). */
  metrics?: IncentiveProgress['metric'][];
}) {
  const { data } = useIncentiveProgress();
  const rows = (data ?? []).filter((r) => !metrics || metrics.includes(r.metric));
  if (!rows.length) return null;
  return (
    <div className={cn('space-y-3', className)}>
      {rows.map((p) => (
        <ProgressRow key={p.ruleId} progress={p} />
      ))}
    </div>
  );
}

function ProgressRow({ progress: p }: { progress: IncentiveProgress }) {
  const { formatDateAbsolute } = useFormatDate();
  const periodName = useIncentivePeriodName();
  const team = p.scope !== 'individual';
  // Hafta / oy — davr chegarasi. Kuzatuvchi kartasida avvalgidek to'liq
  // sana; xodim kartasida QISQA nom («28 sentabr – 4 oktabr», «Sentabr
  // 2026») — to'liq oraliq telefonda uch qatorga tushardi.
  const range =
    p.period === 'day'
      ? null
      : `${formatDateAbsolute(p.periodFrom)} — ${formatDateAbsolute(p.periodTo)}`;
  const short = periodName(p.periodFrom, p.period);
  // Shaxsiy maqsadni KUZATUVCHI (rahbar) — uning «o'z maqsadi» yo'q.
  if (!team && !p.eligible) return <WatchIndividual progress={p} range={range} />;
  return <GoalCard progress={p} period={short} />;
}

function GoalCard({ progress: p, period }: { progress: IncentiveProgress; period: string }) {
  const t = useIncentiveT(p.unit);
  const selfNext = nextTierSelfAmount(p);
  const team = p.scope !== 'individual';
  const reached = !!p.reached;
  const kind = p.rewardKind === 'fixed' ? 'fixed' : 'per_unit';
  // Xodimga — o'z summasi; kuzatuvchiga — xodimlarga yoziladigan jami.
  const amount = p.eligible ? p.selfEstimate : p.pool;
  // Jamoa rejasida xodim o'zi «kamida» shartiga yetmagan bo'lsa — shu
  // birinchi navbatda aytiladi (jamoa yetsa ham u olmaydi).
  const self = selfStatus(p);
  const selfShort = team && p.eligible && p.minMeasure > 0 && !self.meets;
  return (
    <Card className={cn('@container overflow-hidden', reached && 'ring-1 ring-emerald-500/30')}>
      <CardContent className="space-y-4 p-4">
        <div className="flex items-start gap-3">
          <span
            className={cn(
              'flex size-9 shrink-0 items-center justify-center rounded-xl',
              reached
                ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                : 'bg-primary/10 text-primary',
            )}
          >
            {reached ? <Trophy className="size-4.5" /> : <Target className="size-4.5" />}
          </span>
          {/* Sarlavha — faqat qoida NOMI. «Oylik jamoa rejasi | Oylik sex
              rejasi» bir gapni ikki marta aytardi; jamoa/shaxsiy yo'lakdan
              («Jamoa 800 m²») va pastki qatordan bilinadi. */}
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold leading-tight">{p.name}</p>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {p.period === 'day' ? t('incentives.today.titles.day') : period}
            </p>
          </div>
          <div className="shrink-0 text-right">
            <p
              className={cn(
                'text-xl font-bold tabular-nums leading-none @md:text-2xl',
                amount > 0 && 'text-emerald-700 dark:text-emerald-400',
              )}
            >
              {formatNumber(amount)}
              <span className="ml-1 text-sm font-semibold">{t('incentives.progress.currency')}</span>
            </p>
            <p className="mt-1 text-[11px] text-muted-foreground">
              {t(p.eligible ? 'incentives.progress.selfEstimate' : 'incentives.progress.toStaff')}
            </p>
          </div>
        </div>

        <IncentiveMilestoneTrack
          tiers={p.tiers}
          measured={measuredOf(p)}
          unit={p.unit}
          rewardKind={p.rewardKind}
          team={team}
        />

        <div className="flex flex-wrap items-end justify-between gap-x-4 gap-y-1 text-xs">
          <div className="min-w-0 space-y-0.5 tabular-nums">
            {/* Hozirgi hajm — so'nik; keyingi qadam — o'z qatorida, ajratgichsiz
                (o'ralganda «… |» osilib qolardi). */}
            <p className="flex flex-wrap items-center gap-x-2 text-muted-foreground">
              {team ? (
                <span>{t('incentives.progress.teamNow', { value: formatNumber(p.teamTotal) })}</span>
              ) : null}
              {team && !p.eligible ? (
                <>
                  <Sep />
                  <span className="inline-flex items-center gap-1">
                    <Users className="size-3" />
                    {t('incentives.progress.contributors', { count: p.contributors })}
                  </span>
                </>
              ) : null}
              {p.eligible ? (
                <>
                  {team ? <Sep /> : null}
                  <span>{t('incentives.progress.self', { value: formatNumber(p.self) })}</span>
                </>
              ) : null}
            </p>
            <p
              className={cn(
                'font-medium',
                selfShort
                  ? 'text-amber-700 dark:text-amber-300'
                  : p.next
                    ? 'text-foreground'
                    : 'text-emerald-700 dark:text-emerald-400',
              )}
            >
              {selfShort
                ? t('incentives.progress.selfNeed', { min: formatNumber(p.minMeasure) })
                : p.next && selfNext
                  ? // Jamoa «har m²» — xodimga o'z PULI: «sizga ≈ 5 000 so'm».
                    t('incentives.progress.goalNextTeamSelf', {
                      value: formatNumber(p.remaining),
                      amount: formatNumber(selfNext),
                    })
                  : p.next
                    ? t(`incentives.progress.${team ? 'goalNextTeam' : 'goalNext'}.${kind}`, {
                        value: formatNumber(p.remaining),
                        reward: formatNumber(p.next.reward),
                      })
                    : t('incentives.progress.goalTop')}
            </p>
          </div>
          <PayoutWhen progress={p} />
        </div>
      </CardContent>
    </Card>
  );
}

/**
 * Shaxsiy maqsad — KUZATUVCHI ko'rinishi. Rahbarda «Bugungi maqsadingiz ·
 * 0 / 40» chiqsa, go'yo maqsad UNIKI bo'lib ko'rinardi: uning savoli
 * boshqa — «nechta xodim yetdi, kim qancha qildi?».
 */
function WatchIndividual({
  progress: p,
  range,
}: {
  progress: IncentiveProgress;
  range: string | null;
}) {
  const t = useIncentiveT(p.unit);
  const unit = t(`incentives.unit.${p.unit}`);
  const workers = (p.workers ?? []).filter((w) => w.eligible);
  const done = workers.filter((w) => w.meets).length;
  const first = p.tiers[0]?.threshold ?? 0;
  const shown = workers.slice(0, 5);
  return (
    <Card className={cn('@container overflow-hidden', done > 0 && 'ring-1 ring-emerald-500/30')}>
      <CardContent className="space-y-3 p-4">
        <div className="flex items-start gap-3">
          <span
            className={cn(
              'flex size-9 shrink-0 items-center justify-center rounded-xl',
              done > 0
                ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                : 'bg-primary/10 text-primary',
            )}
          >
            {done > 0 ? <Trophy className="size-4.5" /> : <Target className="size-4.5" />}
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold leading-tight">
              {t(`incentives.progress.watchTitles.${p.period}`)}
              <span aria-hidden className="mx-2 hidden text-muted-foreground/40 @md:inline">
                |
              </span>
              <span className="mt-0.5 block truncate text-xs font-normal text-muted-foreground @md:mt-0 @md:inline @md:text-sm">
                {p.name}
              </span>
            </p>
            {range ? <p className="mt-0.5 text-xs text-muted-foreground">{range}</p> : null}
          </div>
          {workers.length ? (
            <div className="shrink-0 text-right">
              <p className="text-base font-bold tabular-nums leading-none @md:text-lg">
                {done}
                <span className="text-xs font-medium text-muted-foreground @md:text-sm">
                  {' / '}
                  {workers.length}
                </span>
              </p>
              <p className="mt-1 flex items-center justify-end gap-1 text-[11px] text-muted-foreground">
                <Users className="size-3" />
                {t('incentives.progress.watchReached')}
              </p>
            </div>
          ) : null}
        </div>

        <IncentiveTierLadder
          tiers={p.tiers}
          scope={p.scope}
          rewardKind={p.rewardKind}
          unit={p.unit}
        />

        {p.workers ? (
          workers.length ? (
            <div className="divide-y divide-border/60 rounded-xl bg-muted/40 px-3 dark:bg-white/4">
              {shown.map((w) => (
                <div key={w.workerId} className="flex items-center gap-3 py-2 text-sm">
                  <span className="min-w-0 flex-1 truncate">{w.name ?? '—'}</span>
                  <span className="tabular-nums text-muted-foreground">
                    {formatNumber(w.measure)} {unit}
                  </span>
                  {w.meets ? (
                    <span className="rounded-md bg-emerald-500/15 px-2 py-0.5 text-xs font-semibold tabular-nums text-emerald-700 dark:text-emerald-300">
                      +{formatNumber(w.estimate)}
                    </span>
                  ) : (
                    <span className="rounded-md bg-amber-500/15 px-2 py-0.5 text-xs font-medium tabular-nums text-amber-700 dark:text-amber-300">
                      {t('incentives.progress.watchNeed', {
                        value: formatNumber(Math.max(0, first - w.measure)),
                      })}
                    </span>
                  )}
                </div>
              ))}
              {workers.length > shown.length ? (
                <p className="py-2 text-xs text-muted-foreground">
                  {t('incentives.progress.watchMore', { count: workers.length - shown.length })}
                </p>
              ) : null}
            </div>
          ) : (
            <p className="text-xs text-muted-foreground">{t('incentives.progress.watchNobody')}</p>
          )
        ) : null}
      </CardContent>
    </Card>
  );
}

function Sep() {
  return (
    <span aria-hidden className="select-none text-muted-foreground/40">
      |
    </span>
  );
}

/**
 * Pul QACHON yoziladi. Davr tugagach hisoblanadi (kunlik — ertasi tunda,
 * hafta/oy — davr oxirining ertasi) va o'sha kungacha son o'zgarishi
 * mumkin: qayta yuvishga qaytgan ish yoki bekor qilingan topshirish
 * sanalmay qoladi. Shuning uchun kartadagi summa — «hozircha».
 */
function PayoutWhen({ progress: p, className }: { progress: IncentiveProgress; className?: string }) {
  const t = useIncentiveT(p.unit);
  const { formatDateAbsolute } = useFormatDate();
  return (
    <p className={cn('text-[11px] leading-relaxed text-muted-foreground', className)}>
      {p.period === 'day'
        ? t('incentives.progress.payoutWhen.day')
        : t('incentives.progress.payoutWhen.period', {
            date: formatDateAbsolute(incentiveSettleDay(p.periodTo)),
          })}
    </p>
  );
}
