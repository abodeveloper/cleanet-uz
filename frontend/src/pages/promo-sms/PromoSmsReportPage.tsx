import { Link, useParams } from 'react-router-dom';
import { MessageSquareText } from 'lucide-react';
import { DetailHeader, InfoCallout, LoadingState } from '@/components/common';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { useFormatDate, useTranslation } from '@/i18n';
import { formatMoney } from '@/lib/number-format';
import { useCancelPromoCampaign, usePromoSmsCampaign } from '@/modules/promo-sms';
import { NotFoundPage } from '@/pages/NotFoundPage';
import { CAMPAIGN_TONE, SEND_ERRORS, Stat, useAudienceLabel } from './promo-sms-parts';

/** Tarqatma natijasi — faqat o'qish; rejadagisida yagona amal «Bekor qilish». */
export function PromoSmsReportPage() {
  const { id } = useParams<{ id: string }>();
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const audienceLabel = useAudienceLabel();
  const { data: c, isLoading, isError } = usePromoSmsCampaign(id);
  const cancel = useCancelPromoCampaign();
  if (isLoading) return <LoadingState />;
  if (isError || !c) return <NotFoundPage />;

  const sentOrSending = c.status === 'sending' || c.status === 'sent';
  const settled = c.cost !== null;
  const refunded = settled ? Math.max(0, c.reserved - (c.cost ?? 0)) : 0;
  const errorKey =
    c.status === 'cancelled' && c.error
      ? (SEND_ERRORS as readonly string[]).includes(c.error)
        ? (c.error as (typeof SEND_ERRORS)[number])
        : 'other'
      : null;
  const verdict =
    c.status === 'sent'
      ? t('smsCampaigns.report.verdictSent', { sent: c.sent, delivered: c.delivered })
      : c.status === 'sending'
        ? t('smsCampaigns.report.verdictSending', { sent: c.sent, total: c.total })
        : c.status === 'scheduled'
          ? t('smsCampaigns.report.verdictScheduled', { when: c.sendAt ? formatDateTime(c.sendAt) : '' })
          : t('smsCampaigns.report.verdictCancelled');

  return (
    <div className="mx-auto max-w-4xl space-y-5 pb-10">
      <DetailHeader
        back={{ to: '/promo-sms', label: t('smsCampaigns.back') }}
        title={t('smsCampaigns.report.title')}
        icon={MessageSquareText}
        badges={<Badge variant={CAMPAIGN_TONE[c.status]}>{t(`smsCampaigns.status.${c.status}`)}</Badge>}
      />

      <Card>
        <CardContent className="space-y-4 p-4 sm:p-5">
          <p className="text-lg font-semibold">{verdict}</p>
          {errorKey ? (
            <InfoCallout tone={errorKey === 'by_owner' ? 'info' : 'warning'}>
              {t(`smsCampaigns.send.error.${errorKey}`)}
            </InfoCallout>
          ) : null}
          {sentOrSending ? (
            <div className="grid gap-3 sm:grid-cols-4">
              <Stat label={t('smsCampaigns.send.sentLabel')} value={String(c.sent)} />
              <Stat label={t('smsCampaigns.send.delivered')} value={String(c.delivered)} />
              <Stat label={t('smsCampaigns.send.failed')} value={String(c.failed)} warn={c.failed > 0} />
              <Stat
                label={settled ? t('smsCampaigns.send.cost') : t('smsCampaigns.send.reserved')}
                value={formatMoney((settled ? c.cost : c.reserved) ?? 0)}
                hint={
                  settled
                    ? refunded > 0
                      ? t('smsCampaigns.report.refunded', { reserved: formatMoney(c.reserved), back: formatMoney(refunded) })
                      : undefined
                    : t('smsCampaigns.send.reservedHint')
                }
              />
            </div>
          ) : null}
          {c.skipped > 0 ? (
            <p className="text-xs text-muted-foreground">{t('smsCampaigns.send.skipped', { count: c.skipped })}</p>
          ) : null}
          {c.rejected ? (
            <p className="text-xs text-destructive">{t('smsCampaigns.send.rejected', { count: c.rejected })}</p>
          ) : null}
          {c.expired ? (
            <p className="text-xs text-muted-foreground">{t('smsCampaigns.send.expired', { count: c.expired })}</p>
          ) : null}
          {c.unknown ? (
            <p className="text-xs text-muted-foreground">{t('smsCampaigns.send.unknown', { count: c.unknown })}</p>
          ) : null}
          {c.status === 'scheduled' ? (
            <div className="space-y-2">
              <p className="text-sm text-muted-foreground">{t('smsCampaigns.send.scheduledHint')}</p>
              <Button variant="outline" disabled={cancel.isPending} onClick={() => cancel.mutate(c.id)}>
                {t('smsCampaigns.send.cancel')}
              </Button>
            </div>
          ) : null}
        </CardContent>
      </Card>

      <Card>
        <CardContent className="grid gap-x-6 gap-y-3 p-4 text-sm sm:grid-cols-[10rem_minmax(0,1fr)] sm:p-5">
          <span className="text-muted-foreground">{t('smsCampaigns.textLabel')}</span>
          <span className="break-words">{c.full ?? c.text}</span>
          <span className="text-muted-foreground">{t('smsCampaigns.audienceLabel')}</span>
          <span>{audienceLabel(c.audience)}</span>
          <span className="text-muted-foreground">{t('smsCampaigns.steps.when')}</span>
          <span>
            {c.startedAt
              ? `${formatDateTime(c.startedAt)}${c.finishedAt ? ` — ${formatDateTime(c.finishedAt)}` : ''}`
              : c.sendAt
                ? formatDateTime(c.sendAt)
                : '—'}
          </span>
          {c.createdByName ? (
            <>
              <span className="text-muted-foreground">{t('smsCampaigns.report.author')}</span>
              <span>{c.createdByName}</span>
            </>
          ) : null}
        </CardContent>
      </Card>

      {c.templateId && c.status !== 'scheduled' ? (
        <Button variant="outline" asChild>
          <Link to={`/promo-sms/new?template=${c.templateId}`}>{t('smsCampaigns.report.again')}</Link>
        </Button>
      ) : null}
    </div>
  );
}
