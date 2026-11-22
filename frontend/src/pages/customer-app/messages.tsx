import { useCallback, useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, CalendarClock, CircleCheck, MapPin, Package, Truck, Wallet, CheckCheck, type LucideIcon } from 'lucide-react';
import { customerAppApi, type CustomerAppMessage } from '@/modules/customer-app';
import { overviewKey } from './orders';
import { LIVE_REFRESH, Retry, dayLabel, haptic, useApp, useBackButton, type T } from './shared';
import { EmptyCard, Hero, IconBadge, Reveal, ScreenSkeleton } from './ui';

export const messagesKey = (locale: string) => ['customer-app', 'messages', locale];

const KIND: Record<string, { icon: LucideIcon; tone: 'brand' | 'green' | 'red' | 'amber' | 'slate' }> = {
  on_way: { icon: Truck, tone: 'brand' },
  arrived: { icon: MapPin, tone: 'brand' },
  ready: { icon: CircleCheck, tone: 'green' },
  pickup_reminder: { icon: Package, tone: 'green' },
  schedule: { icon: CalendarClock, tone: 'slate' },
  done: { icon: CheckCheck, tone: 'amber' },
  debt: { icon: Wallet, tone: 'red' },
  request: { icon: Bell, tone: 'slate' },
  opened: { icon: Package, tone: 'brand' },
};

/** Toshkent kuni kaliti — guruhlash uchun. */
const dayKey = (iso: string) => new Date(new Date(iso).getTime() + 5 * 3_600_000).toISOString().slice(0, 10);
const timeOf = (iso: string) => {
  const d = new Date(new Date(iso).getTime() + 5 * 3_600_000);
  return `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`;
};

function groupLabel(t: T, key: string, sample: string, locale: Parameters<typeof dayLabel>[1]): string {
  const today = dayKey(new Date().toISOString());
  const yesterday = dayKey(new Date(Date.now() - 86_400_000).toISOString());
  if (key === today) return t('customerApp.messages.today');
  if (key === yesterday) return t('customerApp.messages.yesterday');
  return dayLabel(sample, locale);
}

/**
 * Xabarlar — botda yuborilgan har xabar shu yerda ham (Telegram qabul qilgan
 * nusxasi): kunlar bo'yicha, turi belgi bilan, bosilsa buyurtma ochiladi.
 * Ochilganda hammasi o'qilgan bo'ladi; shu ko'rinishda yangilari nuqta bilan.
 */
export function MessagesScreen() {
  const { t, locale, go, webApp } = useApp();
  const qc = useQueryClient();
  const back = useCallback(() => go(), [go]);
  useBackButton(back);
  const { data, isError, refetch } = useQuery({
    queryKey: messagesKey(locale),
    queryFn: () => customerAppApi.messages(locale),
    ...LIVE_REFRESH,
  });
  // Ochilgan paytdagi o'qilmaganlar — belgi shu ko'rinishda qoladi.
  const [fresh, setFresh] = useState<Set<string> | null>(null);
  if (data && fresh === null) setFresh(new Set(data.items.filter((m) => !m.read).map((m) => m.id)));

  const unread = data?.unread ?? 0;
  useEffect(() => {
    if (!unread) return;
    void customerAppApi.readMessages().then(() => {
      void qc.invalidateQueries({ queryKey: overviewKey(locale) });
      void qc.invalidateQueries({ queryKey: messagesKey(locale) });
    });
  }, [unread, qc, locale]);

  if (isError && !data) return <Retry t={t} onRetry={() => void refetch()} />;
  if (!data) return <ScreenSkeleton />;

  const groups: { key: string; items: CustomerAppMessage[] }[] = [];
  for (const m of data.items) {
    const key = dayKey(m.at);
    const last = groups[groups.length - 1];
    if (last?.key === key) last.items.push(m);
    else groups.push({ key, items: [m] });
  }

  return (
    <div className="pb-16">
      <Hero className="pb-10">
        <h1 className="text-[28px] font-extrabold tracking-tight">{t('customerApp.messages.title')}</h1>
        <p className="mt-1 text-[14px] text-white/85">{t('customerApp.messages.lead')}</p>
      </Hero>
      {/* Ro'yxat to'lqindan pastda boshlanadi — birinchi kun sarlavhasi yashil fonga tushmasin. */}
      <div className="relative z-10 mx-auto mt-4 max-w-lg space-y-4 px-4">
        {groups.length === 0 ? (
          <EmptyCard scene="messagesEmpty" title={t('customerApp.messages.empty')} text={t('customerApp.messages.emptyText')} />
        ) : (
          groups.map((g, gi) => (
            <Reveal key={g.key} delay={gi * 40}>
              <p className="mb-2 px-1.5 text-[12.5px] font-bold uppercase tracking-wider text-(--muted)">
                {groupLabel(t, g.key, g.items[0].at, locale)}
              </p>
              <div className="space-y-2">
                {g.items.map((m) => {
                  const k = KIND[m.kind] ?? { icon: Bell, tone: 'slate' as const };
                  const isNew = fresh?.has(m.id) ?? false;
                  const facts = m.facts.filter(([, v]) => v).map(([l, v]) => `${l}: ${v}`);
                  return (
                    <button
                      key={m.id}
                      type="button"
                      disabled={!m.orderNumber}
                      onClick={() => {
                        if (!m.orderNumber) return;
                        haptic(webApp, 'tap');
                        go(`o/${m.orderNumber}`);
                      }}
                      className="ca-press flex w-full gap-3 rounded-[16px] bg-(--card) p-3.5 text-left shadow-(--shadow) disabled:opacity-100"
                    >
                      <IconBadge icon={k.icon} tone={k.tone} size={42} />
                      <span className="min-w-0 flex-1">
                        <span className="flex items-start justify-between gap-2">
                          <span className={isNew ? 'text-[15px] font-extrabold leading-snug' : 'text-[15px] font-semibold leading-snug'}>
                            {m.title}
                          </span>
                          <span className="flex shrink-0 items-center gap-1.5 pt-0.5 text-[12px] tabular-nums text-(--muted)">
                            {timeOf(m.at)}
                            {isNew ? <span className="size-2 rounded-full" style={{ background: 'var(--accent)' }} /> : null}
                          </span>
                        </span>
                        {facts.length ? (
                          <span className="mt-1 block text-[13px] leading-snug text-(--muted)">{facts.join(' · ')}</span>
                        ) : null}
                        {m.note ? <span className="mt-1 block text-[12.5px] leading-snug text-(--muted)">{m.note}</span> : null}
                      </span>
                    </button>
                  );
                })}
              </div>
            </Reveal>
          ))
        )}
        <p className="px-4 pt-1 text-center text-[12px] leading-snug text-(--muted)">{t('customerApp.messages.footer')}</p>
      </div>
    </div>
  );
}
