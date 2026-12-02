import { useEffect, useState, useSyncExternalStore } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Bell, Globe, Headset } from 'lucide-react';
import { mediaUrl } from '@/lib/media-url';
import { cn } from '@/lib/utils';
import { customerAppApi, logoKindFromSize } from '@/modules/customer-app';
import { useLanguagePicker } from './language';
import { overviewKey } from './orders';
import { haptic, useApp } from './shared';

/**
 * Til, aloqa va xabarlar — uchta tugma. Ilgari faqat Bosh sahifa sarlavhasida
 * edi: «Buyurtmalar» dan xabar o'qish uchun mijoz avval Boshga qaytardi
 * (egasi 2026-12-02). Endi Bosh sarlavhasida ham, qotirilgan panelda ham shu
 * bitta komponent.
 */
export function HeaderActions({ size = 38, unread }: { size?: number; unread?: number }) {
  const { t, webApp, go, guest } = useApp();
  const lang = useLanguagePicker();
  const icon = size >= 38 ? 'size-[18px]' : 'size-[17px]';
  return (
    <>
      <div className="flex shrink-0 items-center gap-2">
        <HeaderButton
          size={size}
          label={t('customerApp.me.language')}
          onClick={() => {
            haptic(webApp, 'tap');
            lang.open();
          }}
        >
          <Globe className={icon} />
        </HeaderButton>
        <HeaderButton
          size={size}
          label={t('customerApp.me.contact')}
          onClick={() => {
            haptic(webApp, 'tap');
            go('contact');
          }}
        >
          <Headset className={icon} />
        </HeaderButton>
        {guest ? null : (
          <HeaderButton
            size={size}
            label={t('customerApp.messages.bell', { count: unread ?? 0 })}
            onClick={() => {
              haptic(webApp, 'tap');
              go('messages');
            }}
          >
            <Bell className={icon} />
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
      {/* Oyna tugmalar qatoridan TASHQARIDA: panel `transform` bilan suriladi,
          ichidagi `fixed` oyna esa ekranga emas, panelga yopishib qolardi. */}
      {lang.sheet}
    </>
  );
}

/** Sarlavhadagi dumaloq tugma — brend rangi ustida och shaffof doira. */
function HeaderButton({
  label,
  onClick,
  size,
  children,
}: {
  label: string;
  onClick: () => void;
  size: number;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className="ca-press relative flex shrink-0 items-center justify-center rounded-full text-white"
      style={{ width: size, height: size, background: 'rgba(255,255,255,.18)' }}
    >
      {children}
    </button>
  );
}

/**
 * Bosh sahifaning katta sarlavhasi ko'rinib turibdimi. Ko'rinsa — qotirilgan
 * panel yashirin (bir xil tugmalar ikki marta chiqmasin). Boshlang'ich `true`:
 * sahifa yuklanayotganda panel «miltillab» chiqib yo'qolmasin.
 */
let heroVisible = true;
const listeners = new Set<() => void>();
const heroStore = {
  subscribe: (fn: () => void) => {
    listeners.add(fn);
    return () => listeners.delete(fn);
  },
  get: () => heroVisible,
  set: (v: boolean) => {
    if (v === heroVisible) return;
    heroVisible = v;
    listeners.forEach((fn) => fn());
  },
};

/**
 * Bosh sahifa sarlavhasining ostiga qo'yiladigan belgi. `scroll` hodisasi emas,
 * `IntersectionObserver`: brauzerdagi «telefon kartasi» rejimida varaqlanadigan
 * narsa oyna emas, karta ichidagi blok — kuzatuvchi ikkalasida ham ishlaydi.
 */
export function HeroSentinel() {
  const [el, setEl] = useState<HTMLSpanElement | null>(null);
  useEffect(() => {
    if (!el) return;
    const io = new IntersectionObserver(([e]) => heroStore.set(e.isIntersecting), {
      // Panel balandligicha oldinroq — sarlavha tugmalari panel ostiga kirishi bilan.
      rootMargin: '-56px 0px 0px 0px',
    });
    io.observe(el);
    return () => {
      io.disconnect();
      heroStore.set(true);
    };
  }, [el]);
  return <span ref={setEl} aria-hidden className="block h-px" />;
}

/**
 * Tepada qotirilgan ixcham panel — har tab ekranida (egasi 2026-12-02).
 * Bosh sahifada katta sarlavha bor: panel u varaqlanib ketgandagina chiqadi.
 * Boshqa tablarda doim turadi va sahifa nomini aytadi — sahifalardagi katta
 * `h1` shu yerga ko'chdi. Butun katta sarlavhani qotirish rad etilgan: u
 * ekranning choragini egallar, pastki menyu bilan o'rtada tor tirqish qolardi.
 */
export function TopBar({ title, home }: { title?: string; home: boolean }) {
  const { locale } = useApp();
  const { data } = useQuery({
    queryKey: overviewKey(locale),
    queryFn: () => customerAppApi.overview(locale),
  });
  const heroShown = useSyncExternalStore(heroStore.subscribe, heroStore.get);
  const hidden = home && heroShown;
  const name = data?.company.name ?? '';
  return (
    <header
      aria-hidden={hidden || undefined}
      inert={hidden || undefined}
      className={cn(
        'inset-x-0 top-0 z-30 pt-[env(safe-area-inset-top)] text-white',
        home ? 'fixed transition-transform duration-200 ease-out motion-reduce:transition-none' : 'sticky',
        hidden && '-translate-y-full',
      )}
      style={{
        background: 'var(--brand)',
        boxShadow: home && !hidden ? '0 8px 20px -12px rgba(0,0,0,.45)' : undefined,
      }}
    >
      <div className="mx-auto flex h-14 max-w-lg items-center gap-2.5 px-4">
        {data ? (
          <BarLogo name={name} src={mediaUrl(data.company.logoUrl)} kind={data.brand?.logo ?? 'auto'} />
        ) : null}
        <p className="min-w-0 flex-1 truncate text-[17px] font-extrabold tracking-tight">{title ?? name}</p>
        <HeaderActions size={34} unread={data?.unreadMessages} />
      </div>
    </header>
  );
}

/**
 * Panelda faqat KVADRAT belgi. Yozuvli (keng) logo 32px ga sig'maydi — u holda
 * logo yo'q, nom matni yetarli.
 */
function BarLogo({ name, src, kind }: { name: string; src?: string | null; kind: 'auto' | 'mark' | 'wordmark' }) {
  const [shape, setShape] = useState<'mark' | 'wordmark' | null>(kind === 'auto' ? null : kind);
  const [broken, setBroken] = useState(false);
  if (!src || broken || shape === 'wordmark') return null;
  return (
    <span
      className="flex size-8 shrink-0 items-center justify-center rounded-[10px] bg-white"
      style={shape ? undefined : { visibility: 'hidden' }}
    >
      <img
        src={src}
        alt={name}
        onLoad={(e) => {
          if (kind === 'auto') setShape(logoKindFromSize(e.currentTarget.naturalWidth, e.currentTarget.naturalHeight));
        }}
        onError={() => setBroken(true)}
        className="block size-6 object-contain"
      />
    </span>
  );
}
