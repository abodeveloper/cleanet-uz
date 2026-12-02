import { GuestScreen } from './sign-in';
import { useCallback, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, CalendarClock, ChevronRight, CircleCheck, CircleX, HeartHandshake, MapPin, Package, Send, Truck, Undo2, Wallet, CheckCheck, type LucideIcon } from 'lucide-react';
import { customerAppApi, type CustomerAppMessage, type CustomerAppMessages } from '@/modules/customer-app';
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
  cancelled: { icon: CircleX, tone: 'slate' },
  refund: { icon: Undo2, tone: 'green' },
  paid: { icon: Wallet, tone: 'green' },
  received: { icon: Send, tone: 'brand' },
  welcome: { icon: HeartHandshake, tone: 'brand' },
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
                    open={opened === m.id}
                    onOpen={() => {
                      haptic(webApp, 'tap');
                      if (!m.read) markRead([m.id]);
                      const target = messageTarget(m);
                      if (target) go(target);
                      else setOpened((cur) => (cur === m.id ? null : m.id));
                    }}
                  />
                ))}
              </div>
            </Reveal>
          ))
        )}
      </div>
    </div>
  );
}

/** Matndagi oddiy tutuq belgisi → ‘ (bot matnlari bilan bir xil: «So‘rovingiz»). */
const typeset = (text: string) => text.replace(/([\p{L}])'(?=\p{L})/gu, '$1‘');
const isPhone = (v: string) => /^\+?[\d\s()-]{9,}$/.test(v.trim());

/**
 * Bosilganda qayerga — xabarga TEGISHLI ekran (Material: bildirishnoma
 * bosilsa, unga bevosita tegishli va amal qilish mumkin bo'lgan ekran).
 * Pastdan chiqadigan oyna EMAS — NN/g: sheet sahifadan sahifaga o'tishning
 * o'rnini bosmaydi. Manzilsiz xabar (xush kelibsiz, so'rov qabul qilindi)
 * joyida to'liq ochiladi.
 */
function messageTarget(m: Pick<CustomerAppMessage, 'kind' | 'orderNumber'>): string | null {
  if (m.orderNumber) return `o/${m.orderNumber}`;
  if (m.kind === 'debt' || m.kind === 'paid' || m.kind === 'refund') return 'payments';
  return null;
}

/**
 * Bitta xabar qatori — ixcham: belgi, sarlavha (2 qatorgacha), bir qator
 * izoh, vaqt va nuqta yoki ›. Haydovchi kartasi va qo'ng'iroq tugmasi
 * YO'Q (egasi, 2026-12-02): ro'yxat — tarix, 3 kun oldingi «yo'lda»
 * xabaridagi qo'ng'iroq eskirgan; jonli haydovchi buyurtma sahifasida
 * (`CourierCard`). Telefon raqami izohga ham chiqmaydi.
 */
function MessageRow({
  m,
  first,
  stale,
  open,
  onOpen,
}: {
  m: CustomerAppMessage;
  first: boolean;
  stale: boolean;
  open: boolean;
  onOpen: () => void;
}) {
  const k = KIND[m.kind] ?? { icon: Bell, tone: 'slate' as const };
  const facts = m.facts
    .filter(([, v]) => v && !isPhone(v))
    .map(([l, v]) => [typeset(l), typeset(v)] as const);
  const note = m.note ? typeset(m.note) : null;
  const target = messageTarget(m);
  const unread = !m.read;
  // Bir qatorli izoh: avval faktlar («Haydovchi: Kamron Komilov»), bo'lmasa izoh.
  const preview = facts.length ? facts.map(([l, v]) => `${l}: ${v}`).join(' · ') : note;

  return (
    <div
      role="button"
      tabIndex={0}
      aria-expanded={target ? undefined : open}
      onClick={onOpen}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') onOpen();
      }}
      className={`ca-press flex cursor-pointer items-start gap-3 px-4 py-3 ${first ? '' : 'border-t border-(--line)'}`}
      style={unread ? { background: 'var(--accent-soft)' } : undefined}
    >
      <div className={`flex min-w-0 flex-1 items-start gap-3 ${stale ? 'opacity-55' : ''}`}>
        <IconBadge icon={k.icon} tone={k.tone} size={40} />
        <div className="min-w-0 flex-1">
          <p className={`line-clamp-2 text-[15px] leading-snug ${unread ? 'font-extrabold' : 'font-semibold'}`}>{typeset(m.title)}</p>
          {open && !target ? (
            <>
              {facts.length ? (
                <dl className="mt-1 space-y-0.5 text-[13.5px] leading-snug">
                  {facts.map(([l, v]) => (
                    <div key={l} className="flex flex-wrap gap-x-1.5">
                      <dt className="text-(--muted)">{l}:</dt>
                      <dd className="font-medium">{v}</dd>
                    </div>
                  ))}
                </dl>
              ) : null}
              {note ? <p className="mt-1 text-[13.5px] leading-snug text-(--muted)">{note}</p> : null}
            </>
          ) : preview ? (
            <p className={`mt-0.5 truncate text-[13.5px] text-(--muted) ${stale ? 'line-through' : ''}`}>{preview}</p>
          ) : null}
        </div>
      </div>
      <span className="flex shrink-0 items-center gap-1 pt-0.5 text-[12px] tabular-nums text-(--muted)">
        {timeOf(m.at)}
        {unread ? (
          <span className="ml-0.5 size-2 rounded-full" style={{ background: 'var(--accent)' }} />
        ) : target ? (
          <ChevronRight className="size-4" />
        ) : null}
      </span>
    </div>
  );
}

/** Mehmon (raqamsiz) — «Kirish» kartasi; mijoz — odatiy ekran. */
export function MessagesScreen() {
  const { guest, t } = useApp();
  return guest ? <GuestScreen title={t('customerApp.messages.title')} cardTitle={t('customerApp.signIn.messagesTitle')} cardText={t('customerApp.signIn.messagesText')} icon={Bell} /> : <MessagesScreenInner />;
}
