import { GuestScreen } from './sign-in';
import { useCallback, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, CalendarClock, Gift, ChevronRight, CircleCheck, CircleX, HeartHandshake, MapPin, Package, Send, Truck, Undo2, Wallet, CheckCheck, X, type LucideIcon } from 'lucide-react';
import { customerAppApi, type CustomerAppMessage, type CustomerAppMessages } from '@/modules/customer-app';
import { joinLabels, savedNote } from '@/modules/text/join-text';
import { overviewKey } from './orders';
import { LIVE_REFRESH, Retry, dateTimeLabel, dayLabel, haptic, useApp, useBackButton, type T } from './shared';
import { BottomSheet, EmptyCard, Hero, IconBadge, PrimaryButton, Reveal, ScreenSkeleton } from './ui';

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
  cancelled: { icon: CircleX, tone: 'slate' },
  refund: { icon: Undo2, tone: 'green' },
  paid: { icon: Wallet, tone: 'green' },
  received: { icon: Send, tone: 'brand' },
  welcome: { icon: HeartHandshake, tone: 'brand' },
  gift: { icon: Gift, tone: 'green' },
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
 * Xabarlar — mijozga yuborilgan har xabar (bot chati nusxasi, Telegram'siz
 * mijozda ham): kunlar bo'yicha, bir kunniki BITTA kartada, turi belgi bilan.
 * O'qildi — BOSILGANDA (bittasi) yoki «Hammasini o'qildi»: ilgari ekran
 * ochilishi bilan hammasi o'qilgan bo'lib qolardi, mijoz qaysi birini
 * ko'rganini bilib bo'lmasdi (egasi, 2026-12-02). Bir buyurtmaning eskirgan
 * vaqt xabari so'nik — eng yangisi to'g'ri.
 */
function MessagesScreenInner() {
  const { t, locale, go, webApp } = useApp();
  const qc = useQueryClient();
  const back = useCallback(() => go(), [go]);
  useBackButton(back);
  const [onlyUnread, setOnlyUnread] = useState(false);
  const [opened, setOpened] = useState<string | null>(null);
  const { data, isError, refetch } = useQuery({
    queryKey: messagesKey(locale),
    queryFn: () => customerAppApi.messages(locale),
    ...LIVE_REFRESH,
  });

  // Darhol belgilaymiz (javobni kutmasdan), keyin qo'ng'iroqcha soni yangilanadi.
  const markRead = (ids?: string[]) => {
    qc.setQueryData<CustomerAppMessages>(messagesKey(locale), (d) => {
      if (!d) return d;
      const hit = (m: CustomerAppMessage) => !m.read && (!ids || ids.includes(m.id));
      const n = d.items.filter(hit).length;
      return { unread: Math.max(0, d.unread - n), items: d.items.map((m) => (hit(m) ? { ...m, read: true } : m)) };
    });
    void customerAppApi.readMessages(ids).finally(() => {
      void qc.invalidateQueries({ queryKey: overviewKey(locale) });
    });
  };

  if (isError && !data) return <Retry t={t} onRetry={() => void refetch()} />;
  if (!data) return <ScreenSkeleton />;

  const unread = data.items.filter((m) => !m.read).length;
  // Bir buyurtmaning vaqt xabarlari: ro'yxat eng yangisidan boshlanadi —
  // birinchisidan keyingilari eskirgan.
  const stale = new Set<string>();
  const seenSchedule = new Set<number>();
  for (const m of data.items) {
    if (m.kind !== 'schedule' || !m.orderNumber) continue;
    if (seenSchedule.has(m.orderNumber)) stale.add(m.id);
    else seenSchedule.add(m.orderNumber);
  }

  const openedMessage = opened ? data.items.find((m) => m.id === opened) ?? null : null;
  const shown = onlyUnread ? data.items.filter((m) => !m.read) : data.items;
  const groups: { key: string; items: CustomerAppMessage[] }[] = [];
  for (const m of shown) {
    const key = dayKey(m.at);
    const last = groups[groups.length - 1];
    if (last?.key === key) last.items.push(m);
    else groups.push({ key, items: [m] });
  }

  const chip = (on: boolean, label: string, onClick: () => void) => (
    <button
      type="button"
      onClick={() => {
        haptic(webApp, 'tap');
        onClick();
      }}
      className="ca-press h-9 whitespace-nowrap rounded-full px-3.5 text-[13.5px] font-bold"
      style={on ? { background: 'var(--accent)', color: '#fff' } : { background: 'var(--card)', boxShadow: 'var(--shadow)' }}
    >
      {label}
    </button>
  );

  return (
    <div className="pb-16">
      <Hero className="pb-10">
        <div className="flex items-center justify-between gap-3">
          <h1 className="text-[28px] font-extrabold tracking-tight">{t('customerApp.messages.title')}</h1>
          {/* Sarlavha yonida — filtr qatoriga sig'masdi (375px da ikki qatorga bo'linardi). */}
          {unread ? (
            <button
              type="button"
              onClick={() => {
                haptic(webApp, 'tap');
                markRead();
              }}
              className="ca-press flex h-9 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-white/20 px-3.5 text-[13px] font-bold text-white"
            >
              <CheckCheck className="size-4" />
              {t('customerApp.messages.markAll')}
            </button>
          ) : null}
        </div>
      </Hero>
      {/* Ro'yxat to'lqindan pastda boshlanadi — birinchi kun sarlavhasi rangli fonga tushmasin. */}
      <div className="relative z-10 mx-auto mt-4 max-w-lg space-y-4 px-4">
        {data.items.length ? (
          <div className="flex items-center gap-2">
            {chip(!onlyUnread, t('customerApp.messages.all'), () => setOnlyUnread(false))}
            {chip(onlyUnread, unread ? t('customerApp.messages.unreadCount', { count: unread }) : t('customerApp.messages.unread'), () => setOnlyUnread(true))}
          </div>
        ) : null}
        {data.items.length === 0 ? (
          <EmptyCard scene="messagesEmpty" title={t('customerApp.messages.empty')} text={t('customerApp.messages.emptyText')} />
        ) : groups.length === 0 ? (
          // Bo'sh panel buzilgandek ko'rinadi — «hammasi o'qilgan» tugallangandek.
          <div className="flex flex-col items-center px-6 py-12 text-center">
            <span className="flex size-16 items-center justify-center rounded-full" style={{ background: 'var(--success-soft)' }}>
              <CheckCheck className="size-7" style={{ color: 'var(--success)' }} />
            </span>
            <p className="mt-3 text-[16px] font-extrabold">{t('customerApp.messages.noUnread')}</p>
            <p className="mt-1 text-[13.5px] leading-snug text-(--muted)">{t('customerApp.messages.noUnreadText')}</p>
          </div>
        ) : (
          groups.map((g, gi) => (
            <Reveal key={g.key} delay={gi * 40}>
              <p className="mb-2 px-1.5 text-[12.5px] font-bold uppercase tracking-wider text-(--muted)">
                {groupLabel(t, g.key, g.items[0].at, locale)}
              </p>
              <div className="overflow-hidden rounded-[18px] bg-(--card) shadow-(--shadow)">
                {g.items.map((m, i) => (
                  <MessageRow
                    key={m.id}
                    m={m}
                    first={i === 0}
                    stale={stale.has(m.id)}
                    onOpen={() => {
                      haptic(webApp, 'tap');
                      if (!m.read) markRead([m.id]);
                      setOpened(m.id);
                    }}
                  />
                ))}
              </div>
            </Reveal>
          ))
        )}
      </div>
      {openedMessage ? (
        <MessageSheet
          m={openedMessage}
          stale={stale.has(openedMessage.id)}
          onClose={() => setOpened(null)}
          onGo={(target) => {
            setOpened(null);
            go(target);
          }}
        />
      ) : null}
    </div>
  );
}

/** Matndagi oddiy tutuq belgisi → ‘ (bot matnlari bilan bir xil: «So‘rovingiz»). */
const typeset = (text: string) => text.replace(/([\p{L}])'(?=\p{L})/gu, '$1‘');
const isPhone = (v: string) => /^\+?[\d\s()-]{9,}$/.test(v.trim());

/** Xabarga TEGISHLI ekran — oynadagi tugma shu yerga olib boradi. */
function messageTarget(m: Pick<CustomerAppMessage, 'kind' | 'orderNumber'>): string | null {
  if (m.orderNumber) return `o/${m.orderNumber}`;
  if (m.kind === 'debt' || m.kind === 'paid' || m.kind === 'refund') return 'payments';
  if (m.kind === 'gift') return 'bonus';
  return null;
}

/**
 * Telefon raqami chiqmaydi — ro'yxat ham, oyna ham tarix: 3 kun oldingi
 * «yo'lda» xabaridagi haydovchi raqami eskirgan; jonli haydovchi buyurtma
 * sahifasida (`CourierCard`, egasi 2026-12-02).
 */
function factsOf(m: CustomerAppMessage) {
  return m.facts.filter(([, v]) => v && !isPhone(v)).map(([l, v]) => [typeset(l), typeset(savedNote(v))] as const);
}

/**
 * Bitta xabar qatori — ixcham: belgi, sarlavha (2 qatorgacha), bir qator
 * izoh, vaqt va o'qilmagan nuqta. Bosilsa — `MessageSheet`.
 */
function MessageRow({ m, first, stale, onOpen }: { m: CustomerAppMessage; first: boolean; stale: boolean; onOpen: () => void }) {
  const k = KIND[m.kind] ?? { icon: Bell, tone: 'slate' as const };
  const facts = factsOf(m);
  const unread = !m.read;
  // Bir qatorli izoh: avval faktlar («Haydovchi: Kamron Komilov»), bo'lmasa izoh.
  const preview = facts.length ? joinLabels(facts.map(([l, v]) => `${l}: ${v}`)) : m.note ? typeset(m.note) : null;

  return (
    <button
      type="button"
      aria-haspopup="dialog"
      onClick={onOpen}
      className={`ca-press flex w-full items-start gap-3 px-4 py-3 text-left ${first ? '' : 'border-t border-(--line)'}`}
      style={unread ? { background: 'var(--accent-soft)' } : undefined}
    >
      <div className={`flex min-w-0 flex-1 items-start gap-3 ${stale ? 'opacity-55' : ''}`}>
        <IconBadge icon={k.icon} tone={k.tone} size={40} />
        <div className="min-w-0 flex-1">
          <p className={`line-clamp-2 text-[15px] leading-snug ${unread ? 'font-extrabold' : 'font-semibold'}`}>{typeset(m.title)}</p>
          {preview ? <p className={`mt-0.5 truncate text-[13.5px] text-(--muted) ${stale ? 'line-through' : ''}`}>{preview}</p> : null}
        </div>
      </div>
      <span className="flex shrink-0 items-center gap-1 pt-0.5 text-[12px] tabular-nums text-(--muted)">
        {timeOf(m.at)}
        {unread ? <span className="ml-0.5 size-2 rounded-full" style={{ background: 'var(--accent)' }} /> : null}
      </span>
    </button>
  );
}

/**
 * Xabar to'liq — pastdan chiqadigan oynada, HAR xabar uchun bir xil (egasi,
 * 2026-12-02: «bitta bossa pastdan ochilgan modal»). Rad etilgan variantlar:
 * qator joyida ochilishi — ro'yxat sakraydi va to'liq matn ko'rinmaydi;
 * to'g'ridan buyurtma sahifasiga o'tish — mijoz xabarni o'qimay boshqa
 * ekranga tushib qolardi. Tegishli ekran bo'lsa — oynada BITTA tugma.
 */
function MessageSheet({ m, stale, onClose, onGo }: { m: CustomerAppMessage; stale: boolean; onClose: () => void; onGo: (target: string) => void }) {
  const { t, locale, webApp, family } = useApp();
  const k = KIND[m.kind] ?? { icon: Bell, tone: 'slate' as const };
  const facts = factsOf(m);
  // Yaqinining kartasida bonus ko'rinmaydi (`BonusSection`) — tugma bo'sh ekranga olib borardi.
  const target = family && m.kind === 'gift' ? null : messageTarget(m);
  return (
    <BottomSheet onClose={onClose}>
      <div className="flex items-start gap-3 px-1">
        <IconBadge icon={k.icon} tone={k.tone} size={44} />
        <div className="min-w-0 flex-1 pt-0.5">
          <p className="text-[18px] font-extrabold leading-snug">{typeset(m.title)}</p>
          <p className="pt-0.5 text-[13px] tabular-nums text-(--muted)">{dateTimeLabel(m.at, locale)}</p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="close"
          className="ca-press flex size-9 shrink-0 items-center justify-center rounded-full bg-(--card-2) text-(--muted)"
        >
          <X className="size-[18px]" />
        </button>
      </div>
      {stale ? (
        <p className="mt-3 rounded-[12px] px-3 py-2 text-[13px] font-semibold leading-snug" style={{ background: 'var(--card-2)' }}>
          {t('customerApp.messages.staleNote')}
        </p>
      ) : null}
      {facts.length ? (
        <dl className="mt-4 divide-y divide-(--line) rounded-[14px] bg-(--card-2) px-3.5">
          {facts.map(([l, v]) => (
            <div key={l} className="flex items-baseline justify-between gap-3 py-2.5 text-[14.5px]">
              <dt className="shrink-0 text-(--muted)">{l}</dt>
              <dd className="min-w-0 text-right font-semibold">{v}</dd>
            </div>
          ))}
        </dl>
      ) : null}
      {m.note ? <p className="mt-4 px-1 text-[15px] leading-relaxed">{typeset(m.note)}</p> : null}
      {target ? (
        <PrimaryButton
          className="mt-5 h-12"
          onClick={() => {
            haptic(webApp, 'tap');
            onGo(target);
          }}
        >
          {target === 'payments'
            ? t('customerApp.messages.openPayments')
            : target === 'bonus'
              ? t('customerApp.messages.openBonus')
              : t('customerApp.messages.openOrder', { number: m.orderNumber ?? '' })}
          <ChevronRight className="size-[18px]" />
        </PrimaryButton>
      ) : null}
    </BottomSheet>
  );
}

/** Mehmon (raqamsiz) — «Kirish» kartasi; mijoz — odatiy ekran. */
export function MessagesScreen() {
  const { guest, t } = useApp();
  return guest ? <GuestScreen title={t('customerApp.messages.title')} cardTitle={t('customerApp.signIn.messagesTitle')} cardText={t('customerApp.signIn.messagesText')} icon={Bell} /> : <MessagesScreenInner />;
}
