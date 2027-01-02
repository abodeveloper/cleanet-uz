import { GuestScreen } from './sign-in';
import { isAxiosError } from 'axios';
import { Fragment, useCallback, useState } from 'react';
import { useParams, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { CalendarClock, Car, Check, CircleCheck, CircleX, CreditCard, Package, Phone, Star, TriangleAlert, UserRound } from 'lucide-react';
import { ServiceArt, StageScene } from './art';
import { hasStageScene } from './stage-scene';
import { amountText, groupOrderItems, showLines, type ItemGroup } from './item-groups';
import { StageSteps } from './home';
import { cn } from '@/lib/utils';
import { joinLabels } from '@/modules/text/join-text';
import {
  CUSTOMER_APP_RATING_REASONS,
  customerAppApi,
  type CustomerAppCourier,
  type CustomerAppRatingReason,
  type CustomerAppOrderDetail,
  type CustomerAppOrderSummary,
  type CustomerAppPayResult,
  type CustomerPayMethod,
} from '@/modules/customer-app';
import { RAHMAT_PAY_BRANDS } from '@/lib/online-pay-brands';
import { PayBrandLogo } from './pay-brands';
import { payBrandName } from './pay-brand-data';
import { keepNumbersWhole, LIVE_REFRESH, backToChat, dateTimeLabel, dayLabel, haptic, money, Retry, type T, useApp, useBackButton } from './shared';
import {
  BottomSheet,
  Card,
  Chip,
  Divider,
  FloatingAction,
  Hero,
  IconBadge,
  PrimaryButton,
  Reveal,
  ScreenSkeleton,
  SectionTitle,
  Segmented,
  SheetHeader,
  EmptyCard,
  NotFoundState,
} from './ui';

export const overviewKey = (locale: string) => ['customer-app', 'overview', locale];

export const orderKey = (n: number, locale: string) => ['customer-app', 'order', n, locale];

/**
 * Pul holati — summa va YONIDA rangli chip (to'lanadi / qarz / to'langan).
 * Kartada sarlavha OSTIDA turadi: o'ng ustunda summa+chip «Buyurtma № 15» ni
 * ikki qatorga siqardi (egasi, 2026-12-02: «sig'mayapti»).
 */
export function MoneyStatus({ order }: { order: CustomerAppOrderSummary }) {
  const { t } = useApp();
  if (order.cancelled) return <Chip>{t('customerApp.order.cancelled')}</Chip>;
  if (order.total <= 0) return <Chip>{t('customerApp.order.priceLater')}</Chip>;
  const due = order.remaining > 0;
  return (
    <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
      <span className="whitespace-nowrap text-[16px] font-extrabold tabular-nums">
        {money(t, due ? order.remaining : order.total)}
      </span>
      <Chip tone={due ? (order.closed ? 'danger' : 'warning') : 'success'}>
        {due
          ? order.closed
            ? order.overdueDays
              ? t('customerApp.order.overdue')
              : t('customerApp.detail.debt')
            : t('customerApp.order.toPay')
          : t('customerApp.order.paidUp')}
      </Chip>
    </span>
  );
}

// «Buyurtmani takrorlash» olib tashlangan (egasi, 2026-12-02: «bu biznesga to'g'ri
// kelmas ekan») — gilam yuvishda har buyurtma o'z buyumlari bilan, oldingisini
// «takrorlash» ma'nosiz; yangi buyurtma — «Buyurtma berish» dan.
export function OrderList({ orders }: { orders: CustomerAppOrderSummary[] }) {
  const { t, go, locale } = useApp();
  return (
    <div className="space-y-2.5">
      {orders.map((o) => {
        const Icon = o.cancelled ? CircleX : o.closed ? CircleCheck : Package;
        return (
          <Card key={o.orderNumber} className="p-3.5">
            <button
              type="button"
              onClick={() => go(`o/${o.orderNumber}`)}
              className="ca-press flex w-full items-start gap-3 text-left"
            >
              <IconBadge icon={Icon} tone={o.cancelled ? 'slate' : o.closed ? 'green' : 'brand'} size={44} />
              <span className="min-w-0 flex-1">
                <span className="flex items-baseline justify-between gap-2">
                  <span className="whitespace-nowrap text-[15px] font-bold">
                    {t('customerApp.order.title', { number: o.orderNumber })}
                  </span>
                  <span className="shrink-0 whitespace-nowrap text-[12px] text-(--muted)">{dayLabel(o.createdAt, locale)}</span>
                </span>
                {/* Holat TO'LIQ — bitta qatorda «…» bilan kesilardi. */}
                <span className="block text-[13px] leading-snug text-(--muted)">{o.statusTitle}</span>
                <span className="mt-1.5 block">
                  <MoneyStatus order={o} />
                </span>
              </span>
            </button>
            {/* Amallar BITTA qatorda, teng enda: bitta bo'lsa — to'liq en. */}
            {o.closed && !o.cancelled && (o.canRate || o.remaining > 0) ? (
              <div className="mt-3 flex gap-2">
                {o.remaining > 0 ? (
                  <button
                    type="button"
                    onClick={() => go(`o/${o.orderNumber}`)}
                    className="ca-press flex-1 rounded-[12px] py-2.5 text-[13.5px] font-bold text-white"
                    style={{ background: 'var(--accent)' }}
                  >
                    {t('customerApp.quick.pay')}
                  </button>
                ) : null}
                {o.canRate ? (
                  <button
                    type="button"
                    onClick={() => go(`o/${o.orderNumber}`)}
                    className="ca-press flex-1 rounded-[12px] py-2.5 text-[13.5px] font-bold"
                    style={{ background: 'color-mix(in srgb, var(--warning) 14%, transparent)', color: 'var(--warning)' }}
                  >
                    {t('customerApp.orders.rate')}
                  </button>
                ) : null}
              </div>
            ) : null}
          </Card>
        );
      })}
    </div>
  );
}

const MONTH_KEYS = [
  'customerApp.months.m1', 'customerApp.months.m2', 'customerApp.months.m3', 'customerApp.months.m4',
  'customerApp.months.m5', 'customerApp.months.m6', 'customerApp.months.m7', 'customerApp.months.m8',
  'customerApp.months.m9', 'customerApp.months.m10', 'customerApp.months.m11', 'customerApp.months.m12',
];

/** Tarix — oy bo'yicha guruh (eng yangisi tepada). */
function byMonth(orders: CustomerAppOrderSummary[]) {
  const groups: { key: string; month: number; year: number; orders: CustomerAppOrderSummary[] }[] = [];
  for (const o of orders) {
    const d = new Date(new Date(o.createdAt).getTime() + 5 * 3_600_000);
    const key = `${d.getUTCFullYear()}-${d.getUTCMonth()}`;
    let g = groups.find((x) => x.key === key);
    if (!g) {
      g = { key, month: d.getUTCMonth(), year: d.getUTCFullYear(), orders: [] };
      groups.push(g);
    }
    g.orders.push(o);
  }
  return groups;
}

/** Tab nomi + son kichik va xira — «Tugallangan · 8» uch bo'lakda ikki qatorga tushardi. */
function TabLabel({ text, count }: { text: string; count: number }) {
  return (
    <span className="inline-flex items-baseline gap-1 whitespace-nowrap">
      {text}
      <span className="text-[12px] opacity-70">{count}</span>
    </span>
  );
}

function SectionLabel({ children }: { children: React.ReactNode }) {
  return <p className="mb-2 px-1 text-[12.5px] font-bold uppercase tracking-wider text-(--muted)">{children}</p>;
}

function OrdersTabInner() {
  const { t, locale, webApp, go } = useApp();
  const [params] = useSearchParams();
  // «Barchasi / Faol / Tugallangan» (egasi 2026-12-02). Standart — «Barchasi»:
  // ikki bo'lakli tanlovda eski buyurtmani topish uchun avval «Tarix» ni bosish kerak edi.
  const [view, setView] = useState<'all' | 'open' | 'closed'>(params.get('tab') === 'history' ? 'closed' : 'all');
  const { data, isError, refetch } = useQuery({
    queryKey: overviewKey(locale),
    queryFn: () => customerAppApi.overview(locale),
    ...LIVE_REFRESH,
  });
  // Fondagi yangilash yiqilsa ham bor ma'lumot qoladi — Retry faqat ma'lumot yo'q bo'lsa.
  if (isError && !data) return <Retry t={t} onRetry={() => void refetch()} />;
  if (!data) return <ScreenSkeleton />;
  const open = data.orders.filter((o) => !o.closed);
  const closed = data.orders.filter((o) => o.closed);
  const canOrder = data.ordering && !data.request;
  const thisYear = new Date().getUTCFullYear();
  const closedMonths = byMonth(closed).map((g) => (
    <section key={g.key}>
      <SectionLabel>
        {t(MONTH_KEYS[g.month])}
        {g.year !== thisYear ? ` ${g.year}` : ''}
      </SectionLabel>
      <OrderList orders={g.orders} />
    </section>
  ));

  return (
    <div className="pb-32">
      {/* Korxona nomi — tepadagi qotirilgan qatorda (`TopBar`). */}
      <Hero className="pb-16 pt-2">
        <h1 className="text-[28px] font-extrabold tracking-tight">{t('customerApp.orders.title')}</h1>
      </Hero>
      <div className="relative z-10 mx-auto -mt-10 max-w-lg space-y-4 px-4">
        <Reveal>
          <Segmented
            value={view}
            onChange={(v) => {
              haptic(webApp, 'select');
              setView(v);
            }}
            options={[
              { value: 'all', label: <TabLabel text={t('customerApp.orders.all')} count={data.orders.length} /> },
              { value: 'open', label: <TabLabel text={t('customerApp.orders.active')} count={open.length} /> },
              { value: 'closed', label: <TabLabel text={t('customerApp.orders.history')} count={closed.length} /> },
            ]}
          />
        </Reveal>
        <Reveal delay={60} key={view}>
          {view === 'open' ? (
            open.length ? (
              <OrderList orders={open} />
            ) : (
              // Rasm HOLATGA mos: so'rov ko'rib chiqilayotgan bo'lsa — qo'ng'iroq
              // qiladigan operator; aks holda bo'sh varaq (ishlayotgan yuvuvchi
              // «buyurtma yo'q» bilan zid edi).
              data.request ? (
                <EmptyCard
                  scene="heroOperator"
                  title={t('customerApp.request.title')}
                  text={data.request.nextCall ?? t('customerApp.request.text')}
                  action={{ label: t('customerApp.blank.toHome'), onClick: () => go() }}
                />
              ) : (
                <EmptyCard
                  scene="ordersEmpty"
                  title={t('customerApp.blank.openTitle')}
                  text={canOrder ? t('customerApp.blank.openText') : undefined}
                  action={canOrder ? { label: t('customerApp.newOrder.cta'), onClick: () => go('new') } : undefined}
                />
              )
            )
          ) : view === 'all' ? (
            data.orders.length ? (
              // Faollar tepada (o'z sarlavhasi bilan), keyin tugallanganlar oylar bo'yicha.
              <div className="space-y-4">
                {open.length ? (
                  <section>
                    <SectionLabel>{t('customerApp.orders.active')}</SectionLabel>
                    <OrderList orders={open} />
                  </section>
                ) : null}
                {closedMonths}
              </div>
            ) : (
              <EmptyCard
                scene="ordersEmpty"
                title={t('customerApp.blank.openTitle')}
                text={canOrder ? t('customerApp.blank.openText') : undefined}
                action={canOrder ? { label: t('customerApp.newOrder.cta'), onClick: () => go('new') } : undefined}
              />
            )
          ) : closed.length ? (
            <div className="space-y-4">{closedMonths}</div>
          ) : (
            <EmptyCard
              scene="ordersEmpty"
              title={t('customerApp.blank.closedTitle')}
              text={t('customerApp.blank.closedText')}
            />
          )}
        </Reveal>
      </div>
    </div>
  );
}

// ─── Tafsilot ──────────────────────────────────────────────────────────

function OrderScreenInner() {
  const { t, locale, go } = useApp();
  const { orderNumber } = useParams();
  const n = Number(orderNumber);
  const back = useCallback(() => window.history.back(), []);
  useBackButton(back);

  const { data, isError, error, refetch } = useQuery({
    queryKey: orderKey(n, locale),
    queryFn: () => customerAppApi.order(n, locale),
    // 404 qayta so'ralmaydi — «topilmadi» darhol chiqsin.
    retry: (count, err) => !(isAxiosError(err) && err.response?.status === 404) && count < 2,
    ...LIVE_REFRESH,
    enabled: Number.isFinite(n),
  });
  const { data: overview } = useQuery({
    queryKey: overviewKey(locale),
    queryFn: () => customerAppApi.overview(locale),
  });
  // Buyurtma yo'q (raqam noto'g'ri yoki boshqa mijozniki) — «qayta urinish»
  // emas, aniq holat: qayta urinish natijani o'zgartirmaydi.
  if (!data && (!Number.isFinite(n) || (isAxiosError(error) && error.response?.status === 404))) {
    return (
      <NotFoundState
        title={t('customerApp.blank.orderNotFoundTitle')}
        text={t('customerApp.blank.orderNotFoundText')}
        action={{ label: t('customerApp.blank.toOrders'), onClick: () => go('orders') }}
      />
    );
  }
  // Fondagi yangilash yiqilsa ham bor ma'lumot qoladi — Retry faqat ma'lumot yo'q bo'lsa.
  if (isError && !data) return <Retry t={t} onRetry={() => void refetch()} />;
  if (!data) return <ScreenSkeleton />;

  return (
    <div className={cn(data.canPay ? 'pb-36' : 'pb-12')}>
      <Hero className="pb-24">
        <p className="text-[13px] font-semibold text-white/75">
          {joinLabels([
            t('customerApp.order.title', { number: data.orderNumber }),
            data.itemCount ? t('customerApp.order.itemsShort', { count: data.itemCount }) : null,
          ])}
        </p>
        <h1 className="mt-1 text-[26px] font-extrabold leading-tight tracking-tight">{data.statusTitle}</h1>
        <p className="mt-1.5 text-[14px] leading-snug text-white/85">{data.statusHint}</p>
        {data.schedule ? (
          <Chip tone="glass" className="mt-3 px-3 py-1.5 text-[13px]">
            <CalendarClock className="size-4" />
            {data.schedule.label}: {data.schedule.value}
          </Chip>
        ) : null}
      </Hero>

      <div className="relative z-10 mx-auto -mt-16 max-w-lg space-y-4 px-4">
        {/* Yopilgan buyurtmada sahna va to'la chiziqlar YO'Q — ular hech narsa
            aytmasdi (uy rasmi rad etilgan); holat sarlavhada, tarix pastda. */}
        {!data.closed && hasStageScene(data) ? (
          <Reveal>
            <Card className="p-4">
              <StageScene order={data} className="mx-auto max-w-[300px]" />
              {data.stages.length ? (
                <div className="px-1 pb-1 pt-4">
                  <StageSteps stages={data.stages} />
                </div>
              ) : null}
            </Card>
          </Reveal>
        ) : null}
        {data.courier ? (
          <Reveal>
            <CourierCard courier={data.courier} />
          </Reveal>
        ) : null}
        {data.canRate ? (
          <Reveal>
            <RateCard order={data} />
          </Reveal>
        ) : null}
        {data.rating ? (
          <Reveal>
            <RatedCard order={data} />
          </Reveal>
        ) : null}
        {!data.canRate && data.canComplain ? (
          <Reveal>
            <ComplaintCard order={data} />
          </Reveal>
        ) : null}
        {data.stages.length ? (
          <Reveal delay={60}>
            <Timeline stages={data.stages} schedule={data.schedule} />
          </Reveal>
        ) : null}
        {/* Bekor qilingan, buyumsiz buyurtmada «Buyumlar» ma'nosiz — o'rnida
            keyingi qadam: yangi buyurtma yoki savol. */}
        {data.cancelled && data.items.length === 0 ? (
          <Reveal delay={120}>
            <CancelledCard canOrder={Boolean(overview?.ordering && !overview.request)} order={data} />
          </Reveal>
        ) : (
          <Reveal delay={120}>
            <ItemsCard t={t} order={data} />
          </Reveal>
        )}
        <Reveal delay={180}>
          <Receipt t={t} order={data} />
        </Reveal>
      </div>
      {data.canPay ? <PayAction order={data} /> : null}
    </div>
  );
}

/**
 * Bosqichlar — ixcham vaqt chizig'i: chapda nuqta, o'rtada nom, o'ngda vaqt.
 * Joriy qadam belgi bilan, kelgusilari so'nik; yopilgan buyurtmada hammasi
 * bajarilgan — vaqtlar tarix bo'lib qoladi.
 */
function Timeline({
  stages,
  schedule,
}: {
  stages: CustomerAppOrderDetail['stages'];
  schedule: CustomerAppOrderDetail['schedule'];
}) {
  const { t, locale } = useApp();
  return (
    <Card>
      <SectionTitle>{t('customerApp.detail.stages')}</SectionTitle>
      <ol className="relative">
        {stages.map((s, i) => {
          const last = i === stages.length - 1;
          const nextDone = stages[i + 1]?.state === 'done' || stages[i + 1]?.state === 'current';
          return (
            <li key={i} className="relative flex items-start gap-3 pb-4 last:pb-0">
              {!last ? (
                <span
                  className="absolute left-[9px] top-6 bottom-0 w-0.5 rounded-full"
                  style={{ background: s.state === 'done' && nextDone ? 'var(--accent)' : 'var(--line)' }}
                />
              ) : null}
              <span
                className={cn('relative z-[1] mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full', s.state === 'current' && 'ca-pulse')}
                style={
                  s.state === 'done'
                    ? { background: 'var(--accent)', color: '#fff' }
                    : s.state === 'current'
                      ? // To'la doira + oq markaz. Ichki halqa (`inset` soya) EMAS:
                        // `ca-pulse` animatsiyasi `box-shadow` ni bosib, doira
                        // bo'sh oq bo'lib qolardi.
                        { background: 'var(--accent)' }
                      : { background: 'var(--card)', boxShadow: 'inset 0 0 0 2px var(--line)' }
                }
              >
                {s.state === 'done' ? <Check className="size-3" strokeWidth={3.5} /> : null}
                {s.state === 'current' ? <span className="size-2 rounded-full bg-white" /> : null}
              </span>
              <span className="flex min-w-0 flex-1 items-baseline justify-between gap-3">
                <span
                  className={cn(
                    'text-[15px] leading-6',
                    s.state === 'current' && 'font-bold',
                    s.state === 'todo' && 'text-(--muted)',
                  )}
                >
                  {s.title}
                  {/* «Hozir» belgisi YO'Q: qadam nomining o'zi («… kutilmoqda»)
                      va to'la nuqta joriy qadamni aytadi; «Hozir» yonida
                      kutish holati «hozir nima bo'lyapti?» deb chalkashtirardi.
                      O'rnida — shu qadam qachon kutilayotgani (bo'lsa). */}
                  {s.state === 'current' && schedule ? (
                    <span className="block text-[13px] font-normal text-(--muted)">
                      {schedule.label}: {schedule.value}
                    </span>
                  ) : null}
                </span>
                {s.at ? (
                  <span className="shrink-0 text-[12.5px] tabular-nums text-(--muted)">{dateTimeLabel(s.at, locale)}</span>
                ) : null}
              </span>
            </li>
          );
        })}
      </ol>
    </Card>
  );
}

/** Bekor qilingan buyurtma — keyingi qadam (yangi buyurtma, savol). */
export function CancelledCard({ canOrder, order }: { canOrder: boolean; order?: CustomerAppOrderDetail }) {
  const { t, go, webApp, locale } = useApp();
  // Nima so'ralgan edi — ilgari sahifada faqat «Bekor qilingan» va ikki tugma
  // qolardi, mijoz qaysi buyurtma ekanini ham bilmasdi (egasi, 2026-12-02).
  const req = order?.requested;
  const line = (label: string, value: React.ReactNode) => (
    <div className="flex items-baseline justify-between gap-3 py-1.5 text-[14px]">
      <span className="shrink-0 text-(--muted)">{label}</span>
      <span className="min-w-0 text-right font-semibold">{value}</span>
    </div>
  );
  return (
    <div className="space-y-4">
    {order ? (
      <Card className="pb-3">
        <SectionTitle>{t('customerApp.detail.cancelledWhat')}</SectionTitle>
        <div className="divide-y divide-(--line)">
          {line(t('customerApp.detail.cancelledOpened'), dayLabel(order.createdAt, locale))}
          {req?.services.length
            ? line(
                t('customerApp.detail.cancelledServices'),
                <span className="block space-y-0.5">
                  {req.services.map((s) => (
                    <span key={s} className="block">{s}</span>
                  ))}
                </span>,
              )
            : null}
          {req?.address ? line(t('customerApp.detail.cancelledAddress'), req.address) : null}
        </div>
      </Card>
    ) : null}
    <Card className="p-4">
      <div className="flex items-start gap-3">
        <IconBadge icon={CircleX} tone="slate" size={44} />
        <div className="min-w-0 pt-0.5">
          <p className="text-[16px] font-extrabold leading-snug">{t('customerApp.detail.cancelledTitle')}</p>
          <p className="mt-0.5 text-[13.5px] leading-snug text-(--muted)">{t('customerApp.detail.cancelledText')}</p>
        </div>
      </div>
      <div className={cn('mt-3.5 grid gap-2', canOrder ? 'grid-cols-2' : 'grid-cols-1')}>
        {canOrder ? (
          <PrimaryButton className="h-11" onClick={() => go('new')}>
            {t('customerApp.detail.cancelledOrder')}
          </PrimaryButton>
        ) : null}
        <PrimaryButton variant="soft" className="h-11" onClick={() => backToChat(webApp)}>
          {t('customerApp.detail.cancelledAsk')}
        </PrimaryButton>
      </div>
    </Card>
    </div>
  );
}

/**
 * Buyumlar — XIZMAT bo'yicha guruh (`groupOrderItems`): sarlavhada nom,
 * soni va jami summa, ostida narx va jami maydon, so'ng o'lchamlar
 * ro'yxati («2 ta · 3×4 m (12 m²)» — summa). Bitta buyumda ro'yxat yo'q.
 */
export function ItemsCard({ t, order }: { t: T; order: CustomerAppOrderDetail }) {
  const groups = groupOrderItems(order.items);
  const total = groups.filter((g) => !g.terminal).reduce((n, g) => n + g.count, 0);
  const unitText = (u: ItemGroup['unit']) =>
    u === 'm2' ? t('customerApp.detail.unitM2') : u === 'kg' ? t('customerApp.detail.unitKg') : '';
  return (
    <Card className="pb-3">
      <div className="flex items-baseline justify-between gap-3">
        <SectionTitle>{t('customerApp.detail.items')}</SectionTitle>
        {groups.length > 1 && total > 0 ? (
          <span className="text-[13px] text-(--muted)">{t('customerApp.detail.itemsTotal', { count: total })}</span>
        ) : null}
      </div>
      {order.items.length === 0 ? (
        <p className="pb-2 text-[14px] text-(--muted)">{order.itemsEmptyText ?? t('customerApp.detail.itemsEmpty')}</p>
      ) : (
        groups.map((g, i) => {
          const lines = showLines(g);
          const single = g.lines[0];
          const total = g.amount != null ? t('customerApp.detail.amountTotal', { amount: `${amountText(g.amount)} ${unitText(g.unit)}` }) : null;
          // Bitta qator: «3×4 m (12 m²) × 12 000 so'm/m², har biri»; ko'p
          // qator: umumiy narx (bir xil bo'lsa) va jami maydon.
          const sub = g.terminal
            ? t(g.terminal === 'cancelled' ? 'customerApp.detail.itemCancelled' : 'customerApp.detail.itemLost')
            : lines
              ? joinLabels([g.sharedRate, total])
              : g.unit === 'pc'
                ? single?.rate
                : [single?.measure, single?.rate].filter(Boolean).join(/\d/.test(single?.measure ?? '') ? ' × ' : ', ') +
                  (g.count > 1 ? `, ${t('customerApp.detail.each')}` : '');
          return (
            <div key={i}>
              {i > 0 ? <Divider /> : null}
              <div className="py-3">
                <div className="flex items-center gap-3">
                  <ServiceArt name={g.name} kind={g.kind} size={42} />
                  <div className="min-w-0 flex-1">
                    {/* Nom TO'LIQ enida, summa — ostidagi «o'lcham × narx» qatorida o'ngda.
                        Ilgari summa nom yonida edi: «Gilam (sun'i…» deb kesilib, qaysi
                        gilam ekani ko'rinmasdi (egasi, 2026-12-02: «sig'mayapti»). */}
                    <p className={cn('text-[15.5px] font-bold leading-snug', g.terminal && 'text-(--muted) line-through')}>
                      {g.name}
                      {g.count > 1 ? (
                        <span className="font-semibold text-(--muted)">, {t('customerApp.detail.pcs', { count: g.count })}</span>
                      ) : null}
                    </p>
                    {sub || g.sum > 0 ? (
                      <div className="mt-0.5 flex items-baseline justify-between gap-3">
                        <span className="min-w-0 text-[13px] leading-snug text-(--muted)">{keepNumbersWhole(sub)}</span>
                        {g.sum > 0 ? (
                          <span className={cn('shrink-0 text-[15px] font-bold tabular-nums', g.terminal && 'text-(--muted) line-through')}>
                            {money(t, g.sum)}
                          </span>
                        ) : null}
                      </div>
                    ) : null}
                  </div>
                </div>
                {lines && !g.terminal ? (
                  <ul className="mt-2.5 space-y-1.5 rounded-[12px] bg-(--card-2) px-3 py-2.5">
                    {g.lines.map((l) => (
                      <li key={`${l.measure}|${l.rate}`} className="flex items-baseline justify-between gap-3 text-[13.5px]">
                        <span className="min-w-0">
                          <span className="font-semibold tabular-nums">{t('customerApp.detail.pcs', { count: l.count })}</span>
                          {l.label ? <span className="text-(--muted)">, {l.label}</span> : null}
                          {/* Narx har xil bo'lsa — har qatorda o'z narxi (kichik, ostida). */}
                          {!g.sharedRate && l.rate ? (
                            <span className="block text-[12px] leading-snug text-(--muted)">{l.rate}</span>
                          ) : null}
                        </span>
                        {l.sum > 0 ? <span className="shrink-0 tabular-nums text-(--muted)">{money(t, l.sum)}</span> : null}
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>
            </div>
          );
        })
      )}
      {order.works?.length ? (
        <ul className="space-y-1.5 border-t border-(--line) pb-1 pt-2.5">
          {order.works.map((w) => (
            <li key={w.label} className="flex items-baseline justify-between gap-3 text-[13.5px]">
              <span className="min-w-0 leading-snug text-(--muted)">{keepNumbersWhole(w.label)}</span>
              <span className="shrink-0 font-bold tabular-nums">{money(t, w.sum)}</span>
            </li>
          ))}
        </ul>
      ) : order.addons?.length ? (
        <p className="border-t border-(--line) pb-1 pt-2.5 text-[13px] leading-snug text-(--muted)">
          {t(order.items.length && !order.addonsSeparate ? 'customerApp.detail.addonsIncluded' : 'customerApp.detail.addons', { names: order.addons.join(', ') })}
        </p>
      ) : null}
    </Card>
  );
}

/**
 * Bonus kaliti — bonus buyurtmaga o'zi qo'llanadi, mijoz shu buyurtmada
 * o'chirib qo'yishi mumkin (masalan, katta buyurtmaga saqlab qo'ymoqchi).
 * Summa serverdan qayta keladi — bu yerda hisoblanmaydi.
 */
function BonusToggle({ order }: { order: CustomerAppOrderDetail }) {
  const { t, locale, webApp } = useApp();
  const qc = useQueryClient();
  const [busy, setBusy] = useState(false);
  const on = !order.billing.bonus?.optOut;
  const flip = async () => {
    if (busy) return;
    setBusy(true);
    haptic(webApp, 'select');
    try {
      await customerAppApi.setOrderBonus(order.orderNumber, !on);
      await Promise.all([
        qc.invalidateQueries({ queryKey: orderKey(order.orderNumber, locale) }),
        qc.invalidateQueries({ queryKey: ['customer-app', 'bonus'] }),
      ]);
    } finally {
      setBusy(false);
    }
  };
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      disabled={busy}
      onClick={flip}
      className="flex w-full items-center justify-between gap-3 py-1.5 text-left text-[14.5px]"
    >
      <span className="text-(--muted)">{t('customerApp.detail.useBonus')}</span>
      <span
        className="relative h-6 w-10 shrink-0 rounded-full transition-colors"
        style={{ background: on ? 'var(--success)' : 'var(--line)' }}
      >
        <span
          className={cn('absolute top-0.5 size-5 rounded-full bg-white shadow transition-all', on ? 'left-[18px]' : 'left-0.5')}
        />
      </span>
    </button>
  );
}

/** Hisob — chek ko'rinishida: perforatsiyali qirra, pastda katta jami. */
function Receipt({ t, order }: { t: T; order: CustomerAppOrderDetail }) {
  if (order.cancelled) return null;
  // Chegirma va kechish mijozga BITTA qator — server `customerTotals` dan beradi.
  const { subtotal, discount, debtDue } = order.billing;
  const line = (label: string, value: React.ReactNode, cls?: string) => (
    <div className="flex items-baseline justify-between gap-3 py-1.5 text-[14.5px]">
      <span className="shrink-0 text-(--muted)">{label}</span>
      {/* Uzun qiymat («20-oktabr · 43 kun o'tdi») o'ngga tekis bo'linadi —
          yorliq siqilib ikki qatorga tushmaydi. */}
      <span className={cn('min-w-0 text-right font-semibold tabular-nums', cls)}>{value}</span>
    </div>
  );
  const due = order.remaining > 0;

  return (
    <div className="relative">
      <Card className="pb-6">
        <SectionTitle>{t('customerApp.detail.billing')}</SectionTitle>
        {order.total <= 0 ? (
          <p className="text-[14px] text-(--muted)">{t('customerApp.detail.priceLater')}</p>
        ) : (
          <>
            {subtotal > 0 && discount > 0
              ? line(t('customerApp.detail.subtotal'), money(t, subtotal))
              : null}
            {(order.billing.discounts?.length
              ? order.billing.discounts
              : discount > 0
                ? [{ kind: 'amount' as const, amount: discount }]
                : []
            ).map((d) => (
              <Fragment key={d.kind}>
                {line(
                  d.kind === 'percent'
                    ? `${t('customerApp.detail.discount')} (${d.percent}%${d.washOnly ? `, ${t('customerApp.detail.discountWash')}` : ''})`
                    : d.kind === 'extra'
                      ? t('customerApp.detail.discountExtra')
                      : d.kind === 'bonus'
                        ? t('customerApp.detail.discountBonus')
                        : t('customerApp.detail.discount'),
                  `−${money(t, d.amount)}`,
                  'text-[#10b981]',
                )}
              </Fragment>
            ))}
            {order.billing.bonus?.canToggle ? <BonusToggle order={order} /> : null}
            {line(t('customerApp.detail.total'), money(t, order.total))}
            {line(t('customerApp.detail.paid'), money(t, order.paid))}
            {/* Muddati o'tgani — sana OSTIDA alohida qator: bitta qatorda
                «20-oktabr · 43 kun o'tdi» tor ekranda qiyshiq bo'linardi. */}
            {order.closed && due && debtDue
              ? line(
                  t('customerApp.detail.debtDue'),
                  order.overdueDays ? (
                    <>
                      <span className="block normal-nums">{debtDue}</span>
                      <span className="block text-[13px] normal-nums">
                        {t('customerApp.detail.overdueLine', { days: order.overdueDays })}
                      </span>
                    </>
                  ) : (
                    // `normal-nums`: jadval raqamlari «20-oktabr» chizig'ini «20 - oktabr» qilib yoyardi.
                    <span className="normal-nums">{debtDue}</span>
                  ),
                  order.overdueDays ? 'text-(--danger)' : undefined,
                )
              : null}

            {/* Perforatsiya — chekning yirtiladigan chizig'i. */}
            <div className="relative -mx-5 my-4">
              <span className="absolute -left-3 top-1/2 size-6 -translate-y-1/2 rounded-full bg-(--bg)" />
              <span className="absolute -right-3 top-1/2 size-6 -translate-y-1/2 rounded-full bg-(--bg)" />
              <div className="mx-5 border-t-2 border-dashed border-(--line)" />
            </div>

            {due ? (
              <div className="flex items-end justify-between gap-3">
                <div>
                  <p className="text-[13px] font-semibold uppercase tracking-wider text-(--muted)">
                    {order.closed ? t('customerApp.detail.debt') : t('customerApp.detail.toPay')}
                  </p>
                  {!order.closed ? (
                    <p className="text-[12.5px] text-(--muted)">{t('customerApp.detail.payOnDelivery')}</p>
                  ) : null}
                </div>
                <p
                  className="shrink-0 whitespace-nowrap text-[26px] font-extrabold leading-none tracking-tight tabular-nums"
                  style={{ color: order.closed ? '#f43f5e' : 'var(--text)' }}
                >
                  {money(t, order.remaining)}
                </p>
              </div>
            ) : (
              <div className="flex items-center gap-3">
                <IconBadge icon={CircleCheck} tone="green" size={40} />
                <p className="text-[16px] font-bold">{t('customerApp.detail.fullyPaid')}</p>
              </div>
            )}
          </>
        )}
      </Card>
    </div>
  );
}

// ─── To'lash ───────────────────────────────────────────────────────────

/**
 * «To'lash» — pastda suzuvchi tugma. Qaror SERVERDA, botdagi tugmalar bilan
 * bitta (`resolvePayLink`): xodim kelishgan qismli havola o'zgarmaydi,
 * «Hammasini to'lash» — mijozning ATAYLAB tanlovi.
 *
 * Bosilganda avval «Qanday to'laysiz?» oynasi: mijoz qaysi tizim orqali
 * to'lashini ko'radi va tanlaydi (egasi, 2026-12-02). Ro'yxat serverdan
 * (`payMethods`); eski server bermasa — Click, oynasiz (avvalgidek).
 */
function PayAction({ order }: { order: CustomerAppOrderDetail }) {
  const { t, webApp } = useApp();
  const [busy, setBusy] = useState<'part' | 'full' | null>(null);
  const [result, setResult] = useState<CustomerAppPayResult | null>(null);
  const [choosing, setChoosing] = useState(false);
  const methods: CustomerPayMethod[] = order.payMethods ?? [{ id: 'click', state: 'ready' }];
  const [method, setMethod] = useState(() => methods.find((m) => m.state === 'ready')?.id ?? 'click');
  const viaRahmat = order.payProvider === 'rahmat';
  const dueAmount = order.advancePay && order.remaining <= 0 ? order.advancePay.amount : order.remaining;

  const payLabel = t(
    order.advancePay && order.remaining <= 0
      ? 'customerApp.pay.advanceButton'
      : 'customerApp.pay.mainButton',
    { amount: money(t, dueAmount) },
  );

  const open = (url: string) => {
    haptic(webApp, 'tap');
    if (webApp.openLink) webApp.openLink(url);
    else window.open(url, '_blank');
  };

  const request = async (full: boolean) => {
    setBusy(full ? 'full' : 'part');
    try {
      const r = await customerAppApi.pay(order.orderNumber, full);
      setResult(r);
      if (r.kind === 'link' && (full || r.amount + 0.5 >= r.remaining)) open(r.url);
      else if (r.kind !== 'link') haptic(webApp, 'error');
    } catch {
      setResult({ kind: 'unavailable' });
      haptic(webApp, 'error');
    } finally {
      setBusy(null);
    }
  };

  const partial =
    result?.kind === 'link' && result.amount + 0.5 < result.remaining ? result : null;

  return (
    <FloatingAction>
      {partial ? (
        <div className="ca-up space-y-2.5 rounded-3xl bg-(--card) p-4 shadow-(--shadow)">
          <p className="text-center text-[13.5px] text-(--muted)">
            {t('customerApp.pay.partial', { amount: money(t, partial.amount) })}
          </p>
          <PrimaryButton onClick={() => open(partial.url)}>
            <CreditCard className="size-5" />
            {t('customerApp.pay.part', { amount: money(t, partial.amount) })}
          </PrimaryButton>
          <PrimaryButton variant="soft" busy={busy === 'full'} onClick={() => void request(true)}>
            {t('customerApp.pay.all', { amount: money(t, partial.remaining) })}
          </PrimaryButton>
        </div>
      ) : (
        <>
          {order.advancePay && !result ? (
            <p className="mb-2 text-center text-[13.5px] text-(--muted)">
              {order.advancePay.inProgress
                ? t('customerApp.pay.inProgress', { amount: money(t, order.advancePay.amount) })
                : t('customerApp.pay.advanceAsked', { amount: money(t, order.advancePay.amount) })}
            </p>
          ) : null}
          {result && result.kind !== 'link' ? (
            <p className="mb-2 text-center text-[13.5px] text-(--muted)">
              {result.kind === 'in_progress'
                ? t('customerApp.pay.inProgress', { amount: money(t, result.amount) })
                : result.kind === 'gone'
                  ? t(result.paid ? 'customerApp.pay.paid' : 'customerApp.pay.gone')
                  : t('customerApp.pay.unavailable')}
            </p>
          ) : null}
          <PrimaryButton
            busy={busy !== null}
            onClick={() => {
              haptic(webApp, 'tap');
              // Eski server ro'yxat bermasa — avvalgidek to'g'ridan-to'g'ri Click.
              if (order.payMethods || viaRahmat) setChoosing(true);
              else void request(false);
            }}
          >
            <CreditCard className="size-5" />
            {payLabel}
          </PrimaryButton>
        </>
      )}
      {choosing && viaRahmat ? (
        <RahmatPaySheet
          amount={dueAmount}
          label={payLabel}
          busy={busy !== null}
          onClose={() => setChoosing(false)}
          onPay={() => {
            setChoosing(false);
            void request(false);
          }}
        />
      ) : choosing ? (
        <PayMethodSheet
          methods={methods}
          selected={method}
          amount={dueAmount}
          onClose={() => setChoosing(false)}
          onPick={setMethod}
          busy={busy !== null}
          onPay={() => {
            setChoosing(false);
            void request(false);
          }}
        />
      ) : null}
    </FloatingAction>
  );
}

/**
 * Rahmat: nima bilan to'lash mumkinligi, TANLOVSIZ. Karta yoki ilova Rahmat'ning
 * o'z sahifasida tanlanadi — shuning uchun belgilar tugma emas (egasi, 2027-01-02,
 * A variant). Rad etilgan: belgilar «To'lash» tugmasining ichida — uchtasi sig'adi,
 * qolganlari borligi bilinmaydi.
 */
function RahmatPaySheet({
  amount,
  label,
  busy,
  onClose,
  onPay,
}: {
  amount: number;
  label: string;
  busy: boolean;
  onClose: () => void;
  onPay: () => void;
}) {
  const { t } = useApp();
  return (
    <BottomSheet onClose={onClose}>
      <SheetHeader
        title={t('customerApp.pay.onlineTitle')}
        text={t('customerApp.pay.chooseAmount', { amount: money(t, amount) })}
        onClose={onClose}
      />
      <ul className="mt-2 grid grid-cols-4 gap-x-1 gap-y-4 rounded-[16px] bg-(--card-2) px-1 py-4">
        {RAHMAT_PAY_BRANDS.map((b) => (
          <li key={b.id} className="flex min-w-0 flex-col items-center gap-1.5">
            <img src={b.src} alt="" className="size-[46px] rounded-[12px]" draggable={false} />
            <span className="whitespace-nowrap text-[12px] font-medium">{b.name}</span>
          </li>
        ))}
      </ul>
      <p className="my-3.5 text-center text-[13px] text-(--muted)">{t('customerApp.pay.pickNext')}</p>
      <PrimaryButton busy={busy} onClick={onPay}>
        <CreditCard className="size-5" />
        {label}
      </PrimaryButton>
    </BottomSheet>
  );
}

/**
 * «Qanday to'laysiz?» — to'lash JARAYONIDA: mijoz bor tizimlarni ko'radi, birini
 * tanlaydi va shu oynadagi tugma bilan to'laydi (egasi, 2026-12-02). Rad etilgan
 * o'sha kuni: tugma ostida mayda xira logotiplar; tugma tepasidagi doimiy
 * «To'lov usuli» qatori — sahifani to'sib, «to'lov jarayonida ko'rish yaxshi» degan.
 * Tayyor emasi (`soon`) — o'z rangida, «Tez kunda» belgisi bilan, tanlanmaydi.
 */
function PayMethodSheet({
  methods,
  selected,
  amount,
  busy,
  onClose,
  onPick,
  onPay,
}: {
  methods: CustomerPayMethod[];
  selected: string;
  amount: number;
  busy: boolean;
  onClose: () => void;
  onPick: (id: string) => void;
  onPay: () => void;
}) {
  const { t, webApp } = useApp();
  return (
    <BottomSheet onClose={onClose}>
      <SheetHeader
        title={t('customerApp.pay.chooseTitle')}
        text={t('customerApp.pay.chooseAmount', { amount: money(t, amount) })}
        onClose={onClose}
      />
      <div className="mt-2 space-y-2.5" role="radiogroup">
        {methods.map((m) => {
          const ready = m.state === 'ready';
          const active = ready && m.id === selected;
          return (
            <button
              key={m.id}
              type="button"
              role="radio"
              aria-checked={active}
              aria-disabled={!ready}
              onClick={() => {
                if (!ready) {
                  haptic(webApp, 'error');
                  return;
                }
                haptic(webApp, 'tap');
                onPick(m.id);
              }}
              className={cn(
                'flex w-full items-center gap-3.5 rounded-[16px] border-2 p-2.5 text-left',
                ready && 'ca-press',
              )}
              style={{
                borderColor: active ? 'var(--accent)' : 'transparent',
                background: active ? 'var(--accent-soft)' : 'var(--card-2)',
              }}
            >
              <PayBrandLogo id={m.id} />
              <span className="min-w-0 flex-1 text-[15.5px] font-semibold">{payBrandName(m.id)}</span>
              {ready ? (
                <span
                  className="flex size-6 shrink-0 items-center justify-center rounded-full border-2"
                  style={
                    active
                      ? { background: 'var(--accent)', borderColor: 'var(--accent)', color: '#fff' }
                      : { borderColor: 'var(--line)' }
                  }
                >
                  {active ? <Check className="size-3.5" strokeWidth={3} /> : null}
                </span>
              ) : (
                <Chip tone="brand">{t('customerApp.pay.soon')}</Chip>
              )}
            </button>
          );
        })}
      </div>
      <PrimaryButton className="mt-4" busy={busy} onClick={onPay}>
        {t('customerApp.pay.payVia', { method: payBrandName(selected), amount: money(t, amount) })}
      </PrimaryButton>
    </BottomSheet>
  );
}

// ─── Kelayotgan xodim ──────────────────────────────────────────────────

/**
 * Haydovchi (usta) — ismi va raqami. Botdagi «yo'lga chiqdi» xabari bilan
 * bir ma'lumot: eshik oldidagi mijoz unga to'g'ridan-to'g'ri qo'ng'iroq
 * qila olsin (rahbar qarori).
 */
export function CourierCard({ courier, orderNumber }: { courier: CustomerAppCourier; orderNumber?: number }) {
  const { t, webApp } = useApp();
  const arrived = courier.state === 'arrived';
  return (
    <Card className="flex items-center gap-3.5">
      <span className="relative">
        <IconBadge icon={courier.kind === 'master' ? UserRound : Car} tone={arrived ? 'green' : 'brand'} size={48} />
        {!arrived ? (
          <span className="ca-pulse absolute -right-0.5 -top-0.5 size-3 rounded-full ring-2 ring-(--card)" style={{ background: 'var(--accent)' }} />
        ) : null}
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[12.5px] font-semibold text-(--muted)">
          {joinLabels([
            orderNumber ? t('customerApp.order.title', { number: orderNumber }) : null,
            courier.kind === 'master' ? t('customerApp.courier.master') : t('customerApp.courier.driver'),
          ])}
        </p>
        <p className="truncate text-[16px] font-bold">{courier.name}</p>
        <p className="text-[12.5px] text-(--muted)">
          {arrived
            ? t('customerApp.courier.arrived')
            : courier.eta
              ? t('customerApp.courier.eta', { eta: courier.eta })
              : t('customerApp.courier.coming')}
        </p>
      </div>
      {courier.phone ? (
        <a
          href={`tel:${courier.phone}`}
          onClick={() => haptic(webApp, 'tap')}
          aria-label={t('customerApp.courier.call')}
          className="ca-press flex size-12 shrink-0 items-center justify-center rounded-full text-white"
          style={{ background: 'var(--success)' }}
        >
          <Phone className="size-5" />
        </a>
      ) : null}
    </Card>
  );
}

const REASON_LABEL: Record<CustomerAppRatingReason, string> = {
  late: 'ratingReasons.late',
  stain: 'ratingReasons.stain',
  damaged: 'ratingReasons.damaged',
  service: 'ratingReasons.service',
  price: 'ratingReasons.price',
  other: 'ratingReasons.other',
};

// ─── Baho ──────────────────────────────────────────────────────────────

/** Tanlash mumkin bo'lgan buyumlar — tirik va id'si bor (eski serverda yo'q). */
function pickableItems(order: CustomerAppOrderDetail) {
  return order.items.filter((i): i is typeof i & { id: string } => !!i.id && !i.terminal);
}

/**
 * «Qaysi buyumda muammo?» — botdagi savol bilan bir xil: faqat bir nechta
 * buyum bo'lsa; hech biri tanlanmasa — hammasida.
 */
function ItemChips({
  order,
  value,
  onChange,
}: {
  order: CustomerAppOrderDetail;
  value: string[];
  onChange: (ids: string[]) => void;
}) {
  const { t, webApp } = useApp();
  const items = pickableItems(order);
  if (items.length < 2) return null;
  const chip = (on: boolean) =>
    on ? { background: 'var(--accent)', color: '#fff' } : { background: 'var(--card-2)' };
  return (
    <div>
      <p className="mb-2 text-[14px] font-semibold">{t('customerApp.rate.itemQ')}</p>
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => {
            onChange([]);
            haptic(webApp, 'select');
          }}
          className="ca-press rounded-full px-3.5 py-2 text-[13.5px] font-semibold"
          style={chip(value.length === 0)}
        >
          {t('customerApp.rate.itemAll')}
        </button>
        {items.map((i, n) => {
          const on = value.includes(i.id);
          return (
            <button
              key={i.id}
              type="button"
              onClick={() => {
                onChange(on ? value.filter((x) => x !== i.id) : [...value, i.id]);
                haptic(webApp, 'select');
              }}
              className="ca-press rounded-full px-3.5 py-2 text-left text-[13.5px] font-semibold"
              style={chip(on)}
            >
              {n + 1}. {i.name}
              {i.measure ? <span className="font-normal opacity-80">, {i.measure}</span> : null}
            </button>
          );
        })}
      </div>
    </div>
  );
}

function ReasonChips({
  value,
  onChange,
  label,
}: {
  value: CustomerAppRatingReason | null;
  onChange: (r: CustomerAppRatingReason | null) => void;
  label: string;
}) {
  const { t, webApp } = useApp();
  return (
    <div>
      <p className="mb-2 text-[14px] font-semibold">{label}</p>
      {/* Botdagi sabab tugmalari bilan bir ro'yxat — «Natijalar» sabablari shundan. */}
      <div className="flex flex-wrap gap-2">
        {CUSTOMER_APP_RATING_REASONS.map((r) => (
          <button
            key={r}
            type="button"
            onClick={() => {
              onChange(value === r ? null : r);
              haptic(webApp, 'select');
            }}
            className="ca-press rounded-full px-3.5 py-2 text-[13.5px] font-semibold"
            style={
              value === r
                ? { background: 'var(--accent)', color: '#fff' }
                : { background: 'var(--card-2)' }
            }
          >
            {t(REASON_LABEL[r])}
          </button>
        ))}
      </div>
    </div>
  );
}

/** Past bahoda (1–3) izoh so'raladi — rahbar sababsiz xabar olmasin. */
const LOW_RATING_MAX = 3;

function RateCard({ order }: { order: CustomerAppOrderDetail }) {
  const { t, webApp, locale } = useApp();
  const qc = useQueryClient();
  const [stars, setStars] = useState(0);
  const [comment, setComment] = useState('');
  const [reason, setReason] = useState<CustomerAppRatingReason | null>(null);
  const [itemIds, setItemIds] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const low = stars > 0 && stars <= LOW_RATING_MAX;

  const send = async () => {
    setBusy(true);
    setFailed(false);
    try {
      await customerAppApi.rate(
        order.orderNumber,
        stars,
        comment.trim() || null,
        low ? reason : null,
        low ? itemIds : [],
      );
      haptic(webApp, 'success');
      await Promise.all([
        qc.invalidateQueries({ queryKey: orderKey(order.orderNumber, locale) }),
        qc.invalidateQueries({ queryKey: overviewKey(locale) }),
      ]);
    } catch {
      haptic(webApp, 'error');
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className="text-center">
      <p className="text-[18px] font-extrabold">{t('customerApp.rate.title')}</p>
      <p className="mt-1 text-[13.5px] text-(--muted)">{t('customerApp.rate.subtitle')}</p>
      <div className="mt-4 flex justify-center gap-1.5">
        {[1, 2, 3, 4, 5].map((s) => (
          <button
            key={s}
            type="button"
            aria-label={String(s)}
            onClick={() => {
              setStars(s);
              haptic(webApp, 'select');
            }}
            className="ca-press p-0.5"
          >
            <Star
              className="size-11 transition-all"
              style={
                s <= stars
                  ? { fill: '#fbbf24', color: '#f59e0b', filter: 'drop-shadow(0 4px 10px rgba(245,158,11,.45))' }
                  : { color: 'var(--card-2)', fill: 'var(--card-2)' }
              }
            />
          </button>
        ))}
      </div>
      {stars > 0 ? (
        <div className="ca-up mt-4 space-y-3 text-left">
          {low ? (
            <>
              <ItemChips order={order} value={itemIds} onChange={setItemIds} />
              <ReasonChips value={reason} onChange={setReason} label={t('customerApp.rate.reasonQ')} />
            </>
          ) : null}
          <textarea
            value={comment}
            onChange={(e) => setComment(e.target.value.slice(0, 1000))}
            rows={3}
            placeholder={
              stars <= LOW_RATING_MAX
                ? t('customerApp.rate.lowPlaceholder')
                : t('customerApp.rate.highPlaceholder')
            }
            className="w-full resize-none rounded-[16px] bg-(--card-2) px-4 py-3 text-[15px] outline-none placeholder:text-(--muted)"
          />
          <PrimaryButton busy={busy} onClick={() => void send()}>
            {t('customerApp.rate.send')}
          </PrimaryButton>
          {failed ? (
            <p className="text-center text-[13px] text-[#f43f5e]">{t('customerApp.error')}</p>
          ) : null}
        </div>
      ) : null}
    </Card>
  );
}

function RatedCard({ order }: { order: CustomerAppOrderDetail }) {
  const { t } = useApp();
  if (!order.rating) return null;
  return (
    <Card>
      <div className="flex items-center justify-between gap-3">
        <p className="text-[15px] font-bold">{t('customerApp.rate.yours')}</p>
        <span className="flex gap-0.5">
          {[1, 2, 3, 4, 5].map((s) => (
            <Star
              key={s}
              className="size-5"
              style={
                s <= order.rating!.stars
                  ? { fill: '#fbbf24', color: '#f59e0b' }
                  : { color: 'var(--card-2)', fill: 'var(--card-2)' }
              }
            />
          ))}
        </span>
      </div>
      {order.rating.comment ? (
        <p className="mt-2 text-[14px] text-(--muted)">«{order.rating.comment}»</p>
      ) : null}
    </Card>
  );
}


/**
 * «Shikoyat qilish» — baho qo'yilgandan keyin ham (yakunlanganidan 30 kun
 * ichida). Botdagi tugma bilan bir yo'l: shikoyat rahbarga boradi, baho
 * «Shikoyatim bor» (1) bo'ladi. Sabab yoki izohsiz yuborilmaydi.
 */
function ComplaintCard({ order }: { order: CustomerAppOrderDetail }) {
  const { t, webApp, locale } = useApp();
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState<CustomerAppRatingReason | null>(null);
  const [itemIds, setItemIds] = useState<string[]>([]);
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [sent, setSent] = useState(false);

  if (sent) {
    return (
      <Card className="flex items-start gap-3">
        <IconBadge icon={CircleCheck} tone="green" />
        <div>
          <p className="text-[15px] font-bold">{t('customerApp.complaint.sentTitle')}</p>
          <p className="mt-0.5 text-[13.5px] text-(--muted)">{t('customerApp.complaint.sentText')}</p>
        </div>
      </Card>
    );
  }
  if (!open) {
    return (
      <PrimaryButton
        variant="soft"
        onClick={() => {
          setOpen(true);
          haptic(webApp, 'select');
        }}
      >
        <TriangleAlert className="size-5" />
        {t('customerApp.complaint.button')}
      </PrimaryButton>
    );
  }

  const canSend = !!reason || !!comment.trim();
  const send = async () => {
    setBusy(true);
    setFailed(false);
    try {
      await customerAppApi.complain(order.orderNumber, reason, comment.trim() || null, itemIds);
      haptic(webApp, 'success');
      setSent(true);
      await Promise.all([
        qc.invalidateQueries({ queryKey: orderKey(order.orderNumber, locale) }),
        qc.invalidateQueries({ queryKey: overviewKey(locale) }),
      ]);
    } catch {
      haptic(webApp, 'error');
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className="ca-up space-y-3">
      <div>
        <p className="text-[18px] font-extrabold">{t('customerApp.complaint.title')}</p>
        <p className="mt-1 text-[13.5px] text-(--muted)">{t('customerApp.complaint.subtitle')}</p>
      </div>
      <ItemChips order={order} value={itemIds} onChange={setItemIds} />
      <ReasonChips value={reason} onChange={setReason} label={t('customerApp.rate.reasonQ')} />
      <textarea
        value={comment}
        onChange={(e) => setComment(e.target.value.slice(0, 1000))}
        rows={3}
        placeholder={t('customerApp.rate.lowPlaceholder')}
        className="w-full resize-none rounded-[16px] bg-(--card-2) px-4 py-3 text-[15px] outline-none placeholder:text-(--muted)"
      />
      <PrimaryButton busy={busy} disabled={!canSend} onClick={() => void send()}>
        {t('customerApp.complaint.send')}
      </PrimaryButton>
      <button
        type="button"
        onClick={() => setOpen(false)}
        className="block w-full text-center text-[14px] font-semibold text-(--muted)"
      >
        {t('customerApp.complaint.cancel')}
      </button>
      {failed ? (
        <p className="text-center text-[13px] text-[#f43f5e]">{t('customerApp.error')}</p>
      ) : null}
    </Card>
  );
}

/**
 * Bir xil buyumlar (nom, o'lcham, narx, holat) BITTA qatorga — «Gilam × 2»,
 * summa qo'shiladi. Ilgari har gilam alohida qator edi va ro'yxat sanoqsiz
 * takrorlanardi (foydalanuvchi: «sanoq bilan ko'rsatilsin»).
 */

/** Mehmon (raqamsiz) — «Kirish» kartasi; mijoz — odatiy ekran. */
export function OrdersTab() {
  const { guest, t } = useApp();
  return guest ? <GuestScreen tab title={t('customerApp.orders.title')} cardTitle={t('customerApp.signIn.ordersTitle')} cardText={t('customerApp.signIn.ordersText')} icon={Package} /> : <OrdersTabInner />;
}

/** Mehmon (raqamsiz) — «Kirish» kartasi; mijoz — odatiy ekran. */
export function OrderScreen() {
  const { guest, t } = useApp();
  return guest ? <GuestScreen title={t('customerApp.orders.title')} cardTitle={t('customerApp.signIn.ordersTitle')} cardText={t('customerApp.signIn.ordersText')} icon={Package} /> : <OrderScreenInner />;
}
