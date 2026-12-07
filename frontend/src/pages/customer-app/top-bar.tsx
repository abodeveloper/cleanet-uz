import { useQuery } from '@tanstack/react-query';
import { Bell, Globe, Headset } from 'lucide-react';
import { mediaUrl } from '@/lib/media-url';
import { customerAppApi } from '@/modules/customer-app';
import { useContactSheet } from './contact-sheet';
import { useLanguagePicker } from './language';
import { overviewKey } from './orders';
import { haptic, useApp } from './shared';
import { BrandLogo } from './ui';

/**
 * Til, aloqa va xabarlar — uchta tugma. Ilgari faqat Bosh sahifa sarlavhasida
 * edi: «Buyurtmalar» dan xabar o'qish uchun mijoz avval Boshga qaytardi
 * (egasi 2026-12-02). Endi ular har tabda tepada qotirilgan `TopBar` da.
 */
export function HeaderActions({ unread }: { unread?: number }) {
  const { t, webApp, go, guest } = useApp();
  const lang = useLanguagePicker();
  const contact = useContactSheet();
  return (
    <>
      <div className="flex shrink-0 items-center gap-2">
        <HeaderButton
          label={t('customerApp.me.language')}
          onClick={() => {
            haptic(webApp, 'tap');
            lang.open();
          }}
        >
          <Globe className="size-[19px]" />
        </HeaderButton>
        <HeaderButton
          label={t('customerApp.me.contact')}
          onClick={() => {
            haptic(webApp, 'tap');
            contact.open();
          }}
        >
          <Headset className="size-[19px]" />
        </HeaderButton>
        {guest ? null : (
          <HeaderButton
              label={t('customerApp.messages.bell', { count: unread ?? 0 })}
            onClick={() => {
              haptic(webApp, 'tap');
              go('messages');
            }}
          >
            <Bell className="size-[19px]" />
            {unread ? (
              <span
                className="absolute -right-0.5 -top-0.5 flex h-[18px] min-w-[18px] items-center justify-center rounded-full px-1 text-[11px] font-extrabold text-white"
                style={{ background: '#e5484d', boxShadow: '0 0 0 2px var(--accent)' }}
              >
                {unread > 9 ? '9+' : unread}
              </span>
            ) : null}
          </HeaderButton>
        )}
      </div>
      {lang.sheet}
      {contact.sheet}
    </>
  );
}

/** Sarlavhadagi dumaloq tugma — brend rangi ustida och shaffof doira. */
function HeaderButton({
  label,
  onClick,
  children,
}: {
  label: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className="ca-press relative flex size-10 shrink-0 items-center justify-center rounded-full text-white"
      style={{ background: 'rgba(255,255,255,.18)' }}
    >
      {children}
    </button>
  );
}

/**
 * Tepada qotirilgan qator — logo, korxona nomi va uchta tugma. Bu Bosh
 * sahifa sarlavhasining O'ZI: varaqlanganda u joyida qotib qoladi, ostidagi
 * salom va rangli fon esa odatdagidek ketadi. Har tab ekranida bir xil.
 *
 * Rad etilgan (egasi 2026-12-02): katta sarlavha yo'qolib, o'rniga boshqa
 * ixcham panel chiqishi — «biri yo'qolib, boshqasi qo'shilib qoladi»; va
 * panelda logo yonida sahifa nomi. Butun katta sarlavhani qotirish ham rad
 * etilgan: ekranning choragini egallardi.
 */
export function TopBar() {
  const { locale } = useApp();
  const { data } = useQuery({
    queryKey: overviewKey(locale),
    queryFn: () => customerAppApi.overview(locale),
  });
  return (
    <header
      className="sticky top-0 z-30 px-5 pb-3.5 pt-[max(1.25rem,env(safe-area-inset-top))] text-white"
      style={{ background: 'var(--brand)' }}
    >
      <div className="mx-auto flex min-h-11 max-w-lg items-center gap-3">
        <span className="min-w-0 flex-1">
          {data ? (
            <BrandLogo
              name={data.company.name}
              src={mediaUrl(data.company.logoUrl)}
              kind={data.brand?.logo ?? 'auto'}
              size={44}
            />
          ) : null}
        </span>
        <HeaderActions unread={data?.unreadMessages} />
      </div>
    </header>
  );
}
