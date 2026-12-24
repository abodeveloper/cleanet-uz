import { useState, type ReactNode } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Pause, Pencil, Play } from 'lucide-react';
import {
  DetailHeader,
  EmptyState,
  LoadingState,
  segmentTabsList,
  segmentTabsShell,
  segmentTabsTrigger,
} from '@/components/common';
import { OrderStatusBadge } from '@/components/orders/OrderStatusBadge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useFormatDate, useTranslation } from '@/i18n';
import { formatMoney } from '@/lib/number-format';
import { cn } from '@/lib/utils';
import {
  PROMOTION_REPORT_PERIODS,
  promotionRewardText,
  usePromotion,
  usePromotionOrders,
  usePromotionReport,
  useTogglePromotion,
  type Promotion,
  type PromotionOrderRow,
  type PromotionReportPeriod,
  type PromotionReportRow,
} from '@/modules/promotions';
import { LoadFailed } from './LoadFailed';
import { PromoCode } from './PromoCode';
import { PromotionDelivery } from './PromotionDelivery';
import { KIND_LOOK, LIVE_STATUSES, STATUS_PILL } from './promotion-look';
import { channelKey } from './promotion-templates';

const DAY = 86_400_000;
/** Shuncha kun qolganda muddat sariq yorliq bilan aytiladi. */
const SOON_DAYS = 7;
const tashkentDay = (d: Date) => new Date(d.getTime() + 5 * 3_600_000).toISOString().slice(0, 10);

/**
 * Bitta aksiya sahifasi (rahbar 2026-12-03 chizmani ma'qulladi): «bu aksiya
 * o'zini oqlayaptimi?». Tepada nima berishi va holati, keyin davr natijasi
 * (xulosa jumla + rangli raqamlar), mijozlar qayerdan kelgani, muddat va
 * limit, aksiya QO'LLANGAN buyurtmalar. Tahrirlash — alohida forma
 * (`/promotions/:id/edit`); to'xtatish bu yerda bitta bosish.
 */
export function PromotionPage() {
  const { id } = useParams();
  const { t } = useTranslation();
  const promotion = usePromotion(id);
  const [picked, setPicked] = useState<PromotionReportPeriod | null>(null);
  // Tugagan aksiyaning «bu oy»i doim bo'sh — unda darhol jami natija ochiladi.
  const finished = !!promotion.data && !LIVE_STATUSES.has(promotion.data.status);
  const period = picked ?? (finished ? 'all' : 'thisMonth');
  const report = usePromotionReport(period);
  const orders = usePromotionOrders(id);
  const toggle = useTogglePromotion();

  if (promotion.isLoading) return <LoadingState />;
  const p = promotion.data;
  if (!p) {
    const missing = (promotion.error as { response?: { status?: number } } | null)?.response?.status === 404;
    return (
      <div className="space-y-5 pb-10">
        <DetailHeader
          back={{ to: '/promotions', label: t('promotions.title') }}
          title={missing ? t('promotions.page.notFound') : t('promotions.title')}
        />
        {missing ? null : <LoadFailed onRetry={() => void promotion.refetch()} busy={promotion.isFetching} />}
      </div>
    );
  }

  const live = LIVE_STATUSES.has(p.status);
  const { icon: Icon } = KIND_LOOK[p.kind];
  const row = report.data?.rows.find((r) => r.promotionId === p.id);
  // Faqat qo'lda to'xtatilgan aksiya qayta yoqiladi; tugagani — muddatni uzaytirish.
  const canResume = !p.isActive;

  return (
    <div className="space-y-4 pb-10">
      <DetailHeader
        back={{ to: '/promotions', label: t('promotions.title') }}
        icon={Icon}
        title={p.name}
        badges={
          <>
            {p.code ? <PromoCode code={p.code} muted={!live} /> : null}
            <span className={cn('rounded-full px-2.5 py-0.5 text-xs font-medium', STATUS_PILL[p.status])}>
              {t(`promotions.status.${p.status}`)}
            </span>
          </>
        }
        description={<RewardLine promotion={p} />}
        actions={
          <>
            {/* Muddati tugagani o'zi to'xtagan — tugma bosilsa ham hech narsa o'zgarmasdi. */}
            {p.status === 'ended' ? null : (
              <Button
                variant="outline"
                disabled={toggle.isPending}
                onClick={() => toggle.mutate({ id: p.id, isActive: canResume })}
              >
                {canResume ? <Play className="size-4" /> : <Pause className="size-4" />}
                {canResume ? t('promotions.page.resume') : t('promotions.page.pause')}
              </Button>
            )}
            <Button asChild>
              <Link to={`/promotions/${p.id}/edit`}>
                <Pencil className="size-4" />
                {t('promotions.page.edit')}
              </Link>
            </Button>
          </>
        }
      />

      {/* Kodni hech kim bilmasa aksiya ishlamaydi — ishlayotgan kodli aksiyada ish ro'yxati tepada. */}
      {p.kind === 'code' && live ? <PromotionDelivery promotion={p} /> : null}

      <ResultCard row={row} period={period} onPeriod={setPicked} loading={report.isLoading} />

      <div className="grid gap-4 md:grid-cols-2">
        <SourcesCard promotion={p} row={row} />
        <TermsCard promotion={p} />
      </div>

      <OrdersCard
        total={orders.data?.total}
        rows={orders.data?.orders}
        loading={orders.isLoading}
        referral={p.kind === 'referral'}
      />
    </div>
  );
}

/** Mijoz nima oladi — so'z bilan, sarlavha ostida. */
function RewardLine({ promotion: p }: { promotion: Promotion }) {
  const { t } = useTranslation();
  const parts = [promotionRewardText(p, t, formatMoney)];
  if (p.kind === 'channel') parts.push(t(`promotions.row.${channelKey('channelFirst', p.channels)}`));
  if (p.kind === 'referral') {
    parts.push(t('promotions.row.referral', { amount: formatMoney(Number(p.referrerRewardAmount) || 0) }));
  }
  if (p.kind === 'code' && p.newCustomersOnly) parts.push(t('promotions.page.newOnly'));
  return <>{parts.join(', ')}</>;
}

function SectionCard({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) {
  return (
    <Card className="p-4 sm:p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold">{title}</h2>
        {action}
      </div>
      {children}
    </Card>
  );
}

/**
 * Davr natijasi: avval jumla, keyin rangli raqamlar. «Har 100 so'm
 * chegirmaga … tushum» — faqat tushum ko'rinsa (rahbar, menejer) va chegirma
 * berilgan bo'lsa; bu sabab-oqibat emas, nisbat (sahifa «olib keldi» deydi,
 * chunki aksiya qo'llangan buyurtmalar sanaladi).
 */
function ResultCard({
  row,
  period,
  onPeriod,
  loading,
}: {
  row: PromotionReportRow | undefined;
  period: PromotionReportPeriod;
  onPeriod: (p: PromotionReportPeriod) => void;
  loading: boolean;
}) {
  const { t } = useTranslation();
  const k = 'promotions.page';
  const when = t(`promotions.report.when.${period}`);
  const orders = row?.orders ?? 0;

  let verdict: string;
  if (!orders) {
    verdict = t(`${k}.verdictNone`, { period: when });
  } else {
    const fresh = row?.newCustomers
      ? t('promotions.report.verdict.newSome', { count: row.newCustomers })
      : t('promotions.report.verdict.newNone');
    verdict = `${t(`${k}.verdict`, { period: when, count: orders })}, ${fresh}.`;
    // Ikkalasi ham faqat yopilgan buyurtmalardan — tushum ochiqlaridan hali yo'q.
    if (row?.revenue && row.discountCompleted > 0) {
      verdict += ` ${t(`${k}.perHundred`, { amount: formatMoney(Math.round((row.revenue / row.discountCompleted) * 100)) })}`;
    }
  }

  const facts: Array<{ label: string; value: string; tone: string }> = [
    { label: t('promotions.list.factOrders'), value: String(orders), tone: orders ? 'text-emerald-700 dark:text-emerald-400' : 'text-muted-foreground' },
    { label: t('promotions.list.factNew'), value: String(row?.newCustomers ?? 0), tone: row?.newCustomers ? 'text-sky-700 dark:text-sky-400' : 'text-muted-foreground' },
    { label: t('promotions.list.factDiscount'), value: formatMoney(row?.discount ?? 0), tone: 'text-foreground' },
  ];
  // Tushum faqat server yuborsa — boshqa rolda «0» deb yolg'on aytilmaydi.
  if (row ? row.revenue != null : false) {
    facts.push({ label: t('promotions.list.factRevenue'), value: formatMoney(row!.revenue!), tone: 'text-foreground' });
  }

  return (
    <SectionCard
      title={t(`${k}.result`)}
      action={
        <Tabs value={period} onValueChange={(v) => onPeriod(v as PromotionReportPeriod)}>
          <div className={segmentTabsShell}>
            <TabsList className={segmentTabsList}>
              {PROMOTION_REPORT_PERIODS.map((x) => (
                <TabsTrigger key={x} value={x} className={segmentTabsTrigger}>
                  {t(`promotions.report.tab.${x}`)}
                </TabsTrigger>
              ))}
            </TabsList>
          </div>
        </Tabs>
      }
    >
      {loading ? (
        <p className="text-sm text-muted-foreground">…</p>
      ) : (
        <>
          <p className="text-[15px] leading-relaxed">{verdict}</p>
          {orders ? (
            <dl className="mt-3 grid grid-cols-2 gap-x-3 gap-y-3 sm:grid-cols-4 sm:gap-x-6">
              {facts.map((f) => (
                <div key={f.label} className="min-w-0">
                  <dt className="text-xs text-muted-foreground">{f.label}</dt>
                  <dd className={cn('text-base font-semibold tabular-nums sm:text-xl', f.tone)}>{f.value}</dd>
                </div>
              ))}
            </dl>
          ) : null}
        </>
      )}
    </SectionCard>
  );
}

const SOURCE_DOT = {
  operator: 'bg-slate-400',
  bot: 'bg-sky-500',
  app: 'bg-teal-500',
  sms: 'bg-violet-500',
} as const;

/**
 * Qayerdan keldi. Kanal bonusi faqat bot/Kabinetda ishlaydi,
 * SMS faqat kodga bog'lanadi (`promoCodeInText`) — ma'nosiz qator chiqmaydi.
 */
function SourcesCard({ promotion: p, row }: { promotion: Promotion; row: PromotionReportRow | undefined }) {
  const { t } = useTranslation();
  const k = 'promotions.page';
  // Do'st havola bilan kelib, qo'ng'iroq qilishi mumkin — buyurtmani xodim ochadi.
  const sources =
    p.kind === 'code'
      ? (['operator', 'bot', 'app', 'sms'] as const)
      : p.kind === 'referral'
        ? (['bot', 'app', 'operator'] as const)
        : (['bot', 'app'] as const);
  return (
    <SectionCard title={t(`${k}.sources`)}>
      <ul className="space-y-1.5">
        {sources.map((s) => {
          const n = row?.sources[s] ?? 0;
          return (
            <li key={s} className="flex items-center justify-between gap-3 text-sm">
              <span className="flex items-center gap-2">
                <span className={cn('size-2 rounded-full', SOURCE_DOT[s])} aria-hidden />
                {t(`${k}.source.${s === 'operator' && p.kind === 'referral' ? 'staff' : s}`)}
              </span>
              <span className={cn('font-semibold tabular-nums', !n && 'font-normal text-muted-foreground')}>{n}</span>
            </li>
          );
        })}
      </ul>
      {p.kind === 'code' ? <p className="mt-2 text-xs text-muted-foreground">{t(`${k}.smsHint`)}</p> : null}
      {(['rewards', 'lost', 'belowMin'] as const).map((x) =>
        row?.[x] ? (
          <p key={x} className="mt-2 text-xs text-muted-foreground">
            {t(`promotions.report.row.${x}`, { count: row[x] })}
          </p>
        ) : null,
      )}
    </SectionCard>
  );
}

/** Muddat va limit — oz qolganini rang bilan aytadi; «Uzaytirish» formaga olib boradi. */
function TermsCard({ promotion: p }: { promotion: Promotion }) {
  const { t } = useTranslation();
  const { formatDateAbsolute: formatDate } = useFormatDate();
  const k = 'promotions.page';
  const now = new Date();

  let endBadge: { text: string; tone: string } | null = null;
  if (p.endsAt && p.status !== 'ended') {
    const left = Math.round((Date.parse(tashkentDay(new Date(p.endsAt))) - Date.parse(tashkentDay(now))) / DAY);
    if (left <= SOON_DAYS) {
      endBadge = {
        text: left <= 0 ? t('promotions.attention.today') : t(`${k}.daysLeft`, { count: left }),
        tone: 'bg-amber-100 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300',
      };
    }
  }
  const used = p.stats.used ?? p.stats.orders;
  const limitTone =
    p.totalLimit && used >= p.totalLimit
      ? 'text-amber-700 dark:text-amber-400'
      : p.totalLimit && used / p.totalLimit >= 0.8
        ? 'text-amber-700 dark:text-amber-400'
        : 'text-foreground';

  const rows: Array<{ label: string; value: ReactNode }> = [
    {
      label: t(`${k}.term`),
      value: (
        <span className="flex flex-wrap items-center justify-end gap-2">
          {p.status === 'ended' && p.endsAt
            ? t('promotions.row.endedAt', { date: formatDate(p.endsAt) })
            : p.endsAt
              ? t('promotions.row.until', { date: formatDate(p.endsAt) })
              : t(`${k}.noEnd`)}
          {endBadge ? <span className={cn('rounded-full px-2 py-0.5 text-xs font-medium', endBadge.tone)}>{endBadge.text}</span> : null}
        </span>
      ),
    },
    {
      label: p.status === 'scheduled' ? t(`${k}.starts`) : t(`${k}.started`),
      value: (
        <span className={p.status === 'scheduled' ? 'text-sky-700 dark:text-sky-400' : 'text-muted-foreground'}>
          {formatDate(p.startsAt ?? p.createdAt)}
        </span>
      ),
    },
    {
      label: t(`${k}.totalLimit`),
      value: p.totalLimit ? (
        <span className={limitTone}>{t(`${k}.limitUsed`, { used, limit: p.totalLimit })}</span>
      ) : (
        <span className="text-muted-foreground">{t('promotions.form.unlimited')}</span>
      ),
    },
  ];
  if (p.kind === 'code') {
    rows.push({
      label: t('promotions.form.perCustomerLimit'),
      value: p.perCustomerLimit ? t(`${k}.times`, { count: p.perCustomerLimit }) : t('promotions.form.unlimited'),
    });
  }
  if (p.minOrderAmount) rows.push({ label: t('promotions.form.minOrder'), value: formatMoney(Number(p.minOrderAmount)) });
  if (p.kind === 'referral') {
    rows.push({
      label: t(`${k}.referrer`),
      value: t(`${k}.referrerValue`, {
        amount: formatMoney(Number(p.referrerRewardAmount) || 0),
        days: p.referrerValidDays ?? 0,
      }),
    });
  }

  return (
    <SectionCard
      title={t(`${k}.terms`)}
      action={
        p.endsAt ? (
          <Button asChild variant="outline" size="sm">
            <Link to={`/promotions/${p.id}/edit`}>{t('promotions.attention.extend')}</Link>
          </Button>
        ) : null
      }
    >
      <dl className="space-y-1.5 text-sm">
        {rows.map((r) => (
          <div key={r.label} className="flex items-center justify-between gap-3">
            <dt className="text-muted-foreground">{r.label}</dt>
            <dd className="text-right">{r.value}</dd>
          </div>
        ))}
      </dl>
    </SectionCard>
  );
}

/** Aksiya QO'LLANGAN buyurtmalar — har biri buyurtmaga olib boradi. */
function OrdersCard({
  total,
  rows,
  loading,
  referral,
}: {
  total: number | undefined;
  rows: PromotionOrderRow[] | undefined;
  loading: boolean;
  referral: boolean;
}) {
  const { t } = useTranslation();
  const k = 'promotions.page';
  return (
    <Card className="overflow-hidden p-0">
      <div className="flex items-center gap-2 border-b border-border px-4 py-3 sm:px-5">
        <h2 className="text-base font-semibold">{t(`${k}.orders`)}</h2>
        {total ? (
          <span className="rounded-full bg-muted px-2 py-0.5 text-xs font-medium tabular-nums text-muted-foreground">{total}</span>
        ) : null}
      </div>
      {loading ? (
        <LoadingState />
      ) : !rows?.length ? (
        <EmptyState bare title={t(`${k}.ordersEmpty`)} description={t(`${k}.ordersEmptyHint`)} />
      ) : (
        <>
          <ul className="divide-y divide-border">
            {rows.map((r) => (
              <OrderRow key={r.orderId} row={r} referral={referral} />
            ))}
          </ul>
          {total && total > rows.length ? (
            <p className="border-t border-border px-4 py-2.5 text-xs text-muted-foreground sm:px-5">
              {t(`${k}.ordersMore`, { shown: rows.length })}
            </p>
          ) : null}
        </>
      )}
    </Card>
  );
}

function OrderRow({ row: r, referral }: { row: PromotionOrderRow; referral: boolean }) {
  const { t } = useTranslation();
  const { formatDateAbsolute: formatDate } = useFormatDate();
  const k = 'promotions.page';
  const source = t(`${k}.source.${r.viaSms ? 'sms' : referral && r.source === 'operator' ? 'staff' : r.source}`);
  const tag = r.referrerReward ? t(`${k}.rewardTag`) : r.newCustomer ? t(`${k}.newTag`) : null;
  const tagTone = r.referrerReward ? 'text-teal-700 dark:text-teal-400' : 'text-sky-700 dark:text-sky-400';
  const number = <span className="shrink-0 text-sm font-semibold tabular-nums">{`№\u00a0${r.orderNumber}`}</span>;
  const customer = (
    <span className="min-w-0 truncate text-sm">
      <span className="font-medium">{r.customerName ?? t('customers.unknownName')}</span>
      {tag ? <span className={cn('ml-1.5 text-xs font-medium', tagTone)}>{tag}</span> : null}
    </span>
  );
  const discount = (
    <span className={cn('shrink-0 whitespace-nowrap text-sm tabular-nums', r.discount ? 'font-medium' : 'text-muted-foreground')}>
      {r.discount ? `−${formatMoney(r.discount)}` : t(`${k}.notMeasured`)}
    </span>
  );
  const when = `${formatDate(r.createdAt)}, ${source}`;
  const status = <OrderStatusBadge status={r.status} fulfillmentMode={r.fulfillmentMode} />;
  return (
    <li>
      <Link to={`/orders/${r.orderId}`} className="block px-4 py-3 transition-colors hover:bg-muted/40 sm:px-5">
        {/* Telefonda ikki qator: kim va qancha / qachon va holat. */}
        <div className="space-y-1.5 sm:hidden">
          <div className="flex items-center gap-2">
            {number}
            <span className="min-w-0 flex-1 truncate text-sm font-medium">{r.customerName ?? t('customers.unknownName')}</span>
            {discount}
          </div>
          <div className="flex items-start justify-between gap-2">
            <span className="min-w-0 text-xs leading-relaxed text-muted-foreground">
              {tag ? <span className={cn('font-medium', tagTone)}>{tag}, </span> : null}
              {when}
            </span>
            <span className="shrink-0">{status}</span>
          </div>
        </div>
        <div className="hidden items-center gap-4 sm:flex">
          <span className="w-16 shrink-0">{number}</span>
          <span className="flex min-w-0 flex-1">{customer}</span>
          <span className="w-64 shrink-0 truncate text-sm text-muted-foreground">{when}</span>
          <span className="w-36 shrink-0 text-right">{discount}</span>
          <span className="flex w-36 shrink-0 justify-end">{status}</span>
        </div>
      </Link>
    </li>
  );
}
