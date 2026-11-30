import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { MessageSquareText } from 'lucide-react';
import { ConfirmDialog, DetailHeader, InfoCallout, LoadingState } from '@/components/common';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { useFormatDate, useTranslation } from '@/i18n';
import { formatMoney, formatNumber } from '@/lib/number-format';
import { tashkentDateKey } from '@/modules/announcements';
import {
  promoSmsParts,
  useCancelPromoCampaign,
  usePromoAudiencePreview,
  usePromoSmsCampaign,
  type PromoSmsCampaign,
} from '@/modules/promo-sms';
import { NotFoundPage } from '@/pages/NotFoundPage';
import { CAMPAIGN_TONE, SEND_ERRORS, Stat, useAudienceLabel } from './promo-sms-parts';

const TIME = new Intl.DateTimeFormat('ru-RU', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Tashkent' });

/** Tarqatma natijasi — faqat o'qish; rejadagisida yagona amal «Bekor qilish». */
export function PromoSmsReportPage() {
  const { id } = useParams<{ id: string }>();
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const audienceLabel = useAudienceLabel();
  const { data: c, isLoading, isError } = usePromoSmsCampaign(id);
  const cancel = useCancelPromoCampaign();
  const [confirmCancel, setConfirmCancel] = useState(false);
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

  // «Qachon»: bir kunda — «27 noyabr, 17:47 — 17:51», bir daqiqada — bitta vaqt.
  const when = (() => {
    if (!c.startedAt) return c.sendAt ? formatDateTime(c.sendAt) : '—';
    const start = formatDateTime(c.startedAt);
    if (!c.finishedAt) return start;
    const ms = new Date(c.finishedAt).getTime() - new Date(c.startedAt).getTime();
    if (ms < 60_000) return start;
    const end =
      tashkentDateKey(c.finishedAt) === tashkentDateKey(c.startedAt)
        ? TIME.format(new Date(c.finishedAt))
        : formatDateTime(c.finishedAt);
    return `${start} — ${end}`;
  })();

  return (
    <div className="mx-auto max-w-4xl space-y-5 pb-10">
      <DetailHeader
        back={{ to: '/promo-sms', label: t('smsCampaigns.back') }}
        title={c.status === 'scheduled' ? t('smsCampaigns.report.titleScheduled') : t('smsCampaigns.report.title')}
        icon={MessageSquareText}
        badges={<Badge variant={CAMPAIGN_TONE[c.status]}>{t(`smsCampaigns.status.${c.status}`)}</Badge>}
      />

      <Card>
        <CardContent className="space-y-4 p-4 sm:p-5">
          <p className="text-lg font-semibold">{verdict}</p>
          {c.status === 'sending' && c.total > 0 ? (
            <div
              className="h-2 overflow-hidden rounded-full bg-muted"
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={c.total}
              aria-valuenow={c.sent}
            >
              <div className="h-full rounded-full bg-primary transition-[width]" style={{ width: `${Math.min(100, (c.sent / c.total) * 100)}%` }} />
            </div>
          ) : null}
          {errorKey ? (
            <InfoCallout tone={errorKey === 'by_owner' ? 'info' : 'warning'}>
              {t(`smsCampaigns.send.error.${errorKey}`)}
            </InfoCallout>
          ) : null}
          {sentOrSending ? (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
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
          <NotSent c={c} />
          {c.status === 'scheduled' ? (
            <div className="space-y-3">
              <ScheduledEstimate c={c} />
              <p className="text-sm text-muted-foreground">{t('smsCampaigns.send.scheduledHint')}</p>
              <Button variant="outline" disabled={cancel.isPending} onClick={() => setConfirmCancel(true)}>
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
          <span>{when}</span>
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

      <ConfirmDialog
        open={confirmCancel}
        onOpenChange={setConfirmCancel}
        title={t('smsCampaigns.report.cancelTitle')}
        description={t('smsCampaigns.report.cancelText')}
        confirmLabel={t('smsCampaigns.send.cancel')}
        dismissLabel={t('smsCampaigns.report.cancelKeep')}
        isLoading={cancel.isPending}
        onConfirm={() => cancel.mutate(c.id, { onSettled: () => setConfirmCancel(false) })}
      />
    </div>
  );
}

/**
 * Ketmaganlar — bitta blokda, sababi bilan. Oldin har sabab alohida qatorda
 * sochilib turardi va «Ketdi/Yetdi» bilan qanday bog'lanishi ko'rinmasdi.
 * «Noma'lum» bu yerga kirmaydi: ular ketgan bo'lishi mumkin («Ketdi» ichida).
 */
function NotSent({ c }: { c: PromoSmsCampaign }) {
  const { t } = useTranslation();
  const reasons = [
    { key: 'skipped', count: c.skipped },
    { key: 'rejected', count: c.rejected ?? 0 },
    { key: 'expired', count: c.expired ?? 0 },
  ].filter((r) => r.count > 0);
  const total = reasons.reduce((s, r) => s + r.count, 0);
  const unknown = c.unknown ?? 0;
  if (!total && !unknown) return null;
  return (
    <div className="space-y-2 rounded-xl border border-border p-3.5 text-sm">
      {total ? (
        <>
          <p className="font-medium">{t('smsCampaigns.report.notSentTitle', { count: total })}</p>
          <ul className="list-disc space-y-1 pl-5 text-muted-foreground">
            {reasons.map((r) => (
              <li key={r.key}>{t(`smsCampaigns.report.reason.${r.key}`, { count: r.count })}</li>
            ))}
          </ul>
        </>
      ) : null}
      {unknown ? <p className="text-muted-foreground">{t('smsCampaigns.send.unknown', { count: unknown })}</p> : null}
    </div>
  );
}

/** Rejadagisi: hozirgi tanlov bo'yicha kimga va qancha — yuborish paytida aniqlanadi. */
function ScheduledEstimate({ c }: { c: PromoSmsCampaign }) {
  const { t } = useTranslation();
  const parts = c.full ? promoSmsParts(c.full) : 1;
  const preview = usePromoAudiencePreview(c.audience, parts);
  if (!preview.data) return null;
  return (
    <p className="text-sm">
      {t('smsCampaigns.report.scheduledEstimate', {
        n: formatNumber(preview.data.recipients),
        sum: formatMoney(preview.data.estimate),
      })}
    </p>
  );
}
