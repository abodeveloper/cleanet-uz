import { joinLabels } from '@/modules/text/join-text';
import { useState } from 'react';
import { Frown, Smile, Timer, MessageSquareWarning } from 'lucide-react';
import { DateRangeFilter, type DateRangeValue } from '@/components/common/DateRangeFilter';
import { Card, CardContent } from '@/components/ui/card';
import { MetricCard } from '@/pages/dashboard/_components';
import { QualityStaffBlock } from './QualityStaffBlock';
import { useComplaintStats } from '@/modules/quality-complaints';
import { useTranslation } from '@/i18n';

const K = 'qualityComplaints.results';

/** «18 soat», «3 kun» — shikoyat o'rtacha qancha vaqtda hal bo'ladi. */
function hoursText(h: number | null, t: (k: string, p?: Record<string, number>) => string) {
  if (h == null) return '—';
  if (h < 48) return t(`${K}.hours`, { count: h });
  return t(`${K}.days`, { count: Math.round(h / 24) });
}

function Block({
  title,
  verdict,
  children,
}: {
  title: string;
  verdict?: string;
  children: React.ReactNode;
}) {
  return (
    <Card className="min-w-0">
      <CardContent className="space-y-3 p-5">
        <div>
          <h3 className="text-base font-semibold">{title}</h3>
          {verdict ? <p className="mt-1 text-sm text-foreground/80">{verdict}</p> : null}
        </div>
        {children}
      </CardContent>
    </Card>
  );
}

/**
 * «Hisobotlar → Baholar bo'yicha» — davr bo'yicha rost raqamlar: baho BITTA
 * 1–5 shkalada (bot va qo'ng'iroq), «rozi» = 4–5; shikoyat sabablari, xodim
 * kesimi (buyum va ulush bo'yicha) va qanday hal qilingani.
 */
export function QualityResultsPanel() {
  const { t } = useTranslation();
  const [range, setRange] = useState<DateRangeValue>({
    period: 'thisMonth',
    dateFrom: '',
    dateTo: '',
  });
  const { data } = useComplaintStats(range);
  const s = data?.satisfaction;
  const verdict = !data
    ? ' '
    : s && s.rate != null
      ? t(`${K}.verdict`, { rate: s.rate, rated: s.rated, complaints: data.total })
      : t(`${K}.verdictFew`, { complaints: data.total });
  const maxReason = Math.max(1, ...(data?.reasons ?? []).map((r) => r.count));
  const maxScore = Math.max(1, ...(s?.byScore ?? []).map((r) => r.count));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-foreground/80">{verdict}</p>
        <DateRangeFilter value={range} onChange={setRange} variant="solid" />
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <MetricCard
          label={t(`${K}.satisfaction`)}
          value={s?.rate == null ? '—' : `${s.rate}%`}
          icon={Smile}
          hint={t(`${K}.satisfactionHint`)}
          sub={
            s ? (
              <span className="text-xs text-muted-foreground">
                {s.average != null
                  ? t(`${K}.averageSub`, {
                      average: String(s.average).replace('.', ','),
                      count: s.rated,
                    })
                  : t(`${K}.ratedSub`, { count: s.rated })}
              </span>
            ) : undefined
          }
        />
        <MetricCard
          label={t(`${K}.complaints`)}
          value={String(data?.total ?? 0)}
          icon={MessageSquareWarning}
          sub={
            data ? (
              <span className="text-xs text-muted-foreground">
                {t(`${K}.openSub`, { count: data.open })}
              </span>
            ) : undefined
          }
        />
        <MetricCard
          label={t(`${K}.resolveTime`)}
          value={hoursText(data?.medianResolveHours ?? null, t)}
          icon={Timer}
          hint={t(`${K}.resolveTimeHint`)}
        />
        <MetricCard
          label={t(`${K}.unreachable`)}
          value={String(s?.unreachable ?? 0)}
          icon={Frown}
          hint={t(`${K}.unreachableHint`)}
        />
      </div>

      <div className="grid items-start gap-4 lg:grid-cols-2">
        <Block
          title={t(`${K}.reasonsTitle`)}
          verdict={
            data?.reasons.length
              ? t(`${K}.reasonsVerdict`, {
                  reason: t(
                    data.reasons[0].reason === 'unknown'
                      ? `${K}.unknownReason`
                      : `ratingReasons.${data.reasons[0].reason}`,
                  ),
                  count: data.reasons[0].count,
                })
              : t(`${K}.reasonsNone`)
          }
        >
          <div className="space-y-2">
            {(data?.reasons ?? []).map((r) => (
              <div
                key={r.reason}
                className="grid grid-cols-[10rem_1fr_2rem] items-center gap-3 text-sm"
              >
                <span className="truncate">
                  {r.reason === 'unknown'
                    ? t(`${K}.unknownReason`)
                    : t(`ratingReasons.${r.reason}`)}
                </span>
                <span className="block h-2 overflow-hidden rounded-full bg-muted">
                  <span
                    className="block h-full rounded-full bg-amber-500"
                    style={{ width: `${(r.count / maxReason) * 100}%` }}
                  />
                </span>
                <span className="text-right tabular-nums">{r.count}</span>
              </div>
            ))}
          </div>
          {data?.resolutions.length ? (
            <p className="text-xs text-muted-foreground">
              {t(`${K}.resolutionsLine`)}{' '}
              {joinLabels(data.resolutions
                .map((r) => `${t(`qualityComplaints.resolution.${r.resolution}`)}: ${r.count}`))}
            </p>
          ) : null}
        </Block>

        <Block
          title={t(`${K}.scoresTitle`)}
          verdict={
            s?.average != null
              ? t(`${K}.scoresVerdict`, {
                  average: String(s.average).replace('.', ','),
                  low: s.neutral + s.dissatisfied,
                })
              : t(`${K}.scoresFew`)
          }
        >
          <div className="space-y-2">
            {(s?.byScore ?? []).map((r) => (
              <div
                key={r.score}
                className="grid grid-cols-[10rem_1fr_2rem] items-center gap-3 text-sm"
              >
                <span className="break-words leading-tight">{t(`${K}.score.${r.score}`)}</span>
                <span className="block h-2 overflow-hidden rounded-full bg-muted">
                  <span
                    className={
                      r.score >= 4
                        ? 'block h-full rounded-full bg-primary'
                        : 'block h-full rounded-full bg-red-500'
                    }
                    style={{ width: `${(r.count / maxScore) * 100}%` }}
                  />
                </span>
                <span className="text-right tabular-nums">{r.count}</span>
              </div>
            ))}
          </div>
          <p className="text-xs text-muted-foreground">{t(`${K}.scoresNote`)}</p>
        </Block>
      </div>
      <QualityStaffBlock data={data} />
    </div>
  );
}
