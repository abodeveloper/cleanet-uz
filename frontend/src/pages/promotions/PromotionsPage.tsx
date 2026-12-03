import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CalendarClock,
  ChevronDown,
  ChevronRight,
  Coins,
  Gauge,
  Plus,
  TicketPercent,
  TicketX,
  TriangleAlert,
  type LucideIcon,
} from 'lucide-react';
import { LoadingState, PageHeader } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { useFormatDate, useTranslation } from '@/i18n';
import { formatMoney } from '@/lib/number-format';
import { cn } from '@/lib/utils';
import { useBonusProgram, useBonusSummary } from '@/modules/bonus';
import { useAuthStore } from '@/stores/auth-store';
import {
  promotionRewardText,
  usePromotionReport,
  usePromotions,
  type Promotion,
  type PromotionReport,
  type PromotionReportRow,
} from '@/modules/promotions';
import { promotionAttention, type PromotionAttention } from './promotion-attention';
import { PromotionTemplatePicker } from './PromotionTemplatePicker';
import { channelKey } from './promotion-templates';
import { KIND_LOOK, LIVE_STATUSES, MUTED_TILE, STATUS_PILL } from './promotion-look';

/** Ishlayotganlar tepada; qolgani pastda yopiq turadi. */
const LIVE = LIVE_STATUSES;
const KIND = KIND_LOOK;

const ATTENTION: Record<PromotionAttention['kind'], { icon: LucideIcon; tile: string }> = {
  ending: { icon: CalendarClock, tile: 'bg-amber-100 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300' },
  limitNear: { icon: Gauge, tile: 'bg-rose-100 text-rose-700 dark:bg-rose-500/15 dark:text-rose-300' },
  unused: { icon: TicketX, tile: 'bg-orange-100 text-orange-700 dark:bg-orange-500/15 dark:text-orange-300' },
};

/**
 * «Aksiyalar» (rahbar 2026-12-03 chizmani ma'qulladi): tepada bu oy, keyin
 * «E'tibor bering» — har band o'z tugmasi bilan, keyin ishlayotgan aksiyalar,
 * tugagan va to'xtatilganlari pastda yopiq.
 * Qatorda BITTA natija: ishlayotganida bu oy, tugaganida jami. Rejected:
 * ikkala raqam bir qatorda (chapda «bu oy», o'ngda «jami») — bir-biriga zid
 * ko'rinardi. Davr tanlash va manbalar aksiyaning o'z sahifasida bo'ladi.
 */
export function PromotionsPage() {
  const { t } = useTranslation();
  const list = usePromotions();
  const report = usePromotionReport('thisMonth');
  const rows = list.data ?? [];
  const [showEnded, setShowEnded] = useState(false);

  const resultOf = new Map((report.data?.rows ?? []).map((r) => [r.promotionId, r]));
  const live = rows.filter((p) => LIVE.has(p.status));
  const ended = rows.filter((p) => !LIVE.has(p.status));
  const attention = promotionAttention(rows, new Date());

  return (
    <div className="space-y-5">
      <PageHeader
        icon={TicketPercent}
        title={t('promotions.title')}
        description={t('promotions.description')}
        action={
          rows.length ? (
            <Button asChild>
              <Link to="/promotions/new">
                <Plus className="size-4" />
                {t('promotions.new')}
              </Link>
            </Button>
          ) : undefined
        }
      />
      {list.isLoading ? (
        <LoadingState />
      ) : rows.length === 0 ? (
        // Bo'sh ro'yxat — bitta tugma emas, darhol tayyor aksiyalar.
        <div className="space-y-3">
          <div>
            <h2 className="text-base font-semibold">{t('promotions.empty.title')}</h2>
            <p className="text-sm text-muted-foreground">{t('promotions.templates.hint')}</p>
          </div>
          <PromotionTemplatePicker promotions={rows} />
          <BonusProgramCard />
        </div>
      ) : (
        <>
          <MonthCard report={report.data} />
          <BonusProgramCard />
          {attention.length ? <AttentionCard items={attention} /> : null}

          <section className="space-y-2">
            <SectionTitle dot="bg-emerald-500" label={t('promotions.list.liveTitle')} count={live.length} />
            {live.length ? (
              <Card className="divide-y divide-border overflow-hidden p-0">
                {live.map((p) => (
                  <PromotionRow key={p.id} promotion={p} month={resultOf.get(p.id)} />
                ))}
              </Card>
            ) : (
              <Card className="p-4 text-sm text-muted-foreground">{t('promotions.list.noneLive')}</Card>
            )}
          </section>

          {ended.length ? (
            <section className="space-y-2">
              <button
                type="button"
                onClick={() => setShowEnded((v) => !v)}
                aria-expanded={showEnded}
                className="flex items-center gap-1.5 text-muted-foreground hover:text-foreground"
              >
                <ChevronDown className={cn('size-4 transition-transform', !showEnded && '-rotate-90')} />
                <SectionTitle dot="bg-muted-foreground/40" label={t('promotions.list.endedTitle')} count={ended.length} />
              </button>
              {showEnded ? (
                <Card className="divide-y divide-border overflow-hidden p-0">
                  {ended.map((p) => (
                    <PromotionRow key={p.id} promotion={p} month={undefined} />
                  ))}
                </Card>
              ) : null}
            </section>
          ) : null}
        </>
      )}
    </div>
  );
}

/**
 * «Bonus dasturi»ga kirish — yoqilgan bo'lsa mijozlardagi summa (kompaniya
 * va'dasi), o'chiq bo'lsa nima berishi bir gapda.
 */
function BonusProgramCard() {
  const { t } = useTranslation();
  const program = useBonusProgram();
  const on = !!program.data?.enabled;
  const summary = useBonusSummary(on);
  if (!program.data) return null;
  return (
    <Link
      to="/promotions/bonus"
      className="flex items-center gap-3 rounded-xl border border-border bg-card px-4 py-3 transition-colors hover:bg-muted/50 sm:px-5"
    >
      <span
        className={cn(
          'flex size-9 shrink-0 items-center justify-center rounded-full',
          on ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300' : 'bg-muted text-muted-foreground',
        )}
      >
        <Coins className="size-[18px]" aria-hidden />
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2 font-medium">
          {t('bonus.program.title')}
          <span
            className={cn(
              'rounded-full px-2 py-0.5 text-xs font-medium',
              on ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300' : 'bg-muted text-muted-foreground',
            )}
          >
            {on ? t('bonus.program.stateOn') : t('bonus.program.stateOff')}
          </span>
        </span>
        <span className="block text-sm text-muted-foreground">
          {on
            ? t('bonus.program.cardOn', { amount: formatMoney(summary.data?.outstanding ?? 0), count: summary.data?.customers ?? 0 })
            : t('bonus.program.cardOff')}
        </span>
      </span>
      <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
    </Link>
  );
}

function SectionTitle({ dot, label, count }: { dot: string; label: string; count: number }) {
  return (
    <span className="flex items-center gap-2 text-sm font-semibold text-foreground">
      <span className={cn('size-2 rounded-full', dot)} aria-hidden />
      {label}
      <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium tabular-nums text-muted-foreground">{count}</span>
    </span>
  );
}

/**
 * Bu oy aksiyalar nima berdi — so'z bilan, raqam ajralib turadi. Tushum faqat
 * server yuborsa (rahbar va menejer) — boshqa rolda «0» deb yolg'on aytilmaydi.
 */
function MonthCard({ report }: { report: PromotionReport | undefined }) {
  const { t } = useTranslation();
  const k = 'promotions.list';
  const totals = report?.totals;
  if (!totals) return null;
  const facts: Array<{ value: string; label: string; tone: string }> = [];
  if (totals.orders) {
    facts.push({ value: String(totals.orders), label: t(`${k}.factOrders`), tone: 'text-emerald-700 dark:text-emerald-400' });
    facts.push({ value: String(totals.newCustomers), label: t(`${k}.factNew`), tone: 'text-sky-700 dark:text-sky-400' });
    facts.push({ value: formatMoney(totals.discount), label: t(`${k}.factDiscount`), tone: 'text-foreground' });
    if (totals.revenue != null) {
      facts.push({ value: formatMoney(totals.revenue), label: t(`${k}.factRevenue`), tone: 'text-foreground' });
    }
  }
  // Raqam yo'q — sarlavha va «ochilmadi» ikki marta «bu oy» demasin, bitta jumla.
  if (!facts.length) {
    return <Card className="px-4 py-3.5 text-sm text-muted-foreground sm:px-5">{t(`${k}.monthNone`)}</Card>;
  }
  return (
    <Card className="px-4 py-3.5 sm:px-5">
      <p className="text-sm font-semibold">{t(`${k}.monthTitle`)}</p>
      {facts.length ? (
        <dl className="mt-2 grid grid-cols-2 gap-x-6 gap-y-2 sm:flex sm:flex-wrap">
          {facts.map((f) => (
            <div key={f.label} className="min-w-0">
              <dt className="text-xs text-muted-foreground">{f.label}</dt>
              <dd className={cn('text-lg font-semibold tabular-nums', f.tone)}>{f.value}</dd>
            </div>
          ))}
        </dl>
      ) : (
        <p className="mt-1 text-sm text-muted-foreground">{t(`${k}.monthNone`)}</p>
      )}
    </Card>
  );
}

/**
 * «E'tibor bering»: har band — rangli belgi, jumla va bitta tugma. SMS va
 * e'lon bo'limlari faqat rahbarga ochiq (`role-access.ts`); boshqa rolda
 * tugma aksiyani ochadi.
 */
function AttentionCard({ items }: { items: PromotionAttention[] }) {
  const { t } = useTranslation();
  const isOwner = useAuthStore((s) => s.user?.role) === 'company_admin';
  const k = 'promotions.attention';

  const line = (a: PromotionAttention) => {
    const p = a.promotion;
    const name = p.code ?? p.name;
    if (a.kind === 'ending') {
      const when = a.daysLeft === 0 ? t(`${k}.today`) : a.daysLeft === 1 ? t(`${k}.tomorrow`) : t(`${k}.inDays`, { count: a.daysLeft });
      return { text: t(`${k}.ending`, { name: p.name, when }), action: t(`${k}.extend`), to: `/promotions/${p.id}/edit` };
    }
    if (a.kind === 'limitNear') {
      return { text: t(`${k}.limitNear`, { name: p.name, count: a.left }), action: t(`${k}.raiseLimit`), to: `/promotions/${p.id}/edit` };
    }
    const text = `${t(a.never ? `${k}.neverUsed` : `${k}.notUsedSince`, { name, count: a.weeks })} ${t(`${k}.unknownCode`)}`;
    return isOwner
      ? { text, action: t(`${k}.sendSms`), to: '/promo-sms?tab=texts' }
      : { text, action: t(`${k}.open`), to: `/promotions/${p.id}` };
  };

  return (
    <Card className="overflow-hidden p-0">
      <div className="flex items-center gap-2 px-4 pb-2.5 pt-3.5 sm:px-5">
        <TriangleAlert className="size-5 text-amber-600 dark:text-amber-400" aria-hidden />
        <h2 className="text-base font-semibold">{t(`${k}.title`)}</h2>
        <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-semibold tabular-nums text-amber-800 dark:bg-amber-500/15 dark:text-amber-300">
          {items.length}
        </span>
      </div>
      <ul className="divide-y divide-border border-t border-border">
        {items.map((a) => {
          const { text, action, to } = line(a);
          const { icon: Icon, tile } = ATTENTION[a.kind];
          return (
            <li key={`${a.kind}-${a.promotion.id}`} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3 sm:flex-nowrap sm:px-5">
              <span className={cn('flex size-9 shrink-0 items-center justify-center rounded-full', tile)}>
                <Icon className="size-[18px]" aria-hidden />
              </span>
              <p className="min-w-0 flex-1 basis-[calc(100%-3rem)] text-sm sm:basis-auto">{text}</p>
              <Button asChild variant="outline" size="sm" className="ml-12 shrink-0 sm:ml-0">
                <Link to={to}>{action}</Link>
              </Button>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

function PromotionRow({ promotion: p, month }: { promotion: Promotion; month: PromotionReportRow | undefined }) {
  const { t } = useTranslation();
  const { formatDateAbsolute: formatDate } = useFormatDate();
  const live = LIVE.has(p.status);
  const { icon: Icon, tile } = KIND[p.kind];

  // Mijoz nima oladi — so'z bilan, keyin muddat.
  const parts = [promotionRewardText(p, t, formatMoney)];
  if (p.kind === 'channel') parts.push(t(`promotions.row.${channelKey('channelFirst', p.channels)}`));
  if (p.kind === 'referral') {
    parts.push(t('promotions.row.referral', { amount: formatMoney(Number(p.referrerRewardAmount) || 0) }));
  }
  if (p.minOrderAmount) parts.push(t('promotions.row.minOrder', { amount: formatMoney(Number(p.minOrderAmount)) }));
  if (p.status === 'scheduled' && p.startsAt) parts.push(t('promotions.row.from', { date: formatDate(p.startsAt) }));
  if (p.status === 'ended' && p.endsAt) parts.push(t('promotions.row.endedAt', { date: formatDate(p.endsAt) }));
  else if (p.endsAt) parts.push(t('promotions.row.until', { date: formatDate(p.endsAt) }));
  else parts.push(t('promotions.row.noEnd'));

  return (
    <Link to={`/promotions/${p.id}`} className="flex items-center gap-3 px-4 py-3.5 transition-colors hover:bg-muted/40 sm:px-5">
      <span className={cn('flex size-10 shrink-0 items-center justify-center rounded-xl', live ? tile : MUTED_TILE)}>
        <Icon className="size-5" aria-hidden />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <p className={cn('truncate text-[15px] font-semibold', !live && 'text-muted-foreground')}>{p.name}</p>
          {p.code ? (
            <span className="rounded border border-dashed border-border px-1.5 font-mono text-xs text-muted-foreground">{p.code}</span>
          ) : null}
          <span className={cn('rounded-full px-2 py-0.5 text-xs font-medium', STATUS_PILL[p.status])}>
            {t(`promotions.status.${p.status}`)}
          </span>
        </div>
        <p className="mt-0.5 text-sm text-muted-foreground sm:truncate">{parts.join(' · ')}</p>
        {/* Telefonda natija matn ostida — o'ng ustun nomni siqib qo'yardi. */}
        <div className="mt-1 sm:hidden">
          <RowResult promotion={p} month={month} inline />
        </div>
      </div>
      <div className="hidden w-36 shrink-0 text-right sm:block">
        <RowResult promotion={p} month={month} />
      </div>
      <ChevronRight className="size-4 shrink-0 text-muted-foreground/60" />
    </Link>
  );
}

/**
 * Qatordagi yagona natija. Ishlayotganida — bu oy (raqam yashil, ishlatilmagani
 * sariq); boshlanmagani va tugaganida — jami (o'tgan aksiyaning «bu oy»i doim 0).
 */
function RowResult({
  promotion: p,
  month,
  inline = false,
}: {
  promotion: Promotion;
  month: PromotionReportRow | undefined;
  inline?: boolean;
}) {
  const { t } = useTranslation();
  const k = 'promotions.list';
  // Telefonda ikki qator bitta qatorga: «5 ta buyurtma · bu oy».
  const wrap = inline ? 'flex flex-wrap items-baseline gap-x-1.5' : undefined;
  if (p.status === 'active') {
    if (!month?.orders) {
      return <p className="text-sm font-medium text-amber-700 dark:text-amber-400">{t(`${k}.monthUnused`)}</p>;
    }
    return (
      <div className={wrap}>
        <p className="text-sm font-semibold text-emerald-700 dark:text-emerald-400">{t(`${k}.orders`, { count: month.orders })}</p>
        <p className="text-xs text-muted-foreground">
          {month.newCustomers ? t(`${k}.thisMonthNew`, { count: month.newCustomers }) : t(`${k}.thisMonth`)}
        </p>
      </div>
    );
  }
  // Boshlanmagani — yorlig'i yetarli; «ishlatilmagan» unda ma'nosiz.
  if (!p.stats.orders) {
    return inline || p.status === 'scheduled' ? null : <p className="text-xs text-muted-foreground">{t(`${k}.totalNone`)}</p>;
  }
  return <p className="text-xs text-muted-foreground">{t(`${k}.total`, { count: p.stats.orders })}</p>;
}
