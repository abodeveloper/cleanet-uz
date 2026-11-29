import { Link, useSearchParams } from 'react-router-dom';
import { ChevronRight, MessageSquareText, Plus } from 'lucide-react';
import { EmptyState, InfoCallout, LoadingState, PageHeader } from '@/components/common';
import {
  segmentTabsCountBadge,
  segmentTabsList,
  segmentTabsShell,
  segmentTabsTrigger,
} from '@/components/common/segment-tabs';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useFormatDate, useTranslation } from '@/i18n';
import { formatMoney } from '@/lib/number-format';
import {
  usePromoSmsCampaigns,
  usePromoSmsOverview,
  usePromoSmsTemplates,
  type PromoSmsCampaign,
} from '@/modules/promo-sms';
import { CAMPAIGN_TONE, SEND_ERRORS, useAudienceLabel } from './promo-sms-parts';
import { PromoSmsTemplatesTab } from './PromoSmsTemplatesTab';

/**
 * «SMS xabarnoma» — ikki bo'lim: TARQATMALAR (yuborilgan va rejadagi) va
 * MATNLAR (moderatsiya). Matn bir marta tasdiqlanadi, tarqatma faqat
 * tasdiqlangan matndan ochiladi — qoralama tarqatma yo'q.
 */
export function PromoSmsPage() {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const tab = params.get('tab') === 'texts' ? 'texts' : 'campaigns';
  const overview = usePromoSmsOverview();
  const campaigns = usePromoSmsCampaigns();
  const templates = usePromoSmsTemplates();
  const o = overview.data;
  const off = o?.available === false;
  const newButton = off ? undefined : (
    <Button asChild>
      <Link to="/promo-sms/new">
        <Plus className="size-4" />
        {t('smsCampaigns.new')}
      </Link>
    </Button>
  );

  return (
    <div className="space-y-4">
      <PageHeader
        title={t('smsCampaigns.pageTitle')}
        description={t('smsCampaigns.pageSubtitle')}
        icon={MessageSquareText}
        action={newButton}
      />

      {off ? <InfoCallout tone="warning">{t('smsCampaigns.off')}</InfoCallout> : null}

      <Tabs value={tab} onValueChange={(v) => setParams(v === 'texts' ? { tab: 'texts' } : {}, { replace: true })}>
        <div className={segmentTabsShell}>
          <TabsList className={segmentTabsList}>
            <TabsTrigger value="campaigns" className={segmentTabsTrigger}>
              {t('smsCampaigns.tabs.campaigns')}
              <span className={segmentTabsCountBadge}>{campaigns.data?.length ?? 0}</span>
            </TabsTrigger>
            <TabsTrigger value="texts" className={segmentTabsTrigger}>
              {t('smsCampaigns.tabs.texts')}
              <span className={segmentTabsCountBadge}>{templates.data?.length ?? 0}</span>
            </TabsTrigger>
          </TabsList>
        </div>
      </Tabs>

      {tab === 'texts' ? (
        <PromoSmsTemplatesTab />
      ) : (
        <>
          {o?.available ? (
            <Card>
              <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4 sm:p-5">
                <p className="text-sm">
                  {t('smsCampaigns.summary', { consented: o.consented, balance: formatMoney(o.balance) })}
                </p>
                <Button variant="outline" size="sm" asChild>
                  <Link to="/settings?tab=sms">{t('smsCampaigns.topup')}</Link>
                </Button>
              </CardContent>
            </Card>
          ) : null}
          {campaigns.isLoading ? (
            <LoadingState />
          ) : !campaigns.data?.length ? (
            <EmptyState
              title={t('smsCampaigns.empty')}
              description={t('smsCampaigns.emptyHint')}
              action={newButton}
            />
          ) : (
            <div className="space-y-3">
              {campaigns.data.map((c) => (
                <CampaignRow key={c.id} c={c} />
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}

function CampaignRow({ c }: { c: PromoSmsCampaign }) {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const audienceLabel = useAudienceLabel();
  const when = c.status === 'scheduled' ? c.sendAt : (c.startedAt ?? c.sendAt);
  const sentOrSending = c.status === 'sending' || c.status === 'sent';
  const errorKey =
    c.status === 'cancelled' && c.error
      ? (SEND_ERRORS as readonly string[]).includes(c.error)
        ? (c.error as (typeof SEND_ERRORS)[number])
        : 'other'
      : null;

  return (
    <Link
      to={`/promo-sms/${c.id}`}
      className="flex items-center gap-4 rounded-2xl bg-card p-3 shadow-[var(--shadow-card)] ring-1 ring-border/60 transition-shadow hover:shadow-(--shadow-float) sm:p-4"
    >
      <div className="min-w-0 flex-1 space-y-1">
        <p className="line-clamp-2 text-sm font-semibold">{c.text}</p>
        <p className="text-xs text-muted-foreground">
          {audienceLabel(c.audience)}
          {when ? ` · ${formatDateTime(when)}` : ''}
          {errorKey ? ` · ${t(`smsCampaigns.stopped.${errorKey}`)}` : ''}
        </p>
      </div>
      {sentOrSending ? (
        <div className="hidden shrink-0 gap-6 text-right sm:flex">
          <div>
            <p className="text-lg font-bold tabular-nums">{c.sent}</p>
            <p className="text-xs text-muted-foreground">{t('smsCampaigns.cols.sent')}</p>
          </div>
          <div>
            <p className="text-lg font-bold tabular-nums">{c.delivered}</p>
            <p className="text-xs text-muted-foreground">{t('smsCampaigns.cols.delivered')}</p>
          </div>
          <div>
            <p className="text-lg font-bold tabular-nums">{formatMoney(c.cost ?? c.reserved)}</p>
            <p className="text-xs text-muted-foreground">
              {c.cost != null ? t('smsCampaigns.cols.cost') : t('smsCampaigns.cols.reserved')}
            </p>
          </div>
        </div>
      ) : null}
      <Badge variant={CAMPAIGN_TONE[c.status]}>{t(`smsCampaigns.status.${c.status}`)}</Badge>
      <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden />
    </Link>
  );
}
