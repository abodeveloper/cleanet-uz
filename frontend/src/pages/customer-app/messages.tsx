import { GuestScreen } from './sign-in';
import { useCallback, useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Bell, CalendarClock, CircleCheck, CircleX, MapPin, Package, Phone, Truck, Undo2, Wallet, CheckCheck, type LucideIcon } from 'lucide-react';
import { formatPhoneDisplay } from '@/lib/phone';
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
  cancelled: { icon: CircleX, tone: 'slate' },
  refund: { icon: Undo2, tone: 'green' },
  paid: { icon: Wallet, tone: 'green' },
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
function MessagesScreenInner() {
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
                {g.items.map((m) => (
                  <MessageCard
                    key={m.id}
                    m={m}
                    isNew={fresh?.has(m.id) ?? false}
                    onOpen={
                      m.orderNumber
                        ? () => {
                            haptic(webApp, 'tap');
                            go(`o/${m.orderNumber}`);
                          }
                        : undefined
                    }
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
 * Bitta xabar: sarlavha va vaqt, ostida faktlar QATOR-QATOR (yorliq so'nik,
 * qiymat to'q). Telefon bo'lsa — kelayotgan odam kartasi: ismi, raqami va
 * qo'ng'iroq tugmasi (kulrang matn ichidagi raqamni bosib bo'lmasdi).
 */
function MessageCard({ m, isNew, onOpen }: { m: CustomerAppMessage; isNew: boolean; onOpen?: () => void }) {
  const { t, webApp } = useApp();
  const k = KIND[m.kind] ?? { icon: Bell, tone: 'slate' as const };
  const facts = m.facts.filter(([, v]) => v).map(([l, v]) => [typeset(l), typeset(v)] as const);
  const phoneAt = facts.findIndex(([, v]) => isPhone(v));
  const phone = phoneAt >= 0 ? facts[phoneAt][1] : null;
  const personAt = phoneAt > 0 ? phoneAt - 1 : -1;
  const person = personAt >= 0 ? facts[personAt] : null;
  const rest = facts.filter((_, i) => i !== phoneAt && i !== personAt);

  return (
    <div
      role={onOpen ? 'button' : undefined}
      tabIndex={onOpen ? 0 : undefined}
      onClick={onOpen}
      onKeyDown={(e) => {
        if (onOpen && (e.key === 'Enter' || e.key === ' ')) onOpen();
      }}
      className={`${onOpen ? 'ca-press cursor-pointer' : ''} rounded-[16px] bg-(--card) p-4 shadow-(--shadow)`}
    >
      <div className="flex items-start gap-3">
        <IconBadge icon={k.icon} tone={k.tone} size={40} />
        <div className="min-w-0 flex-1 pt-0.5">
          <div className="flex items-start justify-between gap-3">
            <p className={`text-[15px] leading-snug ${isNew ? 'font-bold' : 'font-semibold'}`}>{typeset(m.title)}</p>
            <span className="flex shrink-0 items-center gap-1.5 pt-0.5 text-[12px] tabular-nums text-(--muted)">
              {isNew ? <span className="size-2 rounded-full" style={{ background: 'var(--accent)' }} /> : null}
              {timeOf(m.at)}
            </span>
          </div>
          {rest.length ? (
            <dl className="mt-1.5 space-y-0.5 text-[13.5px] leading-snug">
              {rest.map(([l, v]) => (
                <div key={l} className="flex flex-wrap gap-x-1.5">
                  <dt className="text-(--muted)">{l}:</dt>
                  <dd className="font-medium">{v}</dd>
                </div>
              ))}
            </dl>
          ) : null}
          {m.note ? <p className="mt-1.5 text-[13px] leading-snug text-(--muted)">{typeset(m.note)}</p> : null}
        </div>
      </div>
      {phone ? (
        <div className="mt-3 flex items-center gap-3 rounded-[12px] bg-(--bg) py-2.5 pl-3.5 pr-2.5">
          <div className="min-w-0 flex-1">
            {person ? <p className="text-[12px] text-(--muted)">{person[0]}</p> : null}
            <p className="truncate text-[15px] font-bold">{person ? person[1] : formatPhoneDisplay(phone)}</p>
            {person ? <p className="text-[13px] tabular-nums text-(--muted)">{formatPhoneDisplay(phone)}</p> : null}
          </div>
          <a
            href={`tel:${phone.replace(/[^\d+]/g, '')}`}
            onClick={(e) => {
              e.stopPropagation();
              haptic(webApp, 'tap');
            }}
            aria-label={t('customerApp.courier.call')}
            className="ca-press flex size-11 shrink-0 items-center justify-center rounded-full text-white"
            style={{ background: 'var(--success)' }}
          >
            <Phone className="size-5" />
          </a>
        </div>
      ) : null}
    </div>
  );
}

/** Mehmon (raqamsiz) — «Kirish» kartasi; mijoz — odatiy ekran. */
export function MessagesScreen() {
  const { guest, t } = useApp();
  return guest ? <GuestScreen title={t('customerApp.messages.title')} cardTitle={t('customerApp.signIn.messagesTitle')} cardText={t('customerApp.signIn.messagesText')} icon={Bell} /> : <MessagesScreenInner />;
}
