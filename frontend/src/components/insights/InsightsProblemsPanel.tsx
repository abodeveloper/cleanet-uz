import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Clock,
  ChevronDown,
  Eye,
  History,
  Sparkles,
  Tag,
} from 'lucide-react';
import { LoadingState } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { useFormatDate, useTranslation } from '@/i18n';
import { cn } from '@/lib/utils';
import {
  findingAgeDays,
  insightsVerdict,
  type InsightFinding,
  useAcknowledgeFinding,
  useInsightFindings,
} from '@/modules/insights';
import {
  FINDING_TONE,
  useFindingPageLabel,
  verdictLine,
} from './insight-findings';

/**
 * Sahifaning BOSHI: xulosa so'z bilan va uning ostida muammolar — har
 * biri o'z tugmasi bilan (qaysi sahifada hal qilinadi). Isbot, «AI'dan
 * so'rash» va «Ko'rdim» qator ochilganda. Hal bo'lganlar — shu kartaning
 * ikkinchi ko'rinishi, alohida bo'lim emas.
 */
export function InsightsProblemsPanel({
  onAsk,
}: {
  /** Yo'q bo'lsa (korxonada AI o'chiq) «AI'dan so'rash» chizilmaydi. */
  onAsk?: (finding: InsightFinding) => void;
}) {
  const { t } = useTranslation();
  const [showResolved, setShowResolved] = useState(false);
  const open = useInsightFindings('open');
  const resolved = useInsightFindings('resolved', showResolved);
  const ack = useAcknowledgeFinding();
  const pageLabel = useFindingPageLabel();

  const verdict = insightsVerdict(open.data ?? []);
  const list = showResolved ? resolved : open;
  const tone = verdict.tone === 'ok' ? null : FINDING_TONE[verdict.tone];

  return (
    <Card className="overflow-hidden border border-border">
      <div className="flex flex-wrap items-center gap-3 px-4 py-3.5 sm:px-5">
        <span
          className={cn(
            'flex size-9 shrink-0 items-center justify-center rounded-lg',
            tone?.icon ??
              'bg-emerald-100 text-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-400',
          )}
        >
          {tone ? (
            <AlertTriangle className="size-5" />
          ) : (
            <CheckCircle2 className="size-5" />
          )}
        </span>
        <div className="min-w-[12rem] flex-1">
          <p className="font-semibold leading-snug">
            {showResolved
              ? t('insights.problems.resolvedTitle')
              : open.isLoading
                ? t('insights.verdict.loading')
                : verdict.tone === 'ok'
                  ? t(verdict.key)
                  : verdictLine(t, verdict)}
          </p>
          <p className="text-xs text-muted-foreground">
            {showResolved
              ? t('insights.empty.resolvedHint')
              : t('insights.problems.sub')}
          </p>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          onClick={() => setShowResolved((v) => !v)}
        >
          {showResolved ? (
            <>
              <AlertTriangle className="size-4" />
              {t('insights.problems.showOpen')}
            </>
          ) : (
            <>
              <History className="size-4" />
              {t('insights.sections.resolved')}
            </>
          )}
        </Button>
      </div>

      {list.isLoading ? (
        <div className="border-t border-border">
          <LoadingState kind="data" />
        </div>
      ) : list.data?.length ? (
        <ul className="divide-y divide-border border-t border-border">
          {list.data.map((f) => (
            <ProblemRow
              key={f.id}
              finding={f}
              pageLabel={f.href ? pageLabel(f.href) : null}
              acknowledging={ack.isPending && ack.variables === f.id}
              onAcknowledge={() => ack.mutate(f.id)}
              onAsk={onAsk ? () => onAsk(f) : undefined}
            />
          ))}
        </ul>
      ) : showResolved ? (
        <p className="border-t border-border px-5 py-6 text-center text-sm text-muted-foreground">
          {t('insights.empty.resolvedTitle')}
        </p>
      ) : !open.isLoading ? (
        <p className="border-t border-border px-5 py-3 text-sm text-muted-foreground">
          {t('insights.empty.openHint')}
        </p>
      ) : null}
    </Card>
  );
}

function ProblemRow({
  finding,
  pageLabel,
  acknowledging,
  onAcknowledge,
  onAsk,
}: {
  finding: InsightFinding;
  pageLabel: string | null;
  acknowledging: boolean;
  onAcknowledge: () => void;
  onAsk?: () => void;
}) {
  const { t } = useTranslation();
  const [expanded, setExpanded] = useState(false);
  const resolved = finding.status === 'resolved';
  const tone = FINDING_TONE[finding.severity];

  // Rang FAQAT sarlavha oldidagi nuqtada — qolgani neytral. Har elementga
  // rang berilganda (chiziq, nishon, yashil havola) qator «bachkana» va
  // tartibsiz ko'rinardi.

  return (
    <li>
      <div className="flex items-start gap-3 px-4 py-4 sm:px-5">
        <span
          className={cn(
            'mt-[0.45rem] size-2 shrink-0 rounded-full',
            resolved ? 'bg-emerald-500' : tone.dot,
          )}
        />
        <button
          type="button"
          className="min-w-0 flex-1 text-left"
          aria-expanded={expanded}
          onClick={() => setExpanded((v) => !v)}
        >
          <span className="block font-medium leading-snug">
            {finding.title}
          </span>
          {!resolved && finding.action && (
            <span className="mt-1 block text-sm text-muted-foreground">
              {finding.action}
            </span>
          )}
          <FindingMeta finding={finding} />
        </button>

        <div className="flex shrink-0 items-center gap-1">
          {!resolved && finding.href && pageLabel && (
            <Button
              asChild
              size="sm"
              variant="outline"
              className="hidden sm:inline-flex"
            >
              <Link to={finding.href}>
                {pageLabel}
                <ArrowRight className="size-4 text-muted-foreground" />
              </Link>
            </Button>
          )}
          <Button
            type="button"
            size="icon"
            variant="ghost"
            className="text-muted-foreground"
            aria-label={t(
              expanded ? 'insights.problems.hide' : 'insights.problems.details',
            )}
            onClick={() => setExpanded((v) => !v)}
          >
            <ChevronDown
              className={cn(
                'size-4 transition-transform',
                expanded && 'rotate-180',
              )}
            />
          </Button>
        </div>
      </div>

      {expanded && (
        // Tafsilot — oq qator ICHIDAGI yumshoq panel: qatorning o'zi
        // bo'yalsa karta sahifa foniga qo'shilib ketardi.
        <div className="px-4 pb-4 sm:pl-10 sm:pr-5">
          <div className="space-y-3 rounded-lg border border-border bg-muted/30 p-3.5">
            {finding.facts.length > 0 && (
              <ul className="space-y-1.5 text-sm">
                {finding.facts.map((fact) => (
                  <li key={fact} className="flex gap-2.5">
                    <span className="mt-[0.55rem] h-px w-2.5 shrink-0 bg-muted-foreground/50" />
                    {fact}
                  </li>
                ))}
              </ul>
            )}
            {!resolved && (
              <div className="flex flex-wrap items-center gap-2 border-t border-border pt-3">
                {finding.href && pageLabel && (
                  <Button
                    asChild
                    size="sm"
                    variant="outline"
                    className="sm:hidden"
                  >
                    <Link to={finding.href}>
                      {pageLabel}
                      <ArrowRight className="size-4 text-muted-foreground" />
                    </Link>
                  </Button>
                )}
                {onAsk && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    title={t('insights.finding.askHint')}
                    onClick={onAsk}
                  >
                    <Sparkles className="size-4" />
                    {t('insights.finding.ask')}
                  </Button>
                )}
                {!finding.acknowledgedAt && (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    title={t('insights.finding.acknowledgeHint')}
                    disabled={acknowledging}
                    onClick={onAcknowledge}
                  >
                    <Eye className="size-4" />
                    {t('insights.finding.acknowledge')}
                  </Button>
                )}
                <span className="basis-full text-xs text-muted-foreground">
                  {t(
                    finding.acknowledgedAt
                      ? 'insights.finding.actionsHintSeen'
                      : 'insights.finding.actionsHint',
                  )}
                </span>
              </div>
            )}
          </div>
        </div>
      )}
    </li>
  );
}

/**
 * Daraja, vaqt va soha — ALOHIDA belgilar, nuqta bilan tizilgan satr
 * emas: «Jiddiy · Bugun paydo bo'ldi · Pul» uchta har xil narsani bitta
 * kulrang qatorga qo'shib yuborardi. Rang faqat daraja nuqtasida.
 */
export function FindingMeta({ finding }: { finding: InsightFinding }) {
  const { t } = useTranslation();
  const { formatDate } = useFormatDate();
  const resolved = finding.status === 'resolved';
  const age = findingAgeDays(finding.firstSeenAt);
  const item = 'inline-flex items-center gap-1.5';

  return (
    <span className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-muted-foreground">
      <span
        className={cn(
          item,
          'rounded-md border border-border bg-card px-2 py-0.5 font-medium text-foreground/80',
        )}
      >
        <span
          className={cn(
            'size-1.5 rounded-full',
            resolved ? 'bg-emerald-500' : FINDING_TONE[finding.severity].dot,
          )}
        />
        {resolved
          ? t('insights.problems.resolvedBadge')
          : t(`insights.severity.${finding.severity}`)}
      </span>
      {/* Muammo qachon BOSHLANGANI emas — tahlil uni qachon ANIQLAGANI:
          7 kundan beri javobsiz so'rov ham «bugun» aniqlanishi mumkin. */}
      <span className={item}>
        <Clock className="size-3.5" />
        {resolved
          ? t('insights.finding.resolvedOn', {
              date: formatDate(finding.resolvedAt ?? finding.lastSeenAt),
            })
          : age > 0
            ? t('insights.finding.openForDays', { days: age })
            : t('insights.finding.openToday')}
      </span>
      <span className={item}>
        <Tag className="size-3.5" />
        {t(`insights.area.${finding.area}`)}
      </span>
      {finding.acknowledgedAt && !resolved && (
        <span className={item}>
          <Eye className="size-3.5" />
          {t('insights.finding.seenBy', {
            name: finding.acknowledgedByName ?? '—',
            date: formatDate(finding.acknowledgedAt),
          })}
        </span>
      )}
    </span>
  );
}
