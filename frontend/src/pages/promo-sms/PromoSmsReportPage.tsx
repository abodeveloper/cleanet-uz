import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { CheckCheck, Clock, Hourglass, MessageSquareText, PhoneOff, Repeat, Send, UserCheck, Users, Wallet, X } from 'lucide-react';
import { ConfirmDialog, DetailSection, InfoCallout, LoadingState } from '@/components/common';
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
  usePromoMonthlyMax,
  usePromoSmsOverview,
  type PromoSmsCampaign,
} from '@/modules/promo-sms';
import { NotFoundPage } from '@/pages/NotFoundPage';
import { CampaignRecipients } from './CampaignRecipients';
import { CampaignStatusBadge, PromoSmsSubHeader, SEND_ERRORS, Stat, useAudienceLabel } from './promo-sms-parts';

/**
 * Backend `PROMO_SMS_SETTLE_AFTER_HOURS` — yakunning ENG KECHI. Hisobotlar
 * to'liq kelgan zahoti server yakunlaydi (`settleDue`).
 */
const SETTLE_AFTER_MS = 48 * 3600 * 1000;

const TIME = new Intl.DateTimeFormat('ru-RU', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Tashkent' });

/** Tarqatma natijasi — faqat o'qish; rejadagisida yagona amal «Bekor qilish». */
export function PromoSmsReportPage() {
  const { id } = useParams<{ id: string }>();
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const audienceLabel = useAudienceLabel();
  const { data: c, isLoading, isError } = usePromoSmsCampaign(id);
  const monthlyMax = usePromoMonthlyMax();
  const cancel = useCancelPromoCampaign();
  const [confirmCancel, setConfirmCancel] = useState(false);
  if (isLoading) return <LoadingState />;
  if (isError || !c) return <NotFoundPage />;

  const sentOrSending = c.status === 'sending' || c.status === 'sent';
  const deliveredPct = c.sent > 0 ? Math.min(100, Math.round((c.delivered / c.sent) * 100)) : 0;
  const settled = c.cost !== null;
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

  // Yakuniy narx hisobotlar kelgach aniqlanadi; rahbar «qachon?» deb so'rardi —
  // shuning uchun eng kechi sanasi.
  const settleAt = c.finishedAt ? new Date(new Date(c.finishedAt).getTime() + SETTLE_AFTER_MS) : null;
  const facts =
    c.status === 'scheduled'
      ? // Rejada: vaqt va kimga kartalarda — sarlavhada kim va qachon yaratgani.
        [c.createdByName ? t('smsCampaigns.report.createdBy', { name: c.createdByName }) : null, formatDateTime(c.createdAt)]
          .filter(Boolean)
          .join(' · ')
      : [when, audienceLabel(c.audience), c.createdByName].filter(Boolean).join(' · ');

  return (
    <div className="space-y-4 pb-10">
      <PromoSmsSubHeader
        title={c.status === 'scheduled' ? t('smsCampaigns.report.titleScheduled') : t('smsCampaigns.report.title')}
        adornment={<CampaignStatusBadge c={c} />}
        description={facts}
      />

      {c.status === 'scheduled' ? (
        <ScheduledCard c={c} busy={cancel.isPending} onCancel={() => setConfirmCancel(true)} />
      ) : (
      <Card>
        <CardContent className="space-y-4 p-4 sm:p-5">
          <p className="text-lg font-semibold leading-snug">{verdict}</p>
          {sentOrSending && c.sent > 0 ? (
            <div
              className="flex items-center gap-3"
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={deliveredPct}
            >
              <div className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
                <div className="h-full rounded-full bg-primary transition-[width]" style={{ width: `${deliveredPct}%` }} />
              </div>
              <span className="text-sm font-semibold tabular-nums text-primary">{deliveredPct}%</span>
            </div>
          ) : null}
          {errorKey ? (
            <InfoCallout tone={errorKey === 'by_owner' ? 'info' : 'warning'}>
              {t(`smsCampaigns.send.error.${errorKey}`, { max: monthlyMax })}
            </InfoCallout>
          ) : null}
          {sentOrSending ? (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <Stat icon={Send} label={t('smsCampaigns.report.stat.sent')} value={t('smsCampaigns.list.people', { count: c.sent })} />
              <Stat icon={CheckCheck} label={t('smsCampaigns.report.stat.delivered')} value={formatNumber(c.delivered)} accent />
              <Stat
                icon={PhoneOff}
                label={t('smsCampaigns.report.stat.failed')}
                value={formatNumber(c.failed)}
                warn={c.failed > 0}
                hint={t('smsCampaigns.report.stat.failedHint')}
              />
              {/* Sarf — raqamlar yonida, bitta so'z bilan (owner 2026-12-06: «Haqiqiy
                  narx · balansga qaytdi» qatori chalkashtirardi). Yakuniy narx
                  kelmaguncha «—»: ushlab turilgan pul sarf emas, u pastda alohida. */}
              <Stat
                icon={Wallet}
                label={t('smsCampaigns.report.stat.spent')}
                value={settled ? formatMoney(c.cost ?? 0) : '—'}
                hint={settled ? undefined : t('smsCampaigns.report.stat.spentPending')}
              />
            </div>
          ) : null}
          {/* Pul: yakuniy narx hali yo'q — ushlab turilgani alohida, e'tiborli. */}
          {sentOrSending && !settled && c.reserved > 0 ? (
            <div className="flex items-start gap-3 rounded-xl bg-amber-50 px-4 py-3 text-amber-900 dark:bg-amber-500/10 dark:text-amber-200">
              <Hourglass className="mt-0.5 size-5 shrink-0" aria-hidden />
              <div className="text-sm">
                <p className="font-semibold">{t('smsCampaigns.report.held', { sum: formatMoney(c.reserved) })}</p>
                <p>
                  {settleAt
                    ? t('smsCampaigns.report.heldWhen', { when: formatDateTime(settleAt.toISOString()) })
                    : t('smsCampaigns.report.heldLater')}
                </p>
              </div>
            </div>
          ) : null}
          <NotSent c={c} />
          {c.promo && sentOrSending ? <PromoResult promo={c.promo} /> : null}
        </CardContent>
      </Card>
      )}

      {/* Karta sarlavhalari — `DetailSection` (belgi, nom, bir qator izoh), sahifada bir xil. */}
      <DetailSection
        icon={MessageSquareText}
        title={t('smsCampaigns.textLabel')}
        description={t(c.status === 'scheduled' ? 'smsCampaigns.report.textHintScheduled' : 'smsCampaigns.report.textHint')}
      >
        {/* SMS pufakchasi — «Matnlar» va yangi jo'natma sahifasi bilan bir xil. */}
        <p className="whitespace-normal break-words rounded-2xl rounded-tl-md bg-muted/60 px-3.5 py-2.5 text-sm leading-relaxed">
          <SmsText full={c.full ?? c.text} text={c.text} />
        </p>
      </DetailSection>

      {sentOrSending ? <CampaignRecipients id={c.id} live={c.status === 'sending' || !settled} /> : null}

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

/** «Cleanet: …» — korxona nomi so'nik, matnning o'zi ko'zga tashlansin. */
/**
 * Boshiga qo'yilgan korxona nomi xira. Nom matn ichida bo'lsa boshida hech
 * narsa yo'q — shuning uchun «birinchi ': '» emas, `full` ning `text` dan
 * oldingi qismi (aks holda «Buyurtma uchun:» xira bo'lardi).
 */
function SmsText({ full, text }: { full: string; text?: string | null }) {
  const body = text?.replace(/\s+/g, ' ').trim() ?? '';
  const cut = body && full !== body && full.endsWith(body) ? full.length - body.length - 2 : -1;
  if (cut <= 0 || full.slice(cut, cut + 2) !== ': ') return <>{full}</>;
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
/**
 * Rejadagi jo'natma — natija sahifasi bilan bir tuzilishda (owner 2026-12-06,
 * maket): xulosa («… da ketadi», qancha qoldi), to'rt karta (vaqt, kimga,
 * oluvchilar, taxminiy narx + balans yetadimi), bitta izoh. Son va narx —
 * HOZIRGI tanlovdan; aniq son yuborish paytida.
 */
function ScheduledCard({ c, busy, onCancel }: { c: PromoSmsCampaign; busy: boolean; onCancel: () => void }) {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const audienceLabel = useAudienceLabel();
  const parts = c.full ? promoSmsParts(c.full) : 1;
  const preview = usePromoAudiencePreview(c.audience, parts);
  const overview = usePromoSmsOverview();
  const sendAt = c.sendAt ? new Date(c.sendAt) : null;
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, []);
  const left = (() => {
    if (!sendAt) return null;
    const min = Math.round((sendAt.getTime() - now) / 60_000);
    if (min <= 0) return t('smsCampaigns.report.leftNow');
    if (min < 60) return t('smsCampaigns.report.leftMinutes', { count: min });
    const h = Math.round(min / 60);
    if (h < 24) return t('smsCampaigns.report.leftHours', { count: h });
    return t('smsCampaigns.report.leftDays', { count: Math.round(h / 24) });
  })();
  const estimate = preview.data?.estimate;
  const funds = overview.data ? (overview.data.spendable ?? overview.data.balance) : undefined;
  const enough = estimate != null && funds != null ? funds >= estimate : null;
  const whenFull = sendAt ? formatDateTime(sendAt.toISOString()) : '—';
  const cut = whenFull.lastIndexOf(' ');

  return (
    <Card>
      <CardContent className="space-y-4 p-4 sm:p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="text-lg font-semibold leading-snug">{t('smsCampaigns.report.goesAt', { when: whenFull })}</p>
            {left ? <p className="text-sm text-muted-foreground">{left}</p> : null}
          </div>
          <Button
            variant="outline"
            className="border-destructive/30 text-destructive hover:bg-destructive/10 hover:text-destructive"
            disabled={busy}
            onClick={onCancel}
          >
            <X className="size-4" />
            {t('smsCampaigns.send.cancel')}
          </Button>
        </div>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Stat
            icon={Clock}
            label={t('smsCampaigns.report.stat.sendAt')}
            value={cut > 0 ? whenFull.slice(cut + 1) : whenFull}
            hint={cut > 0 ? whenFull.slice(0, cut).replace(/,$/, '').toLowerCase() : undefined}
          />
          <Stat icon={Users} label={t('smsCampaigns.audienceLabel')} value={audienceLabel(c.audience)} />
          <Stat
            icon={UserCheck}
            label={t('smsCampaigns.report.stat.recipients')}
            value={preview.data ? `≈ ${t('smsCampaigns.list.people', { count: preview.data.recipients })}` : '—'}
            hint={t('smsCampaigns.report.stat.recipientsHint')}
          />
          <Stat
            icon={Wallet}
            label={t('smsCampaigns.report.stat.estimate')}
            value={estimate != null ? `≈ ${formatMoney(estimate)}` : '—'}
            hint={
              enough == null
                ? undefined
                : enough
                  ? t('smsCampaigns.report.stat.fundsOk')
                  : t('smsCampaigns.report.stat.fundsShort')
            }
            hintClassName={enough == null ? undefined : enough ? 'font-medium text-primary' : 'font-medium text-destructive'}
          />
        </div>
        <InfoCallout tone="info">{t('smsCampaigns.report.scheduledNote')}</InfoCallout>
      </CardContent>
    </Card>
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
