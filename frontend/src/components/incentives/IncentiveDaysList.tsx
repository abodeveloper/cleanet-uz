import { useState } from 'react';
import { useIncentivePeriodName } from './period-name';
import { StatTile } from './StatTile';
import { ChevronDown, Undo2 } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { ConfirmDialog, LoadingState } from '@/components/common';
import { useTranslation } from '@/i18n';
import {
  useIncentiveT,
  type IncentivePeriod,
  type IncentiveScope,
  type IncentiveUnit,
} from '@/modules/incentives';
import { formatNumber } from '@/lib/number-format';
import { cn } from '@/lib/utils';
import {
  useCancelIncentive,
  useIncentiveDays,
  type IncentiveDayRow,
} from '@/modules/incentives';

type CancelTarget = { kind: 'award' | 'day'; id: string; label: string };

/**
 * Kunlik natijalar — «kim oldi, kim olmadi va nega». Har kun yig'iladi
 * (sahifaning o'zida, oyna emas); ochilganda xodimlar jadvali.
 */
export function IncentiveDaysList({
  ruleId,
  unit = 'sqm',
  period = 'day',
  scope = 'team',
  firstThreshold,
  canCancel,
}: {
  ruleId: string;
  unit?: IncentiveUnit;
  period?: IncentivePeriod;
  /** Shaxsiy rejada «jamoa» yo'q — qatorda nechta xodim yetgani. */
  scope?: IncentiveScope;
  /** Birinchi pog'ona — reja bajarilmagan davrda «qancha yetmadi». */
  firstThreshold?: number;
  canCancel: boolean;
}) {
  const t = useIncentiveT(unit);
  const { data, isLoading } = useIncentiveDays(ruleId);
  const unitLabel = t(`incentives.unit.${unit}`);
  const cancel = useCancelIncentive();
  const [openDay, setOpenDay] = useState<string | null>(null);
  const [target, setTarget] = useState<CancelTarget | null>(null);
  const [reason, setReason] = useState('');
  const team = scope === 'team';
  const periodName = useIncentivePeriodName();
  const periodLabel = (day: IncentiveDayRow) => periodName(day.dayKey, period);
  // Ustunlar TEKIS: davr ustuni qat'iy kenglikda, izoh — qolgan joy,
  // natija belgisi o'ngda. Ilgari hammasi bir qatorga oqar va har qatorda
  // belgi boshqa joydan boshlanardi.
  const periodCol = { day: 'sm:grid-cols-[9.5rem_minmax(0,1fr)_auto_1rem]', week: 'sm:grid-cols-[13.5rem_minmax(0,1fr)_auto_1rem]', month: 'sm:grid-cols-[9.5rem_minmax(0,1fr)_auto_1rem]' }[period];

  if (isLoading) return <LoadingState bare />;
  const days = data ?? [];
  if (!days.length) {
    return <p className="text-sm text-muted-foreground">{t('incentives.days.empty')}</p>;
  }

  return (
    <>
      <ul className="divide-y divide-border/50 overflow-hidden rounded-xl border border-border/60 dark:divide-white/10 dark:border-white/10">
        {days.map((day) => {
          const open = openDay === day.id;
          // Jamoa pog'onaga yetdimi — pog'ona bo'yicha (qat'iy summada narx
          // `rewardRate` bo'sh keladi, shuning uchun unga qarash xato edi).
          const reached = day.status === 'evaluated' && day.tierThreshold != null;
          const activeAwards = day.awards.filter(
            (a) => a.qualified && a.status === 'active',
          );
          return (
            <li key={day.id}>
              <button
                type="button"
                disabled={day.status !== 'evaluated'}
                onClick={() => setOpenDay(open ? null : day.id)}
                className={cn(
                  'flex w-full flex-wrap items-center gap-x-3 gap-y-1 px-4 py-3 text-left disabled:cursor-default sm:grid',
                  periodCol,
                )}
              >
                <span className="order-1 text-sm font-semibold tabular-nums sm:order-none">{periodLabel(day)}</span>
                <span className="order-3 min-w-0 basis-full truncate text-xs text-muted-foreground sm:order-none sm:basis-auto">
                  {day.status === 'evaluated'
                    ? team
                      ? t('incentives.days.team', { total: formatNumber(day.teamTotal) })
                      : t('incentives.days.individual', {
                          reached: day.awards.filter((a) => a.qualified).length,
                          count: day.awards.length,
                        })
                    : null}
                </span>
                <span className="order-4 sm:order-none sm:justify-self-end">
                  <DayBadge day={day} unit={unit} team={team} />
                </span>
                {day.status === 'evaluated' ? (
                  <ChevronDown
                    className={cn(
                      'order-2 ml-auto size-4 text-muted-foreground transition-transform sm:order-none sm:ml-0',
                      open && 'rotate-180',
                    )}
                  />
                ) : (
                  <span aria-hidden />
                )}
              </button>

              {open ? (
                <div className="space-y-3 border-t border-border/50 bg-muted/20 px-4 py-3 dark:border-white/10">
                  {/* Davr xulosasi — UCH RAQAM va bitta tushuntirish gapi.
                      Ilgari «1 kishi | o'rtacha 35,5 m² | minimum 100 m²»
                      satri turardi: o'rtacha kerak emas, minimum esa nega
                      pul yo'qligini aytmasdi. */}
                  <div className="grid gap-2 sm:grid-cols-3">
                    <StatTile
                      compact
                      label={t(team ? 'incentives.days.tile.total' : 'incentives.days.tile.working')}
                      value={
                        team
                          ? `${formatNumber(day.teamTotal)} ${unitLabel}`
                          : String(day.awards.length)
                      }
                    />
                    <StatTile
                      compact
                      label={t('incentives.days.tile.result')}
                      value={
                        team
                          ? reached
                            ? t('incentives.days.resultTier', {
                                threshold: formatNumber(day.tierThreshold ?? 0),
                              })
                            : t('incentives.days.resultNot')
                          : t('incentives.days.resultSelf', {
                              reached: day.awards.filter((a) => a.qualified).length,
                              count: day.awards.length,
                            })
                      }
                      tone={
                        (team ? reached : day.awards.some((a) => a.qualified)) ? 'good' : 'muted'
                      }
                    />
                    <StatTile
                      compact
                      label={t('incentives.days.tile.paid')}
                      value={
                        activeAwards.length
                          ? `${formatNumber(activeAwards.reduce((s, a) => s + a.amount, 0))} ${t('incentives.progress.currency')}`
                          : '0'
                      }
                      tone={activeAwards.length ? 'good' : 'muted'}
                    />
                  </div>
                  {team && !reached && firstThreshold ? (
                    <p className="text-xs text-muted-foreground">
                      {t('incentives.days.missingNote', {
                        threshold: formatNumber(firstThreshold),
                        missing: formatNumber(
                          Math.max(0, Math.round((firstThreshold - day.teamTotal) * 100) / 100),
                        ),
                      })}
                    </p>
                  ) : team && reached && day.minimum > 0 &&
                    day.awards.some((a) => !a.qualified) ? (
                    <p className="text-xs text-muted-foreground">
                      {t('incentives.days.minNote', { min: formatNumber(day.minimum) })}
                    </p>
                  ) : null}
                  <div className="overflow-hidden rounded-lg border border-border/60 bg-card dark:border-white/10">
                    {day.awards.map((a, i) => (
                      // Ustunlar TEKIS: ism | natija | holat | amal. Amal ustuni
                      // bo'sh qatorda ham joyini saqlaydi — belgilar bir chiziqda.
                      <div
                        key={a.id}
                        className={cn(
                          'grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1.5 px-3 py-2.5 text-sm',
                          canCancel
                            ? 'sm:grid-cols-[minmax(0,1fr)_7rem_11rem_7.5rem]'
                            : 'sm:grid-cols-[minmax(0,1fr)_7rem_11rem]',
                          i > 0 && 'border-t border-border/40',
                        )}
                      >
                        <span className="min-w-0 truncate font-medium">{a.workerName ?? '—'}</span>
                        <span className="text-right tabular-nums text-muted-foreground">
                          {formatNumber(a.measure)} {unitLabel}
                        </span>
                        <span className={canCancel ? undefined : 'col-span-2 sm:col-span-1'}>
                          <AwardResult award={a} reached={reached} team={team} min={day.minimum} unitLabel={unitLabel} />
                        </span>
                        {canCancel ? (
                          a.qualified && a.status === 'active' ? (
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-7 justify-self-end text-muted-foreground hover:text-destructive"
                              onClick={() =>
                                setTarget({
                                  kind: 'award',
                                  id: a.id,
                                  label: `${a.workerName ?? ''} — ${periodLabel(day)}`,
                                })
                              }
                            >
                              <Undo2 className="size-3.5" />
                              {t('incentives.days.cancel')}
                            </Button>
                          ) : (
                            <span aria-hidden />
                          )
                        ) : null}
                        {a.status === 'cancelled' && a.cancelReason ? (
                          <p className="col-span-full text-xs text-muted-foreground">
                            {[a.cancelledByName, a.cancelReason].filter(Boolean).join(' | ')}
                          </p>
                        ) : null}
                      </div>
                    ))}
                  </div>
                  {canCancel && activeAwards.length > 1 ? (
                    <Button
                      size="sm"
                      variant="outline"
                      className="text-muted-foreground hover:text-destructive"
                      onClick={() =>
                        setTarget({
                          kind: 'day',
                          id: day.id,
                          label: periodLabel(day),
                        })
                      }
                    >
                      <Undo2 className="size-3.5" />
                      {t('incentives.days.cancelDay')}
                    </Button>
                  ) : null}
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>

      <ConfirmDialog
        open={!!target}
        onOpenChange={(open) => {
          if (!open) {
            setTarget(null);
            setReason('');
          }
        }}
        title={
          target?.kind === 'day'
            ? t('incentives.days.cancelDayTitle')
            : t('incentives.days.cancelTitle')
        }
        description={`${target?.label ?? ''} — ${t('incentives.days.cancelHint')}`}
        confirmLabel={t('incentives.days.confirm')}
        confirmDisabled={reason.trim().length < 3}
        isLoading={cancel.isPending}
        onConfirm={() => {
          if (!target) return;
          cancel.mutate(
            { kind: target.kind, id: target.id, reason: reason.trim() },
            {
              onSuccess: () => {
                setTarget(null);
                setReason('');
              },
            },
          );
        }}
      >
        <div className="space-y-1.5">
          <label className="text-sm font-medium">{t('incentives.days.reason')}</label>
          <Textarea
            value={reason}
            rows={2}
            placeholder={t('incentives.days.reasonPlaceholder')}
            onChange={(e) => setReason(e.target.value)}
          />
        </div>
      </ConfirmDialog>
    </>
  );
}

/**
 * Davr natijasi: jamoa rejasida — pog'onaga yetildimi (birlik narxi yoki
 * jamoa summasi), shaxsiy maqsadda — xodimlarga jami qancha yozildi
 * (umumiy chegara yo'q).
 */
function DayBadge({
  day,
  unit,
  team,
}: {
  day: IncentiveDayRow;
  unit: IncentiveUnit;
  team: boolean;
}) {
  const t = useIncentiveT(unit);
  if (day.status === 'skipped') {
    return <Badge variant="muted">{t('incentives.days.skipped')}</Badge>;
  }
  if (day.tierThreshold == null) {
    return day.pool > 0 ? (
      <Badge variant="success">{t('incentives.days.pool', { pool: formatNumber(day.pool) })}</Badge>
    ) : (
      <Badge variant="muted">
        {t(team ? 'incentives.days.notReached' : 'incentives.days.noneReached')}
      </Badge>
    );
  }
  return (
    <Badge variant="success">
      {day.rewardRate != null
        ? t('incentives.days.reached', { reward: formatNumber(day.rewardRate) })
        : t('incentives.days.reachedFixed', { pool: formatNumber(day.pool) })}
    </Badge>
  );
}

function AwardResult({
  award,
  reached,
  team,
  min,
  unitLabel,
}: {
  award: IncentiveDayRow['awards'][number];
  reached: boolean;
  team: boolean;
  /** «Har bir xodim kamida» — yetmaganga nima kerak edi. */
  min: number;
  unitLabel: string;
}) {
  const { t } = useTranslation();
  if (award.status === 'cancelled') {
    return <Badge variant="danger">{t('incentives.days.cancelled')}</Badge>;
  }
  if (award.qualified) {
    return (
      <Badge variant="success">
        {t('incentives.days.got', { amount: formatNumber(award.amount) })}
      </Badge>
    );
  }
  // Jamoa rejaga yetmagan davrda sabab tepada bitta gap bilan aytiladi —
  // har qatorda «Reja bajarilmadi» takrorlanib, jadvalni to'ldirardi.
  if (team && !reached) {
    return <span className="text-xs text-muted-foreground">—</span>;
  }
  return (
    <Badge variant="muted">
      {!team
        ? t('incentives.days.goalMissed')
        : t('incentives.days.missed', { min: formatNumber(min), unit: unitLabel })}
    </Badge>
  );
}
