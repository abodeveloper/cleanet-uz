import { Link } from 'react-router-dom';
import { AlertTriangle, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { useTranslation } from '@/i18n';
import { cn } from '@/lib/utils';
import { canAccessInsights } from '@/lib/role-access';
import { insightsVerdict, useInsightFindings } from '@/modules/insights';
import { useAuthStore } from '@/stores/auth-store';

/** Bosh sahifada ko'rsatiladigan muammolar soni — qolgani «Tahlil» da. */
const SHOWN = 3;

/**
 * Bosh sahifadagi «Tahlil» bloki: muammo bo'lsa — bitta jumla va eng
 * muhim uchtasi, «Batafsil» bilan. Muammo yo'q bo'lsa chizilmaydi:
 * har kungi «hammasi joyida» kartasi bosh sahifani shovqinga to'ldirardi
 * (`ReadinessCard` bilan bir xil qoida).
 */
export function InsightsSummaryCard() {
  const { t } = useTranslation();
  // Operator ham shu bosh sahifani ko'radi — unga so'rov yuborilmaydi (403).
  const allowed = canAccessInsights(useAuthStore((s) => s.user?.role));
  const open = useInsightFindings('open', allowed);
  const findings = (open.data ?? []).filter((f) => f.severity !== 'info');
  const verdict = insightsVerdict(findings);
  if (!allowed || verdict.tone === 'ok') return null;

  return (
    <Card
      className={cn(
        'border-l-4',
        verdict.tone === 'critical' ? 'border-l-red-500' : 'border-l-amber-500',
      )}
    >
      <CardContent className="space-y-3 p-4">
        <div className="flex items-start justify-between gap-3">
          <div className="flex min-w-0 items-start gap-2">
            <AlertTriangle
              className={cn(
                'mt-0.5 size-4 shrink-0',
                verdict.tone === 'critical' ? 'text-red-500' : 'text-amber-500',
              )}
            />
            <p className="font-medium leading-snug">
              {verdict.critical > 0 && verdict.warning > 0
                ? t('insights.verdict.both', {
                    critical: verdict.critical,
                    warning: verdict.warning,
                  })
                : verdict.critical > 0
                  ? t('insights.verdict.critical', { count: verdict.critical })
                  : t('insights.verdict.warning', { count: verdict.warning })}
            </p>
          </div>
          <Button asChild size="sm" variant="ghost" className="shrink-0">
            <Link to="/insights">
              {t('insights.summary.more')}
              <ChevronRight className="size-4" />
            </Link>
          </Button>
        </div>
        <ul className="space-y-1 pl-6 text-sm text-muted-foreground">
          {findings.slice(0, SHOWN).map((f) => (
            <li key={f.id} className="list-disc">
              {f.title}
            </li>
          ))}
        </ul>
        {findings.length > SHOWN && (
          <p className="pl-6 text-xs text-muted-foreground">
            {t('insights.summary.andMore', { count: findings.length - SHOWN })}
          </p>
        )}
      </CardContent>
    </Card>
  );
}
