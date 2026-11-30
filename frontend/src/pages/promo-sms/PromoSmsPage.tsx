import { useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ChevronRight, MessageSquareText, Plus, Send, UserCheck, Wallet } from 'lucide-react';
import { EmptyState, InfoCallout, LoadingState, PageHeader } from '@/components/common';
import {
  segmentTabsCountBadge,
  segmentTabsList,
  segmentTabsShell,
  segmentTabsTrigger,
} from '@/components/common/segment-tabs';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { MetricCard } from '@/pages/dashboard/_components';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useFormatDate, useTranslation } from '@/i18n';
import { formatMoney, formatNumber } from '@/lib/number-format';
import { tashkentDateKey } from '@/modules/announcements';
import {
  usePromoSmsCampaigns,
  usePromoSmsOverview,
  usePromoSmsTemplates,
  type PromoSmsCampaign,
} from '@/modules/promo-sms';
import { CAMPAIGN_TONE, SEND_ERRORS, useAudienceLabel } from './promo-sms-parts';
import { PromoSmsRulesTab } from './PromoSmsRulesTab';
import { PromoSmsTemplatesTab } from './PromoSmsTemplatesTab';

/**
 * «SMS xabarnoma» — ikki bo'lim: TARQATMALAR (yuborilgan va rejadagi) va
 * MATNLAR (moderatsiya). Matn bir marta tasdiqlanadi, tarqatma faqat
 * tasdiqlangan matndan ochiladi — qoralama tarqatma yo'q.
 */
export function PromoSmsPage() {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const raw = params.get('tab');
  const tab = raw === 'texts' || raw === 'rules' ? raw : 'campaigns';
  const overview = usePromoSmsOverview();
  const campaigns = usePromoSmsCampaigns();
  const templates = usePromoSmsTemplates();
  const o = overview.data;
  const off = o?.available === false;
  // Shu oy (Toshkent) YETKAZILGAN SMS — ro'yxatdagi tarqatmalardan. «Ketdi»
  // emas: karta «yetkazildi» deydi, ketgan-u yetmaganlar va noma'lumlar kirmaydi.
  const [monthKey] = useState(() => tashkentDateKey(new Date()).slice(0, 7));
  const deliveredThisMonth = (campaigns.data ?? [])
    .filter((c) => c.startedAt && tashkentDateKey(c.startedAt).slice(0, 7) === monthKey)
    .reduce((sum, c) => sum + c.delivered, 0);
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

      <Tabs value={tab} onValueChange={(v) => setParams(v === 'campaigns' ? {} : { tab: v }, { replace: true })}>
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
            <TabsTrigger value="rules" className={segmentTabsTrigger}>
              {t('smsCampaigns.tabs.rules')}
              {/* Qabul qilinmagan — jo'natma ochilmaydi; nuqta e'tibor tortsin. */}
              {o?.rulesAccepted === false ? <span className="size-1.5 rounded-full bg-amber-500" aria-hidden /> : null}
            </TabsTrigger>
          </TabsList>
        </div>
      </Tabs>

      {tab === 'rules' ? (
        <PromoSmsRulesTab />
      ) : tab === 'texts' ? (
        <PromoSmsTemplatesTab />
      ) : (
        <>
          {o?.available ? (
            <div className="grid gap-3 sm:grid-cols-3">
              <MetricCard
                label={t('smsCampaigns.metrics.consented')}
                value={formatNumber(o.consented)}
                icon={UserCheck}
                sub={t('smsCampaigns.metrics.consentedHint')}
              />
              <MetricCard
                label={t('smsCampaigns.metrics.balance')}
                value={formatMoney(o.balance)}
                icon={Wallet}
                sub={
                  <Link to="/settings?tab=sms" className="font-medium text-primary hover:underline">
                    {t('smsCampaigns.topup')}
                  </Link>
                }
              />
              <MetricCard
                label={t('smsCampaigns.metrics.month')}
                value={formatNumber(deliveredThisMonth)}
                icon={Send}
                sub={t('smsCampaigns.metrics.monthHint')}
              />
            </div>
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
            <Card className="overflow-hidden">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>{t('smsCampaigns.textLabel')}</TableHead>
                    <TableHead className="w-56">{t('smsCampaigns.audienceLabel')}</TableHead>
                    <TableHead className="w-36">{t('smsCampaigns.templates.col.date')}</TableHead>
                    <TableHead className="w-28 text-right">{t('smsCampaigns.cols.result')}</TableHead>
                    <TableHead className="w-28 text-right">{t('smsCampaigns.cols.price')}</TableHead>
                    <TableHead className="w-32">{t('smsCampaigns.templates.col.status')}</TableHead>
                    <TableHead className="w-8" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {campaigns.data.map((c) => (
                    <CampaignRow key={c.id} c={c} />
                  ))}
                </TableBody>
              </Table>
            </Card>
          )}
        </>
      )}
    </div>
  );
}

function CampaignRow({ c }: { c: PromoSmsCampaign }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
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
    <TableRow className="cursor-pointer align-top" onClick={() => navigate(`/promo-sms/${c.id}`)}>
      <TableCell>
        <Link to={`/promo-sms/${c.id}`} className="line-clamp-2 whitespace-normal text-sm font-medium hover:underline">
          {c.text}
        </Link>
      </TableCell>
      <TableCell className="whitespace-normal text-sm text-muted-foreground">{audienceLabel(c.audience)}</TableCell>
      <TableCell className="text-sm text-muted-foreground">{when ? formatDateTime(when) : '—'}</TableCell>
      <TableCell className="text-right text-sm tabular-nums">
        {sentOrSending ? (
          <>
            <span className="font-medium">{c.delivered}</span>
            <span className="text-muted-foreground"> / {c.sent}</span>
          </>
        ) : (
          <span className="text-muted-foreground">—</span>
        )}
      </TableCell>
      <TableCell className="text-right text-sm tabular-nums">
        {c.cost != null ? formatMoney(c.cost) : c.reserved > 0 ? (
          <span className="text-muted-foreground">~{formatMoney(c.reserved)}</span>
        ) : (
          <span className="text-muted-foreground">—</span>
        )}
      </TableCell>
      <TableCell>
        <Badge variant={CAMPAIGN_TONE[c.status]}>{t(`smsCampaigns.status.${c.status}`)}</Badge>
        {errorKey ? (
          <p className="mt-1 whitespace-normal text-xs text-muted-foreground">{t(`smsCampaigns.stopped.${errorKey}`)}</p>
        ) : null}
      </TableCell>
      <TableCell>
        <ChevronRight className="size-4 text-muted-foreground" aria-hidden />
      </TableCell>
    </TableRow>
  );
}
