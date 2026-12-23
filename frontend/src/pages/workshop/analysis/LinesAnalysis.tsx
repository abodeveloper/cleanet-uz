import { Link } from 'react-router-dom';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useTranslation } from '@/i18n';
import { workshopBriefText } from '@/modules/insights';
import { workshopLinePath } from '@/modules/item-works';
import type { WorkshopWeek } from '@/modules/operations';
import { lineName } from '../overview/line-name';

const L = 'workshopWeek.lines';
const BADGE = {
  queue: { variant: 'warning', key: `${L}.queue` },
  few: { variant: 'warning', key: `${L}.few` },
  unclear: { variant: 'muted', key: `${L}.unclear` },
  thin: { variant: 'muted', key: `${L}.thin` },
  ok: { variant: 'success', key: 'workshopOverview.noProblems' },
} as const;

/** Bo'limlarning 30 kunlik odati: xuddi bo'lim sahifasidagi xulosa, AI'siz. */
export function LinesAnalysis({ lines }: { lines: WorkshopWeek['lines'] }) {
  const { t } = useTranslation();
  const whole = lines.length === 1 && lines[0]!.id === 'all';
  return (
    <section className="space-y-3">
      <h2 className="text-base font-semibold">{t(`${L}.${whole ? 'headingAll' : 'heading'}`)}</h2>
      <ul className="divide-y divide-divider rounded-xl bg-card text-sm shadow-[var(--shadow-card)]">
        {lines.map((line) => {
          const { analysis } = line;
          const badge = BADGE[analysis.status === 'queue' && analysis.queue?.few ? 'few' : analysis.status];
          return (
            <li key={line.id} className="flex flex-wrap items-center gap-x-4 gap-y-3 p-4 sm:flex-nowrap sm:px-5">
              <div className="min-w-0 flex-1 basis-full sm:basis-auto">
                <p className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
                  <span className="text-[15px] font-semibold">{lineName(line, t)}</span>
                  <Badge variant={badge.variant}>{t(badge.key)}</Badge>
                </p>
                <p className="mt-1 max-w-[90ch] text-muted-foreground">{workshopBriefText(line.analysis, t)}</p>
              </div>
              <Button asChild variant="outline" className="max-sm:w-full">
                <Link to={workshopLinePath(line.id)}>{t(`${L}.${whole ? 'openAll' : 'open'}`)}</Link>
              </Button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
