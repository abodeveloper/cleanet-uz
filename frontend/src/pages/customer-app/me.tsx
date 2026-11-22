import { useCallback, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import {
  Clock,
  Globe,
  History,
  Home,
  Images,
  MapPin,
  MessageCircle,
  ReceiptText,
  Star,
  Wallet,
} from 'lucide-react';
import { formatPhoneDisplay } from '@/lib/phone';
import { customerAppApi, type CustomerAppOverview } from '@/modules/customer-app';
import { useCatalog } from './info';
import { overviewKey } from './orders';
import { CenterNote, LIVE_REFRESH, Retry, dayLabel, haptic, money, useApp, useBackButton } from './shared';
import { Card, Chip, Divider, Hero, IconBadge, Reveal, Row, ScreenSkeleton } from './ui';

/**
 * «Men» — mijozning hamma bo'limi bir joyda: buyurtmalar tarixi, baholar,
 * to'lovlar, manzillar, til, korxona (ishlar, aloqa, savol berish). Mijoz
 * rasmi ATAYLAB yo'q — ismi va raqami yetarli (kelishilgan).
 */
export function MeTab() {
  const { t, locale, go, webApp, setLocale } = useApp();
  const { data, isError, refetch } = useQuery({
    queryKey: overviewKey(locale),
    queryFn: () => customerAppApi.overview(locale),
    ...LIVE_REFRESH,
  });
  const { data: catalog } = useCatalog();
  const { data: payments } = useQuery({
    queryKey: ['customer-app', 'payments'],
    queryFn: () => customerAppApi.payments(),
  });
  const [switching, setSwitching] = useState(false);
  // Fondagi yangilash yiqilsa ham bor ma'lumot qoladi — Retry faqat ma'lumot yo'q bo'lsa.
  if (isError && !data) return <Retry t={t} onRetry={() => void refetch()} />;
  if (!data) return <ScreenSkeleton />;

  const toRate = data.orders.filter((o) => o.canRate).length;
  const closed = data.orders.filter((o) => o.closed).length;
  const last = payments?.[0];
  const since = data.customer.since ? new Date(data.customer.since).getFullYear() : null;
  const openBot = () => {
    haptic(webApp, 'tap');
    const link = data.company.botLink;
    if (link && webApp.openTelegramLink) webApp.openTelegramLink(link);
    else webApp.close();
  };
  const switchLocale = async () => {
    const next = locale === 'ru' ? 'uz' : 'ru';
    setSwitching(true);
    try {
      await customerAppApi.setLocale(next);
      haptic(webApp, 'success');
      setLocale(next);
    } finally {
      setSwitching(false);
    }
  };

  return (
    <div className="pb-32">
      <Hero className="pb-20">
        <p className="text-[13px] font-medium text-white/80">
          {since
            ? t('customerApp.me.since', { company: data.company.name, year: since })
            : data.company.name}
        </p>
        <h1 className="mt-1 text-[26px] font-extrabold tracking-tight text-white">{data.customer.fullName}</h1>
        {data.customer.phone ? (
          <p className="mt-0.5 text-[14px] text-white/85">{formatPhoneDisplay(data.customer.phone)}</p>
        ) : null}
      </Hero>
      <div className="relative z-10 mx-auto -mt-12 max-w-lg space-y-5 px-4">
        <Reveal>
          <MoneySummary data={data} />
        </Reveal>

        <Group title={t('customerApp.me.groupOrders')}>
          <Row
            onClick={() => go('orders?tab=history')}
            before={<IconBadge icon={History} size={40} />}
            title={t('customerApp.me.history')}
            after={closed ? <span className="text-[13.5px] text-(--muted)">{closed}</span> : null}
            chevron
          />
          <Divider />
          <Row
            onClick={() => go('orders?tab=history')}
            before={<IconBadge icon={Star} tone="amber" size={40} />}
            title={t('customerApp.me.ratings')}
            after={toRate ? <Chip tone="warning">{t('customerApp.me.ratingsWaiting', { count: toRate })}</Chip> : null}
            chevron
          />
        </Group>

        <Group title={t('customerApp.me.groupMoney')}>
          <Row
            onClick={() => go('payments')}
            before={<IconBadge icon={Wallet} tone="green" size={40} />}
            title={t('customerApp.me.payments')}
            subtitle={
              last
                ? t('customerApp.me.paymentsLast', { amount: money(t, last.amount), date: dayLabel(last.at, locale) })
                : undefined
            }
            chevron
          />
        </Group>

        <Group title={t('customerApp.me.groupMine')}>
          <Row
            onClick={() => go('addresses')}
            before={<IconBadge icon={MapPin} size={40} />}
            title={t('customerApp.me.addresses')}
            subtitle={data.addresses?.length ? data.addresses[0].address : undefined}
            chevron
          />
          <Divider />
          <Row
            onClick={() => void (switching ? null : switchLocale())}
            before={<IconBadge icon={Globe} size={40} />}
            title={t('customerApp.me.language')}
            after={
              <span className="text-[13.5px] font-semibold text-(--accent)">
                {locale === 'ru' ? 'Русский' : 'O‘zbekcha'}
              </span>
            }
          />
        </Group>

        <Group title={data.company.name}>
          <Row
            onClick={() => go('works')}
            before={<IconBadge icon={Images} size={40} />}
            title={t('customerApp.works.title')}
            subtitle={catalog?.portfolio.length ? t('customerApp.works.count', { count: catalog.portfolio.length }) : undefined}
            chevron
          />
          <Divider />
          <Row
            onClick={() => go('contact')}
            before={<IconBadge icon={Clock} size={40} />}
            title={t('customerApp.me.contact')}
            subtitle={catalog?.contact.hours ?? undefined}
            chevron
          />
          <Divider />
          <Row
            onClick={openBot}
            before={<IconBadge icon={MessageCircle} size={40} />}
            title={t('customerApp.ask.title')}
            subtitle={t('customerApp.ask.text')}
            chevron
          />
        </Group>
      </div>
    </div>
  );
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <Reveal>
      <p className="mb-2 px-1.5 text-[12.5px] font-bold uppercase tracking-wider text-(--muted)">{title}</p>
      <Card className="px-4 py-1">{children}</Card>
    </Reveal>
  );
}

function MoneySummary({ data }: { data: CustomerAppOverview }) {
  const { t } = useApp();
  const { debt, debtDue, openDue } = data.account;
  return (
    <div className="grid grid-cols-2 gap-2.5">
      <Card className="p-3.5">
        <p className="text-[12.5px] text-(--muted)">{t('customerApp.account.debt')}</p>
        <p className="mt-1 text-[19px] font-extrabold tabular-nums" style={{ color: debt > 0 ? 'var(--danger)' : undefined }}>
          {debt > 0 ? money(t, debt) : t('customerApp.me.none')}
        </p>
        {debt > 0 && debtDue ? <p className="mt-0.5 text-[12px] text-(--muted)">{t('customerApp.me.until', { due: debtDue })}</p> : null}
      </Card>
      <Card className="p-3.5">
        <p className="text-[12.5px] text-(--muted)">{t('customerApp.account.openDueTitle')}</p>
        <p className="mt-1 text-[19px] font-extrabold tabular-nums">{openDue > 0 ? money(t, openDue) : t('customerApp.me.none')}</p>
      </Card>
    </div>
  );
}


const TYPE_KEYS: Record<string, string> = {
  order: 'customerApp.payments.type.order',
  advance: 'customerApp.payments.type.advance',
  debt_repayment: 'customerApp.payments.type.debt',
};
const METHOD_KEYS: Record<string, string> = {
  cash: 'customerApp.payments.method.cash',
  click: 'customerApp.payments.method.click',
};

/** To'lovlarim — o'z buyurtmalari bo'yicha, eng yangisi tepada. */
export function PaymentsScreen() {
  const { t, locale, go } = useApp();
  const back = useCallback(() => go('me'), [go]);
  useBackButton(back);
  const { data, isError, refetch } = useQuery({
    queryKey: ['customer-app', 'payments'],
    queryFn: () => customerAppApi.payments(),
  });
  // Fondagi yangilash yiqilsa ham bor ma'lumot qoladi — Retry faqat ma'lumot yo'q bo'lsa.
  if (isError && !data) return <Retry t={t} onRetry={() => void refetch()} />;
  if (!data) return <ScreenSkeleton />;
  return (
    <div className="pb-16">
      <Hero className="pb-16">
        <h1 className="text-[28px] font-extrabold tracking-tight text-white">{t('customerApp.me.payments')}</h1>
      </Hero>
      <div className="relative z-10 mx-auto -mt-10 max-w-lg px-4">
        {data.length === 0 ? (
          <Card>
            <CenterNote>{t('customerApp.payments.empty')}</CenterNote>
          </Card>
        ) : (
          <Card className="px-4 py-1">
            {data.map((p, i) => (
              <div key={p.id}>
                {i > 0 ? <Divider /> : null}
                <Row
                  onClick={() => go(`o/${p.orderNumber}`)}
                  before={<IconBadge icon={ReceiptText} tone={p.status === 'refunded' ? 'slate' : 'green'} size={40} />}
                  title={t(TYPE_KEYS[p.type] ?? 'customerApp.payments.type.order', { number: p.orderNumber })}
                  subtitle={[
                    dayLabel(p.at, locale),
                    METHOD_KEYS[p.method] ? t(METHOD_KEYS[p.method]) : null,
                    p.status === 'pending'
                      ? t('customerApp.payments.pending')
                      : p.status === 'refunded'
                        ? t('customerApp.payments.refunded')
                        : null,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                  after={
                    <span className="text-[15px] font-bold tabular-nums" style={p.status === 'refunded' ? { textDecoration: 'line-through', color: 'var(--muted)' } : undefined}>
                      {money(t, p.amount)}
                    </span>
                  }
                />
              </div>
            ))}
          </Card>
        )}
      </div>
    </div>
  );
}

/** Manzillarim — kartadagi va oldingi buyurtmalardagi manzillar (o'qish). */
export function AddressesScreen() {
  const { t, locale, go } = useApp();
  const back = useCallback(() => go('me'), [go]);
  useBackButton(back);
  const { data, isError, refetch } = useQuery({
    queryKey: overviewKey(locale),
    queryFn: () => customerAppApi.overview(locale),
  });
  // Fondagi yangilash yiqilsa ham bor ma'lumot qoladi — Retry faqat ma'lumot yo'q bo'lsa.
  if (isError && !data) return <Retry t={t} onRetry={() => void refetch()} />;
  if (!data) return <ScreenSkeleton />;
  const list = data.addresses ?? [];
  return (
    <div className="pb-16">
      <Hero className="pb-16">
        <h1 className="text-[28px] font-extrabold tracking-tight text-white">{t('customerApp.me.addresses')}</h1>
        <p className="mt-1 text-[14px] text-white/85">{t('customerApp.addresses.hint')}</p>
      </Hero>
      <div className="relative z-10 mx-auto -mt-10 max-w-lg px-4">
        {list.length === 0 ? (
          <Card>
            <CenterNote>{t('customerApp.addresses.empty')}</CenterNote>
          </Card>
        ) : (
          <Card className="px-4 py-1">
            {list.map((a, i) => (
              <div key={a.key}>
                {i > 0 ? <Divider /> : null}
                <Row
                  before={<IconBadge icon={a.kind === 'home' ? Home : MapPin} size={40} />}
                  title={a.kind === 'home' ? t('customerApp.addresses.home') : t('customerApp.addresses.previous')}
                  subtitle={a.address}
                />
              </div>
            ))}
          </Card>
        )}
      </div>
    </div>
  );
}
