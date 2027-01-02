import { ChevronRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useTranslation } from '@/i18n';
import { cn } from '@/lib/utils';
import type { DeskProblem, LogisticsReport } from '@/modules/operations';
import { ROW_GRID } from '@/pages/operations/logistics/problem-actions';
import { ProblemRow } from '@/pages/operations/logistics/ProblemRow';
import { useDesk } from '@/pages/operations/logistics/use-desk';
import { HOME_LIST, HomeSection } from './HomeSection';

export const LOGISTICS_HOME_SHOWN = 3;

/**
 * Operatorning bosh sahifasi: unga aytilgan logistika ishlari, eng muhim uchtasi
 * yopadigan tugmasi bilan (A variant, egasi 2026-12-28). Qator ham, oynalar ham
 * «Haydovchilar» sahifasiniki; qolgani o'sha sahifada, shuning uchun havola.
 */
export function LogisticsSection({
  report,
  problems,
  total,
  now,
}: {
  report: LogisticsReport;
  problems: DeskProblem[];
  /** Menyudagi va «Haydovchilar» sahifasidagi son — farqi ko'rinib tursin. */
  total: number;
  now: number;
}) {
  const { t } = useTranslation();
  const desk = useDesk(report, now);
  const rest = problems.length - LOGISTICS_HOME_SHOWN;
  return (
    <>
      <HomeSection
        title={t('nav.operationsLogistics')}
        hint={t(
          total > problems.length ? 'operatorHome.logistics.countOf' : 'operatorHome.logistics.count',
          { count: problems.length, total },
        )}
        link={{ to: '/operations/logistics', label: t('nav.logisticsDrivers') }}
      >
        <div className={cn(HOME_LIST, '@container')}>
          <ul className={cn(ROW_GRID, 'divide-y divide-divider')}>
            {problems.slice(0, LOGISTICS_HOME_SHOWN).map((p) => (
              <ProblemRow key={p.key} problem={p} alone {...desk.shared} />
            ))}
          </ul>
          {rest > 0 ? (
            <Link
              to="/operations/logistics"
              className="flex min-h-11 w-full items-center justify-center gap-1 border-t border-divider px-4 py-3 text-sm font-medium transition-colors hover:bg-row-hover"
            >
              {t('roleHome.more', { count: rest })}
              <ChevronRight className="size-4 text-muted-foreground" aria-hidden />
            </Link>
          ) : null}
        </div>
      </HomeSection>
      {desk.dialogs}
    </>
  );
}
