import { Link } from 'react-router-dom';
import { AlertTriangle, ArrowRight, ChevronRight, Info } from 'lucide-react';
import { Button, buttonVariants } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { useTranslation } from '@/i18n';
import { cn } from '@/lib/utils';
import { canAccessInsights } from '@/lib/role-access';
import {
  findingAgeDays,
  insightsVerdict,
  useInsightFindings,
} from '@/modules/insights';
import { useAuthStore } from '@/stores/auth-store';
import {
  FINDING_TONE,
  useFindingPageLabel,
  verdictLine,
} from './insight-findings';

/** Bosh sahifada ko'rsatiladigan muammolar soni — qolgani «Tahlil» da. */
const SHOWN = 3;

/**
 * Bosh sahifadagi «Tahlil» bloki — «Tahlil» sahifasidagi muammolar
 * panelining qisqa nusxasi (bir xil ko'rinish): xulosa, eng muhim uchta
 * muammo va har birida o'z sahifasiga tugma. Muammo yo'q bo'lsa
 * chizilmaydi: har kungi «hammasi joyida» kartasi bosh sahifani shovqinga
 * to'ldirardi (`ReadinessCard` bilan bir xil qoida).
 */
export function InsightsSummaryCard() {
  const { t } = useTranslation();
  // Operator ham shu bosh sahifani ko'radi — unga so'rov yuborilmaydi (403).
  const allowed = canAccessInsights(useAuthStore((s) => s.user?.role));
  const open = useInsightFindings('open', allowed);
  const pageLabel = useFindingPageLabel();
  const findings = (open.data ?? []).filter((f) => f.severity !== 'info');
  const verdict = insightsVerdict(findings);
  if (!allowed || verdict.tone === 'ok') return null;
  const tone = FINDING_TONE[verdict.tone];

  return (
    <Card className="overflow-hidden">
      <div className="flex items-center gap-3 px-4 py-3.5">
        <span
          className={cn(
            'flex size-10 shrink-0 items-center justify-center rounded-xl',
            tone.icon,
          )}
        >
          <AlertTriangle className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-semibold leading-snug">
            {verdictLine(t, verdict)}
          </p>
          <p className="text-xs text-muted-foreground">
            {t('insights.summary.sub')}
          </p>
        </div>
        <Button asChild size="sm" variant="ghost" className="shrink-0">
          <Link to="/insights">
            {t('insights.summary.more')}
            <ChevronRight className="size-4" />
          </Link>
        </Button>
      </div>

      <ul className="divide-y divide-border border-t border-border">
        {findings.slice(0, SHOWN).map((f) => {
          const ft = FINDING_TONE[f.severity];
          const Icon = f.severity === 'info' ? Info : AlertTriangle;
          const age = findingAgeDays(f.firstSeenAt);
          return (
            <li key={f.id}>
              {/* Butun qator — havola: telefonda tugma sig'maydi. */}
              <Link
                to={f.href ?? '/insights'}
                className="flex items-center gap-3 px-4 py-2.5 transition-colors hover:bg-muted/40"
              >
                <span
                  className={cn(
                    'flex size-7 shrink-0 items-center justify-center rounded-lg',
                    ft.icon,
                  )}
                >
                  <Icon className="size-3.5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="line-clamp-2 text-sm font-medium">
                    {f.title}
                  </span>
                  <span className="block text-xs text-muted-foreground">
                    {age > 0
                      ? t('insights.finding.openForDays', { days: age })
                      : t('insights.finding.openToday')}
                    {' · '}
                    {t(`insights.area.${f.area}`)}
                  </span>
                </span>
                {f.href && (
                  <span
                    className={cn(
                      buttonVariants({ size: 'sm', variant: 'outline' }),
                      'hidden shrink-0 sm:inline-flex',
                    )}
                  >
                    {pageLabel(f.href)}
                    <ArrowRight className="size-4" />
                  </span>
                )}
                <ChevronRight className="size-4 shrink-0 text-muted-foreground sm:hidden" />
              </Link>
            </li>
          );
        })}
      </ul>

      {findings.length > SHOWN && (
        <Link
          to="/insights"
          className="block border-t border-border bg-muted/30 px-4 py-2 text-xs text-muted-foreground hover:text-foreground"
        >
          {t('insights.summary.andMore', { count: findings.length - SHOWN })}
        </Link>
      )}
    </Card>
  );
}
