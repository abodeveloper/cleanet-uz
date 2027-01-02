import { useState } from 'react';
import { Lightbulb, SlidersHorizontal, Sparkles } from 'lucide-react';
import {
  LoadingState,
  PageHeader,
  segmentTabsList,
  segmentTabsShell,
  segmentTabsTrigger,
} from '@/components/common';
import { StaffGuideButton } from '@/components/guide/StaffGuideButton';
import { AreaCard } from '@/components/insights/AreaCards';
import { FirstActionsCard } from '@/components/insights/FirstActionsCard';
import { HealthRulesDialog } from '@/components/insights/HealthRulesDialog';
import { InsightsHeadlineCard } from '@/components/insights/InsightsHeadlineCard';
import { InsightsTrendCard } from '@/components/insights/InsightsTrendCard';
import { Button } from '@/components/ui/button';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useUrlTabs } from '@/hooks/useUrlTabs';
import { useTranslation } from '@/i18n';
import { businessTodayYmd } from '@/lib/resolve-date-range';
import { useAiEnabled } from '@/modules/companies';
import {
  buildAreas,
  canCompare,
  useAcknowledgeFinding,
  useInsightFindings,
  useInsightsAreas,
  useInsightsForecast,
  useInsightsKpi,
  type InsightFinding,
} from '@/modules/insights';
import { useAssistantUiStore } from '@/stores/assistant-ui-store';
import { useAuthStore } from '@/stores/auth-store';

const PERIODS = ['7', '30', '90'] as const;
type Period = (typeof PERIODS)[number];
/** Birinchi ustundagi yo'nalishlar: savdo, murojaatlar, tsex. */
const COLUMN = 3;

/** Kalendar kunini suradi (`YYYY-MM-DD`, mintaqasiz — faqat sana). */
function shiftYmd(day: string, delta: number): string {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d + delta)).toISOString().slice(0, 10);
}

/**
 * «Tahlil» — rahbarning savollari tartibida (maket `2026-12-23-tahlil-yonalishlar.html`):
 * 1) korxona qanday ketyapti (bitta gap va olti yo'nalish holati);
 * 2) birinchi navbatda nima qilish kerak (uchta ish);
 * 3) har yo'nalish: nega shunday, raqamlari va o'z muammolari;
 * 4) kunlik chiziq va prognoz.
 * Raqamlarni server hisoblaydi, hukmlar — `modules/insights/areas.ts`.
 */
export function InsightsPage() {
  const { t } = useTranslation();
  const role = useAuthStore((s) => s.user?.role);
  const isOwner = role === 'company_admin';
  const openChat = useAssistantUiStore((s) => s.openChat);
  // AI o'chiq korxonada sahifa ishlaydi (modelsiz), faqat chat tugmalari yo'q.
  const aiEnabled = useAiEnabled();
  const [period, setPeriod] = useUrlTabs<Period>('period', PERIODS, '30');
  const [rulesOpen, setRulesOpen] = useState(false);

  const today = businessTodayYmd();
  const from = shiftYmd(today, -(Number(period) - 1));
  const kpi = useInsightsKpi(from, today);
  const extra = useInsightsAreas(from, today);
  const findings = useInsightFindings('open');
  const forecast = useInsightsForecast();
  const ack = useAcknowledgeFinding();
  const areas = kpi.data && extra.data && findings.data ? buildAreas(kpi.data, extra.data, findings.data) : null;
  const failed = [kpi, extra, findings].filter((q) => q.isError && !q.data);
  const ask = aiEnabled
    ? (f: InsightFinding) => openChat(t('insights.finding.askPrompt', { title: f.title }))
    : undefined;

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('insights.title')}
        description={t('insights.description')}
        icon={Lightbulb}
        help={(compact) => <StaffGuideButton now={{ manager: 'start', owner: 'start' }} compact={compact} />}
        primary={
          aiEnabled
            ? {
                label: t('insights.askAi'),
                shortLabel: t('insights.askAiShort'),
                icon: Sparkles,
                onClick: () => openChat(t('assistant.healthPrompt')),
              }
            : null
        }
        menu={[{ label: t('insights.rules.button'), icon: SlidersHorizontal, onClick: () => setRulesOpen(true) }]}
      />

      <Tabs value={period} onValueChange={(v) => setPeriod(v as Period)}>
        <div className={segmentTabsShell}>
          <TabsList className={segmentTabsList}>
            {PERIODS.map((p) => (
              <TabsTrigger key={p} value={p} className={segmentTabsTrigger}>
                {t('insights.period.days', { days: p })}
              </TabsTrigger>
            ))}
          </TabsList>
        </div>
      </Tabs>

      {areas && kpi.data && findings.data ? (
        <InsightsHeadlineCard
          areas={areas}
          findings={findings.data}
          period={period}
          compared={canCompare(kpi.data)}
        />
      ) : failed.length ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-card p-4 text-sm shadow-[var(--shadow-card)]">
          <p>{t('insights.areas.loadError')}</p>
          <Button variant="outline" onClick={() => failed.forEach((q) => void q.refetch())}>
            {t('readiness.retry')}
          </Button>
        </div>
      ) : (
        <LoadingState kind="data" />
      )}

      {findings.isError && !findings.data ? null : <FirstActionsCard findings={findings.data} />}

      {areas && kpi.data ? (
        <section className="space-y-2.5">
          <h2 className="text-base font-semibold">{t('insights.areas.title')}</h2>
          {/* Ikki mustaqil ustun: bitta kartaning uzunligi yonidagini bo'sh joy bilan
              cho'zmaydi. Telefonda tartib o'zgarmaydi. */}
          <div className="grid items-start gap-5 lg:grid-cols-2">
            {[areas.slice(0, COLUMN), areas.slice(COLUMN)].map((column, i) => (
              <div key={i} className="grid min-w-0 gap-5">
                {column.map((area) => (
                  <AreaCard
                    key={area.key}
                    area={area}
                    days={kpi.data.days}
                    today={today}
                    acknowledgingId={ack.isPending ? ack.variables : null}
                    onAcknowledge={(id) => ack.mutate(id)}
                    onAsk={ask}
                  />
                ))}
              </div>
            ))}
          </div>
        </section>
      ) : null}

      <InsightsTrendCard kpi={kpi.data} forecast={forecast.data} today={today} showMoney={isOwner} />

      <HealthRulesDialog open={rulesOpen} onOpenChange={setRulesOpen} canEdit={isOwner} showMoney={isOwner} />
    </div>
  );
}
