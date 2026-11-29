import { Link } from 'react-router-dom';
import { ChevronRight, MessageSquareText, Plus } from 'lucide-react';
import { EmptyState, InfoCallout, LoadingState, PageHeader } from '@/components/common';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { useFormatDate, useTranslation } from '@/i18n';
import { formatMoney } from '@/lib/number-format';
import {
  promoSmsStatusKey,
  usePromoSmsList,
  usePromoSmsOverview,
  type PromoAudience,
  type PromoSmsListItem,
} from '@/modules/promo-sms';

/** «SMS xabarnoma» — reklama SMS tarqatmalari (faqat rahbar, e'lonlardan alohida). */
export function PromoSmsPage() {
  const { t } = useTranslation();
  const overview = usePromoSmsOverview();
  const { data, isLoading } = usePromoSmsList();
  const items = data ?? [];
  const o = overview.data;
  const newButton = (
    <Button asChild disabled={o ? !o.available : false}>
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
        action={o?.available === false ? undefined : newButton}
      />

      {o && !o.available ? <InfoCallout tone="warning">{t('smsCampaigns.off')}</InfoCallout> : null}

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

      {isLoading ? (
        <LoadingState />
      ) : items.length === 0 ? (
        <EmptyState
          title={t('smsCampaigns.empty')}
          description={t('smsCampaigns.emptyHint')}
          action={o?.available === false ? undefined : newButton}
        />
      ) : (
        <div className="space-y-3">
          {items.map((c) => (
            <CampaignRow key={c.id} c={c} />
          ))}
        </div>
      )}
    </div>
  );
}

const STATUS_TONE: Record<string, 'muted' | 'warning' | 'success' | 'danger' | 'info'> = {
  draft: 'muted',
  moderation: 'warning',
  approved: 'success',
  rejected: 'danger',
  scheduled: 'info',
  sending: 'info',
  sent: 'success',
  cancelled: 'muted',
};

export function useAudienceLabel() {
  const { t } = useTranslation();
  return (a: PromoAudience) =>
    a.kind === 'inactive'
      ? t('smsCampaigns.inactiveLine', { days: a.days ?? 60 })
      : t(`smsCampaigns.audience.${a.kind}`);
}

function CampaignRow({ c }: { c: PromoSmsListItem }) {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const audienceLabel = useAudienceLabel();
  const key = promoSmsStatusKey(c);
  const when = c.status === 'scheduled' ? c.sendAt : (c.finishedAt ?? c.createdAt);
  const sentLine = c.status === 'sending' || c.status === 'sent';

  return (
    <Link
      to={`/promo-sms/${c.id}`}
      className="flex items-center gap-4 rounded-2xl bg-card p-3 shadow-[var(--shadow-card)] ring-1 ring-border/60 transition-shadow hover:shadow-(--shadow-float) sm:p-4"
    >
      <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-muted text-muted-foreground">
        <MessageSquareText className="size-5" />
      </span>
      <div className="min-w-0 flex-1 space-y-1">
        <p className="line-clamp-2 text-sm font-medium">{c.text || t('smsCampaigns.status.draft')}</p>
        <p className="text-xs text-muted-foreground">
          {audienceLabel(c.audience)}
          {when ? ` · ${formatDateTime(when)}` : ''}
          {sentLine ? ` · ${t('smsCampaigns.rowSent', { sent: c.sent, delivered: c.delivered })}` : ''}
          {c.cost != null ? ` · ${formatMoney(c.cost)}` : ''}
        </p>
      </div>
      <Badge variant={STATUS_TONE[key] ?? 'muted'}>{t(`smsCampaigns.status.${key}`)}</Badge>
      <ChevronRight className="size-5 shrink-0 text-muted-foreground" aria-hidden />
    </Link>
  );
}
