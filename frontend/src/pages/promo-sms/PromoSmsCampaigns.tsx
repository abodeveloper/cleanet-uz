import { Link } from 'react-router-dom';
import { CalendarClock, ChevronRight, Loader, ShoppingBag } from 'lucide-react';
import { Card } from '@/components/ui/card';
import { useFormatDate, useTranslation } from '@/i18n';
import { formatMoney, formatNumber } from '@/lib/number-format';
import { cn } from '@/lib/utils';
import type { PromoSmsCampaign } from '@/modules/promo-sms';
import { CampaignStatusBadge, useAudienceLabel } from './promo-sms-parts';
import { campaignOutcome, campaignProgress, splitCampaigns } from './promo-sms-list';

const B = 'smsCampaigns.board';

/**
 * Ustunlar KARTA eniga qarab (container query): yon menyu yoki AI paneli joyni
 * olsa ham matn siqilmaydi, qator telefondagidek yig'iladi.
 */
const COLS =
  '@4xl:grid @4xl:grid-cols-[minmax(0,1fr)_9rem_10rem_15rem_7.5rem_1rem] @4xl:items-center @4xl:gap-6';

/**
 * Jo'natmalar (rahbar tanlagan A variant, 2026-12-23): ketayotgan va rejadagilar
 * tepada alohida kartada, tugaganlari natijasi bilan jadvalda. Ilgari hammasi
 * bitta jadvalda edi — ketayotgani eskilari orasida yo'qolar, ustunlarning yarmi
 * «—» bo'lardi. Rejected: har jo'natma SMS kartasi (solishtirib bo'lmaydi) va
 * sana bilan guruh matn ostida bitta qatorda (2026-12-06 da ham rad etilgan).
 */
export function PromoSmsCampaigns({ campaigns }: { campaigns: PromoSmsCampaign[] }) {
  const { t } = useTranslation();
  const { active, past } = splitCampaigns(campaigns);
  return (
    <div className="space-y-6 pt-2">
      {active.length ? (
        <section className="space-y-3" aria-labelledby="promo-now">
          <h2 id="promo-now" className="px-1 text-sm font-semibold">{t(`${B}.now`)}</h2>
          <div className={cn('grid gap-4', active.length > 1 && 'lg:grid-cols-2')}>
            {active.map((c) => (
              <ActiveCampaign key={c.id} c={c} />
            ))}
          </div>
        </section>
      ) : null}
      {past.length ? (
        <section className="space-y-3" aria-labelledby="promo-past">
          <h2 id="promo-past" className="px-1 text-sm font-semibold">{t(`${B}.past`)}</h2>
          <Card className="@container gap-0 overflow-hidden py-0">
            <div
              aria-hidden
              className={cn('hidden border-b bg-muted/40 px-5 py-3 text-xs font-medium text-muted-foreground', COLS)}
            >
              <span>{t('smsCampaigns.textLabel')}</span>
              <span>{t('smsCampaigns.cols.when')}</span>
              <span>{t('smsCampaigns.cols.audience')}</span>
              <span>{t('smsCampaigns.cols.result')}</span>
              <span className="text-right">{t('smsCampaigns.cols.price')}</span>
            </div>
            <ul className="divide-y divide-border/70">
              {past.map((c) => (
                <PastCampaign key={c.id} c={c} />
              ))}
            </ul>
          </Card>
        </section>
      ) : null}
    </div>
  );
}

function ActiveCampaign({ c }: { c: PromoSmsCampaign }) {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const audience = useAudienceLabel()(c.audience);
  const sending = c.status === 'sending';
  const Icon = sending ? Loader : CalendarClock;
  const title = sending
    ? t(`${B}.sending`)
    : c.sendAt
      ? t(`${B}.scheduledAt`, { when: formatDateTime(c.sendAt) })
      : t(`${B}.scheduledSoon`);
  const progress = campaignProgress(c);
  return (
    <Link
      to={`/promo-sms/${c.id}`}
      className="group block rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <Card className="flex h-full flex-col gap-4 p-5 transition-colors group-hover:border-primary/40">
        <div className="flex items-center gap-3">
          <span
            className={cn(
              'grid size-9 shrink-0 place-items-center rounded-lg',
              sending ? 'bg-primary/10 text-primary' : 'bg-indigo-500/10 text-indigo-700 dark:text-indigo-300',
            )}
          >
            <Icon className="size-[18px]" aria-hidden />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block font-semibold leading-snug">{title}</span>
            <span className="block text-sm leading-snug text-muted-foreground">
              {sending && c.total > 0 ? t(`${B}.audiencePeople`, { audience, count: formatNumber(c.total) }) : audience}
            </span>
          </span>
          <ChevronRight className="size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" aria-hidden />
        </div>
        {/* SMS pufakchasi — «Matnlar» dagi bilan bir xil. */}
        <div className="rounded-2xl rounded-tl-md bg-muted/60 px-3.5 py-2.5">
          <p className="line-clamp-2 break-words text-sm leading-relaxed">{c.text}</p>
        </div>
        {sending ? (
          <div className="mt-auto space-y-1.5">
            <p className="flex justify-between gap-3 text-sm">
              <span>{t(`${B}.progress`, { total: formatNumber(progress.total), sent: formatNumber(progress.sent) })}</span>
              <span className="shrink-0 text-muted-foreground">{t(`${B}.arrived`, { count: formatNumber(c.delivered) })}</span>
            </p>
            <Bar value={progress.pct} label={title} />
          </div>
        ) : (
          <p className="mt-auto text-sm text-muted-foreground">{t(`${B}.scheduledNote`)}</p>
        )}
      </Card>
    </Link>
  );
}

function PastCampaign({ c }: { c: PromoSmsCampaign }) {
  const { formatDateTime } = useFormatDate();
  const audienceLabel = useAudienceLabel();
  return (
    <li>
      <Link
        to={`/promo-sms/${c.id}`}
        className={cn(
          'group flex flex-col gap-3 px-5 py-4 text-sm transition-colors hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring',
          COLS,
        )}
      >
        <span className="line-clamp-2 break-words font-medium leading-relaxed">{c.text}</span>
        {/* Sana va guruh — alohida ustun; telefonda bir qatorda ikki chetda. */}
        <span className="flex flex-wrap justify-between gap-x-3 gap-y-1 text-muted-foreground @4xl:contents">
          <span className="tabular-nums @4xl:text-foreground">{formatDateTime(c.startedAt ?? c.sendAt ?? c.createdAt)}</span>
          <span className="@4xl:text-foreground">{audienceLabel(c.audience)}</span>
        </span>
        <Outcome c={c} />
        <Price c={c} />
        <ChevronRight
          className="hidden size-4 text-muted-foreground transition-transform group-hover:translate-x-0.5 @4xl:block"
          aria-hidden
        />
      </Link>
    </li>
  );
}

function Outcome({ c }: { c: PromoSmsCampaign }) {
  const { t } = useTranslation();
  const o = campaignOutcome(c);
  return (
    <div className="min-w-0 space-y-1.5">
      {c.status === 'cancelled' ? <CampaignStatusBadge c={c} withReason /> : null}
      {o.kind === 'arrived' ? (
        <>
          <p className="font-medium">{t(`${B}.arrivedOf`, { total: formatNumber(o.total), count: formatNumber(c.delivered) })}</p>
          <Bar value={o.pct} label={t('smsCampaigns.cols.result')} />
        </>
      ) : o.kind === 'checking' ? (
        // Hisobot hali kelmagan: «0 tasiga yetdi» deyish yolg'on bo'lardi.
        <p className="text-muted-foreground">{t(`${B}.checking`, { count: formatNumber(o.total) })}</p>
      ) : null}
      {c.promo?.customers ? (
        <p className="flex items-center gap-1.5 text-emerald-700 dark:text-emerald-400">
          <ShoppingBag className="size-4 shrink-0" aria-hidden />
          {t(`${B}.ordered`, { count: formatNumber(c.promo.customers) })}
        </p>
      ) : null}
    </div>
  );
}

function Price({ c }: { c: PromoSmsCampaign }) {
  const { t } = useTranslation();
  const settled = c.cost != null;
  const sum = c.cost ?? c.reserved;
  return (
    <div className="tabular-nums @4xl:text-right">
      {sum > 0 ? (
        <span className="font-semibold">{formatMoney(sum)}</span>
      ) : (
        <span className="text-muted-foreground">{t(`${B}.notCharged`)}</span>
      )}
      {!settled && sum > 0 ? (
        <span className="block text-xs text-amber-700 dark:text-amber-400">{t('smsCampaigns.list.held')}</span>
      ) : null}
    </div>
  );
}

function Bar({ value, label }: { value: number; label: string }) {
  return (
    <div
      className="h-1.5 overflow-hidden rounded-full bg-muted"
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={value}
    >
      <div className="h-full rounded-full bg-primary" style={{ width: `${value > 0 ? Math.max(2, value) : 0}%` }} />
    </div>
  );
}
