import { useState } from 'react';
import { AlarmClock, Eye, Loader2, Trash2, TrendingUp, type LucideIcon } from 'lucide-react';
import { toast } from 'sonner';
import { HintTooltip } from '@/components/common';
import { useTranslation } from '@/i18n';
import { useFormatDate } from '@/i18n/useFormatDate';
import { cn } from '@/lib/utils';
import {
  ALERTS_MAX_OPEN,
  alertText,
  sortAlerts,
  type AssistantAlert,
} from '@/modules/ai-assistant';
import { alertsApi, useAssistantAlerts } from '@/modules/ai-assistant/alerts-api';

const KIND_ICON: Record<AssistantAlert['kind'], LucideIcon> = {
  reminder: AlarmClock,
  order_watch: Eye,
  metric_watch: TrendingUp,
};

/**
 * «Eslatmalar» — xodim AI orqali qo'ygan eslatma va kuzatuvlar (ChatGPT
 * «Tasks» naqshi): nima, qachon / qachongacha va bir bosishda o'chirish.
 * Ilgari ular hech qayerda ko'rinmasdi — faqat chatda yozib o'chirilardi.
 */
export function AssistantAlertsList({ inSidebar }: { inSidebar: boolean }) {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const { alerts, loading, refresh } = useAssistantAlerts(true);
  const [removing, setRemoving] = useState<string | null>(null);

  const remove = async (a: AssistantAlert) => {
    setRemoving(a.id);
    try {
      await alertsApi.remove(a.kind, a.id);
      toast.success(t('assistant.alerts.removed'));
    } catch {
      // Allaqachon yuborilgan / tugagan — ro'yxat yangilanadi.
      toast.message(t('assistant.alerts.gone'));
    } finally {
      setRemoving(null);
      refresh();
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center py-6">
        <Loader2 className="size-4 animate-spin text-muted-foreground" />
      </div>
    );
  }

  const list = sortAlerts(alerts ?? []);
  if (list.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-border px-3 py-4 text-[13px] leading-relaxed text-muted-foreground">
        <p className="font-medium text-foreground">{t('assistant.alerts.empty')}</p>
        <p className="mt-1">{t('assistant.alerts.emptyHint')}</p>
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <p className={cn('text-[12px] text-muted-foreground', inSidebar && 'px-2')}>
        {t('assistant.alerts.count', { n: list.length, max: ALERTS_MAX_OPEN })}
      </p>
      <ul className="space-y-1">
        {list.map((a) => {
          const Icon = KIND_ICON[a.kind];
          const { title, detail } = alertText(a, t, formatDateTime);
          return (
            <li
              key={a.id}
              className={cn(
                'group/row flex items-start gap-2.5 rounded-lg px-2 py-2',
                inSidebar ? 'hover:bg-card/70' : 'hover:bg-muted/60',
              )}
            >
              <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-md bg-primary/10 text-primary">
                <Icon className="size-3.5" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="text-[13.5px] leading-snug text-foreground">{title}</p>
                <p className="mt-0.5 text-[12px] leading-snug text-muted-foreground">{detail}</p>
              </div>
              <HintTooltip label={t('assistant.alerts.remove')}>
                <button
                  type="button"
                  aria-label={t('assistant.alerts.remove')}
                  disabled={removing === a.id}
                  onClick={() => void remove(a)}
                  className="shrink-0 rounded-md p-1.5 text-muted-foreground hover:bg-destructive/10 hover:text-destructive disabled:opacity-50"
                >
                  {removing === a.id ? (
                    <Loader2 className="size-3.5 animate-spin" />
                  ) : (
                    <Trash2 className="size-3.5" />
                  )}
                </button>
              </HintTooltip>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
