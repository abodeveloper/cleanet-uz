import { useState } from 'react';
import { ChevronLeft, ChevronRight, Sparkles } from 'lucide-react';
import { PageHeader } from '@/components/common';
import { PlatformAiOversightTab } from '@/components/platform';
import { Button } from '@/components/ui/button';
import { useTranslation } from '@/i18n';

function currentMonth(): string {
  return new Date(Date.now() + 5 * 3600_000).toISOString().slice(0, 7);
}

function shiftMonth(month: string, delta: number): string {
  const [y, m] = month.split('-').map(Number);
  const d = new Date(Date.UTC(y, m - 1 + delta, 1));
  return d.toISOString().slice(0, 7);
}

/**
 * Super admin — AI natijalari: sarf va savollar jurnali.
 * Sozlama emas (ulanish/chegaralar «Sozlamalar»da); bu yerda faqat ko‘rish.
 */
export function PlatformAiPage() {
  const { t } = useTranslation();
  const [month, setMonth] = useState(currentMonth);

  return (
    <div className="space-y-4">
      <PageHeader
        title={t('platformAi.title')}
        description={t('platformAi.description')}
        icon={Sparkles}
        action={
          <div className="flex items-center rounded-lg border bg-background shadow-sm">
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="size-9"
              aria-label={t('settings.platform.aiUsagePrev')}
              onClick={() => setMonth((m) => shiftMonth(m, -1))}
            >
              <ChevronLeft className="size-4" />
            </Button>
            <span className="min-w-[5.5rem] text-center text-sm font-medium tabular-nums tracking-tight">
              {month}
            </span>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              className="size-9"
              aria-label={t('settings.platform.aiUsageNext')}
              disabled={month >= currentMonth()}
              onClick={() => setMonth((m) => shiftMonth(m, 1))}
            >
              <ChevronRight className="size-4" />
            </Button>
          </div>
        }
      />
      <PlatformAiOversightTab month={month} />
    </div>
  );
}
