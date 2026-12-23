import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, ChevronDown, Clock, Eye, Sparkles, Tag } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useFormatDate, useTranslation } from '@/i18n';
import { cn } from '@/lib/utils';
import { areaOfFinding, findingAgeDays, type InsightFinding } from '@/modules/insights';
import { FINDING_TONE } from './insight-findings';

/** Bitta muammo: isboti, nima qilish, «AI'dan so'rash» va «Ko'rdim» — qator ochilganda. */
export function ProblemRow({
  finding,
  inArea = false,
  pageLabel,
  acknowledging,
  onAcknowledge,
  onAsk,
}: {
  finding: InsightFinding;
  /** Yo'nalish kartasida: qisqa qator, qolgani ochilganda; soha nomi takrorlanmaydi. */
  inArea?: boolean;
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
      <div className={cn('flex items-start gap-3 px-4', inArea ? 'py-2.5' : 'py-4 sm:px-5')}>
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
          {!inArea && !resolved && finding.action && (
            <span className="mt-1 block text-sm text-muted-foreground">
              {finding.action}
            </span>
          )}
          {inArea ? null : <FindingMeta finding={finding} />}
        </button>

        <div className="flex shrink-0 items-center gap-1">
          {!inArea && !resolved && finding.href && pageLabel && (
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
        <div className={cn('px-4 pb-4', !inArea && 'sm:pl-10 sm:pr-5')}>
          <div className="space-y-3 rounded-lg border border-border bg-muted/30 p-3.5">
            {inArea && !resolved && finding.action ? (
              <p className="text-sm">{finding.action}</p>
            ) : null}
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
                    className={inArea ? undefined : 'sm:hidden'}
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
            {inArea ? <FindingMeta finding={finding} showArea={false} /> : null}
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
export function FindingMeta({ finding, showArea = true }: { finding: InsightFinding; showArea?: boolean }) {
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
      {showArea ? (
        <span className={item}>
          <Tag className="size-3.5" />
          {t(`insights.areas.name.${areaOfFinding(finding)}`)}
        </span>
      ) : null}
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
