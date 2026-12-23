import { useState } from 'react';
import { ArrowRight, History, ListChecks } from 'lucide-react';
import { Link } from 'react-router-dom';
import { LoadingState } from '@/components/common';
import { Button } from '@/components/ui/button';
import { useTranslation } from '@/i18n';
import { firstActions, useInsightFindings, type InsightFinding } from '@/modules/insights';
import { useFindingPageLabel } from './insight-findings';
import { ProblemRow } from './ProblemRow';

/**
 * «Birinchi navbatda» — eng muhim uchta ish, tartib bilan. Isbot va qolgan
 * muammolar o'z yo'nalishi kartasida; hal bo'lganlar — shu kartaning ikkinchi
 * ko'rinishi.
 */
export function FirstActionsCard({ findings }: { findings: InsightFinding[] | undefined }) {
  const { t } = useTranslation();
  const [showResolved, setShowResolved] = useState(false);
  const resolved = useInsightFindings('resolved', showResolved);
  const pageLabel = useFindingPageLabel();
  const total = (findings ?? []).filter((f) => f.severity !== 'info').length;
  const top = firstActions(findings ?? []);
  const Toggle = showResolved ? ListChecks : History;

  return (
    <section className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <h2 className="text-base font-semibold">
          {t(showResolved ? 'insights.problems.resolvedTitle' : 'insights.areas.first.title')}
          {total > top.length && !showResolved ? (
            <span className="ml-3 text-sm font-normal text-muted-foreground">
              {t('insights.areas.first.total', { count: total })}
            </span>
          ) : null}
        </h2>
        <Button type="button" variant="ghost" size="sm" onClick={() => setShowResolved((v) => !v)}>
          <Toggle className="size-4" aria-hidden />
          {t(showResolved ? 'insights.areas.first.title' : 'insights.sections.resolved')}
        </Button>
      </div>
      <div className="overflow-hidden rounded-xl bg-card shadow-[var(--shadow-card)]">
        {showResolved ? (
          resolved.isLoading ? (
            <LoadingState kind="data" />
          ) : resolved.data?.length ? (
            <ul className="divide-y divide-divider">
              {resolved.data.map((f) => (
                <ProblemRow key={f.id} finding={f} pageLabel={null} acknowledging={false} onAcknowledge={() => undefined} />
              ))}
            </ul>
          ) : (
            <p className="px-4 py-4 text-sm sm:px-5">
              {t('insights.empty.resolvedTitle')}. {t('insights.empty.resolvedHint')}
            </p>
          )
        ) : !findings ? (
          <LoadingState kind="data" />
        ) : top.length ? (
          <ol className="divide-y divide-divider">
            {top.map((f, i) => (
              <li key={f.id} className="flex flex-wrap items-center gap-x-3.5 gap-y-3 px-4 py-3.5 sm:flex-nowrap sm:px-5">
                <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-foreground text-[13px] font-semibold text-background max-sm:self-start">
                  {i + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="break-words font-semibold leading-snug">{f.title}</p>
                  <p className="mt-0.5 break-words text-sm leading-snug text-muted-foreground">{f.action}</p>
                </div>
                {f.href ? (
                  <Button asChild variant="outline" className="max-sm:w-full">
                    <Link to={f.href}>
                      {pageLabel(f.href)}
                      <ArrowRight className="size-4 text-muted-foreground" aria-hidden />
                    </Link>
                  </Button>
                ) : null}
              </li>
            ))}
          </ol>
        ) : (
          <p className="px-4 py-4 text-sm sm:px-5">
            {t('insights.areas.first.none')} {t('insights.empty.openHint')}
          </p>
        )}
      </div>
    </section>
  );
}
