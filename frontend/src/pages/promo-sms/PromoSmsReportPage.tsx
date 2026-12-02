import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Clock, MessageSquareText, Repeat, UserRound, Users, type LucideIcon } from 'lucide-react';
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
  const deliveredPct = c.sent > 0 ? Math.min(100, Math.round((c.delivered / c.sent) * 100)) : 0;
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
          <p className="text-lg font-semibold leading-snug">{verdict}</p>
          {/* Yetkazilgan ulushi — raqamlardan oldin bir qarashda o'qiladi. */}
          {c.status === 'sent' && c.sent > 0 ? (
            <div className="flex items-center gap-3">
              <div className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
                <div className="h-full rounded-full bg-primary" style={{ width: `${deliveredPct}%` }} />
              </div>
              <span className="text-sm font-semibold tabular-nums text-primary">{deliveredPct}%</span>
            </div>
          ) : null}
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
              <Stat label={t('smsCampaigns.send.sentLabel')} value={formatNumber(c.sent)} />
              <Stat label={t('smsCampaigns.send.delivered')} value={formatNumber(c.delivered)} accent />
              <Stat label={t('smsCampaigns.send.failed')} value={formatNumber(c.failed)} warn={c.failed > 0} />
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
          {c.promo && sentOrSending ? <PromoResult promo={c.promo} /> : null}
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
        <CardContent className="space-y-4 p-4 sm:p-5">
          {/* SMS pufakchasi — «Matnlar» va yangi jo'natma sahifasi bilan bir xil. */}
          <div className="space-y-1.5">
            <p className="text-xs font-medium text-muted-foreground">{t('smsCampaigns.textLabel')}</p>
            <p className="max-w-2xl whitespace-normal break-words rounded-2xl rounded-tl-md bg-muted/60 px-3.5 py-2.5 text-sm leading-relaxed">
              <SmsText full={c.full ?? c.text} />
            </p>
          </div>
          <dl className="grid gap-3 border-t border-border/70 pt-4 text-sm sm:grid-cols-3">
            <Fact icon={Users} label={t('smsCampaigns.audienceLabel')} value={audienceLabel(c.audience)} />
            <Fact icon={Clock} label={t('smsCampaigns.steps.when')} value={when} />
            {c.createdByName ? (
              <Fact icon={UserRound} label={t('smsCampaigns.report.author')} value={c.createdByName} />
            ) : null}
          </dl>
        </CardContent>
      </Card>

      {c.templateId && c.status !== 'scheduled' ? (
        <Button variant="outline" asChild>
          <Link to={`/promo-sms/new?template=${c.templateId}`}>
            <Repeat className="size-4" />
            {t('smsCampaigns.report.again')}
          </Link>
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

/** Tafsilot: belgi, nom va qiymat — ustun bo'lib (telefonda ustma-ust). */
function Fact({ icon: Icon, label, value }: { icon: LucideIcon; label: string; value: string }) {
  return (
    <div className="flex items-start gap-2.5">
      <Icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
      <div className="min-w-0">
        <dt className="text-xs text-muted-foreground">{label}</dt>
        <dd className="mt-0.5 font-medium">{value}</dd>
      </div>
    </div>
  );
}

/** «Cleanet: …» — korxona nomi so'nik, matnning o'zi ko'zga tashlansin. */
function SmsText({ full }: { full: string }) {
  const cut = full.indexOf(': ');
  if (cut <= 0) return <>{full}</>;
  return (
    <>
      <span className="font-medium text-muted-foreground">{full.slice(0, cut)}: </span>
      {full.slice(cut + 2)}
    </>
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
    <div className="space-y-2.5 rounded-xl border border-border/70 p-3.5 text-sm">
      {total ? (
        <>
          <p className="font-medium">{t('smsCampaigns.report.notSentTitle', { count: total })}</p>
          <ul className="space-y-1.5 text-muted-foreground">
            {reasons.map((r) => (
              <li key={r.key} className="flex items-start gap-2">
                <span className="mt-[7px] size-1.5 shrink-0 rounded-full bg-muted-foreground/50" aria-hidden />
                <span>{t(`smsCampaigns.report.reason.${r.key}`, { count: r.count })}</span>
              </li>
            ))}
          </ul>
        </>
      ) : null}
      {unknown ? (
        <p className={total ? 'border-t border-border/70 pt-2.5 text-muted-foreground' : 'text-muted-foreground'}>
          {t('smsCampaigns.send.unknown', { count: unknown })}
        </p>
      ) : null}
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

/**
 * Matndagi kod bo'yicha natija. «SMS olib keldi» DEMAYDI — faqat ketma-ketlik:
 * SMS olgan, keyin kodni ishlatgan. SMS'siz ham kelarmidi — bilib bo'lmaydi.
 */
function PromoResult({ promo }: { promo: NonNullable<PromoSmsCampaign['promo']> }) {
  const { t } = useTranslation();
  const code = promo.code ?? promo.name;
  return (
    <div className="space-y-1 border-t border-border pt-4">
      <p className="font-semibold">
        {promo.customers
          ? t('smsCampaigns.report.promoVerdict', { count: promo.customers, code })
          : t('smsCampaigns.report.promoNone', { code })}
      </p>
      <p className="text-sm text-muted-foreground">
        {t('smsCampaigns.report.promoFacts', {
          days: promo.days,
          orders: promo.orders,
          revenue: formatMoney(promo.revenue),
        })}
      </p>
      <p className="text-xs text-muted-foreground">{t('smsCampaigns.report.promoNote')}</p>
    </div>
  );
}
