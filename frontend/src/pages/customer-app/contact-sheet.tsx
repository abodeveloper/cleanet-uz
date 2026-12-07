import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Building2, Clock, Headset, MessageCircle, Phone, Sparkles } from 'lucide-react';
import { SOCIAL_BRAND, SOCIAL_ICON } from '@/components/common/social-icons';
import { formatPhoneDisplay } from '@/lib/phone';
import { customerAppApi } from '@/modules/customer-app';
import { useAiChat } from './ai-chat';
import { useCatalog } from './info';
import { overviewKey } from './orders';
import { backToChat, haptic, useApp } from './shared';
import { BottomSheet, Divider, IconBadge, Row, SheetHeader } from './ui';

/**
 * «Yozish» qayerga: Telegram ichida — bot suhbatiga qaytish; brauzerda —
 * AI suhbati (korxona yoqqan bo'lsa). Mehmonga ham ko'rinadi: bosganda kirish
 * so'raladi va suhbat o'zi ochiladi — yangi mijoz narxni ro'yxatdan o'tishdan
 * OLDIN so'raydi (owner 2026-12-08). Ilgari brauzerda ham `close()` edi va
 * tugma hech narsa qilmasdi (owner 2026-12-07). Yo'l bo'lmasa — `null`
 * (tugma umuman chiqmaydi).
 */
export function useWriteAction(): { kind: 'bot' | 'ai'; run: () => void } | null {
  const { webApp, web, guest, go, signIn, locale } = useApp();
  const { data: chat } = useAiChat(!!web && !guest);
  const { data: overview } = useQuery({
    queryKey: overviewKey(locale),
    queryFn: () => customerAppApi.overview(locale),
    enabled: !!web && !!guest,
  });
  if (!web) return { kind: 'bot', run: () => backToChat(webApp) };
  // Kirish yo'li yo'q korxonada mehmonga suhbat va'da qilinmaydi.
  const on = guest ? web.loginEnabled && overview?.aiChat === true : chat?.enabled === true;
  if (on) {
    return {
      kind: 'ai',
      run: () => {
        haptic(webApp, 'tap');
        if (!guest) return go('ask');
        void signIn?.().then((ok) => {
          if (ok) go('ask');
        });
      },
    };
  }
  return null;
}

/**
 * Tepadagi 🎧 — ALOQA oynasi: qo'ng'iroq, yozish, tarmoqlar, ish vaqti.
 * Manzil va xarita bu yerda YO'Q — «Biz haqimizda» da (owner 2026-12-07:
 * «Xaritada belgilangan» qatori kerak emas).
 * Ilgari bu tugma «Biz haqimizda» sahifasini ochardi — korxona tavsifi va
 * rasmlar orasidan raqam qidirilardi (owner 2026-12-07: «kontaktlar boshqa
 * narsa bo'lishi kerak»). «Biz haqimizda» — Profilda, bu oynaning oxirida havola.
 */
export function useContactSheet() {
  const [isOpen, setOpen] = useState(false);
  return {
    open: () => setOpen(true),
    sheet: isOpen ? <ContactSheet onClose={() => setOpen(false)} /> : null,
  };
}

function ContactSheet({ onClose }: { onClose: () => void }) {
  const { t, webApp, go } = useApp();
  const { data } = useCatalog();
  const write = useWriteAction();
  const c = data?.contact;

  const openLink = (url: string, telegram = false) => {
    haptic(webApp, 'tap');
    if (telegram && webApp.openTelegramLink) webApp.openTelegramLink(url);
    else if (webApp.openLink) webApp.openLink(url);
    else window.open(url, '_blank');
  };

  const phones = c ? [c.phone, ...c.phones].filter((p): p is string => Boolean(p)) : [];
  const hv = c?.hoursView ?? null;
  const status =
    !c || c.openNow === null
      ? null
      : c.openNow
        ? hv
          ? t('customerApp.contact.openUntil', { time: hv.close })
          : t('customerApp.contact.openNow')
        : t('customerApp.contact.closedNow');
  const hoursText = hv ? `${hv.days} · ${hv.time}` : (c?.hours ?? null);

  const rows: React.ReactNode[] = [];
  phones.forEach((p, i) =>
    rows.push(
      <Row
        key={`p${p}`}
        href={`tel:${p}`}
        before={<IconBadge icon={Phone} size={40} />}
        title={<span className="tabular-nums">{formatPhoneDisplay(p)}</span>}
        subtitle={i === 0 ? t('customerApp.contact.callMain') : t('customerApp.contact.extraPhone')}
        chevron
      />,
    ),
  );
  if (write) {
    rows.push(
      <Row
        key="write"
        onClick={() => {
          onClose();
          write.run();
        }}
        before={<IconBadge icon={write.kind === 'ai' ? Sparkles : MessageCircle} size={40} />}
        title={write.kind === 'ai' ? t('customerApp.contact.writeAi') : t('customerApp.contact.chat')}
        subtitle={write.kind === 'ai' ? t('customerApp.contact.writeAiHint') : t('customerApp.contact.writeBotHint')}
        chevron
      />,
    );
  }
  for (const link of c?.socials ?? []) {
    const Icon = SOCIAL_ICON[link.kind];
    rows.push(
      <Row
        key={`s${link.kind}`}
        onClick={() => openLink(link.url, link.kind === 'telegram')}
        before={<IconBadge icon={Icon} size={40} />}
        title={SOCIAL_BRAND[link.kind] ?? t('customerApp.contact.website')}
        subtitle={<span className="block truncate">{link.display}</span>}
        chevron
      />,
    );
  }
  if (hoursText) {
    rows.push(
      <Row
        key="hours"
        before={<IconBadge icon={Clock} size={40} />}
        title={hoursText}
        subtitle={hv?.off ? `${hv.off} — ${t('customerApp.contact.dayOff').toLowerCase()}` : t('customerApp.contact.hours')}
      />,
    );
  }
  return (
    <BottomSheet onClose={onClose}>
      <SheetHeader
        icon={Headset}
        title={t('customerApp.contact.short')}
        text={
          status ? (
            <span className="flex items-center gap-1.5">
              <span
                className="size-2 shrink-0 rounded-full"
                style={{ background: c?.openNow ? 'var(--success)' : 'var(--danger)' }}
                aria-hidden
              />
              {status}
            </span>
          ) : undefined
        }
        onClose={onClose}
      />
      <div className="max-h-[65dvh] overflow-y-auto px-1">
        {!c ? (
          // Katalog odatda keshda; kelguncha oyna balandligi sakramasin.
          <div className="min-h-32" aria-busy />
        ) : rows.length === 0 ? (
          <p className="py-4 text-[14px] text-(--muted)">{t('customerApp.contact.empty')}</p>
        ) : (
          rows.map((r, i) => (
            <div key={i}>
              {i > 0 ? <Divider /> : null}
              {r}
            </div>
          ))
        )}
        {c && c.openNow === false && c.nextCall ? (
          <p className="mt-1 rounded-[12px] bg-(--card-2) px-3 py-2.5 text-[13px] leading-snug text-(--muted)">{c.nextCall}</p>
        ) : null}
        <Divider />
        <Row
          onClick={() => {
            haptic(webApp, 'tap');
            onClose();
            go('contact');
          }}
          before={<IconBadge icon={Building2} size={40} tone="slate" />}
          title={t('customerApp.about.title')}
          subtitle={t('customerApp.contact.aboutHint')}
          chevron
        />
      </div>
    </BottomSheet>
  );
}
