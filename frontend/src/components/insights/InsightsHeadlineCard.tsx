import { useTranslation } from '@/i18n';
import { insightsHeadline, type AreaCard, type AreaState, type InsightFinding } from '@/modules/insights';
import { lowerFirst } from '@/modules/text/join-text';
import { areaAnchor } from './area-format';
import { AreaStateText } from './AreaCards';

const K = 'insights.areas';

/** Sahifaning birinchi javobi: korxona qanday ketyapti va olti yo'nalish holati (bosilsa kartasiga olib boradi). */
export function InsightsHeadlineCard({
  areas,
  findings,
  period,
  compared,
}: {
  areas: AreaCard[];
  findings: InsightFinding[];
  period: string;
  /** Oldingi davrda ma'lumot yetarli bo'lib, raqamlar solishtirilganmi. */
  compared: boolean;
}) {
  const { t } = useTranslation();
  const head = insightsHeadline(areas, findings);
  const name = (id: string) => t(`notif.fmt.healthFinding.${id}`);
  const title =
    'problems' in head
      ? (() => {
          const [a, b] = head.problems.map(name);
          const own = head.key === 'problems';
          const first = own ? a! : lowerFirst(a!);
          const problems = b ? t(`${K}.head.and`, { a: first, b: lowerFirst(b) }) : first;
          return own ? problems : t(`${K}.head.${head.key}`, { problems });
        })()
      : t(`${K}.head.${head.key}`);
  const list = (state: AreaState, key: string) => {
    const names = areas.filter((a) => a.state === state).map((a) => t(`${K}.name.${a.key}`));
    return names.length
      ? t(`${K}.${key}`, { list: names.map(lowerFirst).join(', ') })
      : null;
  };
  return (
    <section className="overflow-hidden rounded-xl bg-card shadow-[var(--shadow-card)]">
      <div className="p-4 sm:p-5">
        <h2 className="max-w-[62ch] text-lg font-semibold leading-snug tracking-tight sm:text-xl">{title}</h2>
        <p className="mt-1.5 max-w-[90ch] text-sm text-foreground/80">
          {[list('bad', 'listBad'), list('warn', 'listWarn'), list('good', 'listGood'), list('none', 'listNone')].filter(Boolean).join(' ')}
        </p>
        <p className="mt-1.5 max-w-[90ch] text-[13px] text-muted-foreground">
          {t(compared ? 'insights.verdict.sub' : `${K}.notCompared`, { days: period })} {t(`${K}.now`)}
        </p>
      </div>
      <nav className="grid grid-cols-2 border-t border-divider sm:grid-cols-3 lg:auto-cols-fr lg:grid-flow-col lg:grid-cols-none">
        {areas.map((a) => (
          <a
            key={a.key}
            href={`#${areaAnchor(a.key)}`}
            onClick={(e) => {
              e.preventDefault();
              document.getElementById(areaAnchor(a.key))?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            }}
            className="-ml-px -mt-px min-w-0 border-l border-t border-divider px-4 py-3 transition-colors hover:bg-row-hover"
          >
            <span className="block text-sm font-semibold">{t(`${K}.name.${a.key}`)}</span>
            <AreaStateText state={a.state} className="mt-0.5" />
          </a>
        ))}
      </nav>
    </section>
  );
}
