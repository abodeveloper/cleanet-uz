import { useEffect, useMemo, useState } from 'react';
import { NavLink, Outlet, Route, Routes, useParams } from 'react-router-dom';
import { House, Package, Phone, Smartphone, Tag } from 'lucide-react';
import {
  customerAppApi,
  loadTelegramWebApp,
  type CustomerAppLocale,
  type CustomerAppSession,
  type TelegramWebApp,
} from '@/modules/customer-app';
import { HomeTab } from './home';
import { ContactTab, PricesTab } from './info';
import { NewOrderScreen } from './new-order';
import { OrderScreen, OrdersTab } from './orders';
import {
  AppProvider,
  CenterNote,
  Retry,
  haptic,
  useApp,
  useAppT,
  useGo,
  type AppCtx,
  type T,
} from './shared';
import { MainAction, ScreenSkeleton, ThemeRoot } from './ui';

/**
 * Mijozning Telegram Mini App'i — «Kabinet».
 *
 * Botning YONIDA, o'rnida emas: bildirishnomalar chatda qoladi (chatda
 * kelgan xabar ko'rinadi), ilova esa chat yomon qiladigan ishni oladi —
 * buyurtma qayerdaligi, hisob, buyurtma berish formasi, to'lov va baho.
 * Yozadigan har amal SERVERDA botdagi qoidadan o'tadi.
 *
 * Ko'rinish — Telegram'ning o'zidagidek (`ui.tsx`): foydalanuvchi mavzusi
 * ranglari, guruhlangan bo'limlar, pastdagi tizim tugmasi.
 */
type Boot =
  | { kind: 'loading' }
  | { kind: 'outside' }
  | { kind: 'error' }
  | { kind: 'ready'; session: CustomerAppSession; webApp: TelegramWebApp };

export function CustomerAppPage() {
  const { companyId = '' } = useParams();
  const [boot, setBoot] = useState<Boot>({ kind: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let alive = true;
    void (async () => {
      const webApp = await loadTelegramWebApp();
      if (!alive) return;
      if (!webApp?.initData) {
        setBoot({ kind: 'outside' });
        return;
      }
      webApp.ready();
      webApp.expand();
      document.documentElement.classList.toggle('dark', webApp.colorScheme === 'dark');
      // Telegram sarlavhasi va fon ilova foni bilan bir rangda — chegara ko'rinmasin.
      webApp.setHeaderColor?.('secondary_bg_color');
      webApp.setBackgroundColor?.('secondary_bg_color');
      try {
        const session = await customerAppApi.session(companyId, webApp.initData);
        if (alive) setBoot({ kind: 'ready', session, webApp });
      } catch {
        if (alive) setBoot({ kind: 'error' });
      }
    })();
    return () => {
      alive = false;
    };
  }, [companyId, attempt]);

  const locale: CustomerAppLocale = boot.kind === 'ready' ? boot.session.locale : 'uz';
  const t = useAppT(locale);

  return (
    <ThemeRoot>
      {boot.kind === 'ready' && boot.session.linked ? (
        <LinkedApp t={t} locale={locale} companyId={companyId} webApp={boot.webApp} />
      ) : (
        <div className="mx-auto max-w-lg">
          {boot.kind === 'loading' ? <ScreenSkeleton /> : null}
          {boot.kind === 'outside' ? (
            <CenterNote>{t('customerApp.openInTelegram')}</CenterNote>
          ) : null}
          {boot.kind === 'error' ? (
            <Retry t={t} onRetry={() => setAttempt((n) => n + 1)} />
          ) : null}
          {boot.kind === 'ready' && !boot.session.linked ? (
            <NotLinked t={t} webApp={boot.webApp} companyName={boot.session.companyName} />
          ) : null}
        </div>
      )}
    </ThemeRoot>
  );
}

function LinkedApp({ t, locale, companyId, webApp }: Omit<AppCtx, 'go'>) {
  const go = useGo(companyId);
  const ctx = useMemo<AppCtx>(
    () => ({ t, locale, companyId, webApp, go }),
    [t, locale, companyId, webApp, go],
  );
  return (
    <AppProvider value={ctx}>
      <Routes>
        {/* Tab ekranlari — pastda tab-bar bilan. */}
        <Route element={<TabShell />}>
          <Route index element={<HomeTab />} />
          <Route path="orders" element={<OrdersTab />} />
          <Route path="prices" element={<PricesTab />} />
          <Route path="contact" element={<ContactTab />} />
        </Route>
        {/* Ichki ekranlar — Telegram «Orqaga» tugmasi bilan, tab-barsiz. */}
        <Route path="o/:orderNumber" element={<Inner><OrderScreen /></Inner>} />
        <Route path="new" element={<Inner><NewOrderScreen /></Inner>} />
      </Routes>
    </AppProvider>
  );
}

function Inner({ children }: { children: React.ReactNode }) {
  return <div className="mx-auto max-w-lg px-4 pb-10 pt-3">{children}</div>;
}

const TABS = [
  { path: '', key: 'home', Icon: House },
  { path: 'orders', key: 'orders', Icon: Package },
  { path: 'prices', key: 'prices', Icon: Tag },
  { path: 'contact', key: 'contact', Icon: Phone },
] as const;

function TabShell() {
  return (
    <>
      <div className="mx-auto max-w-lg px-4 pb-28 pt-3">
        <Outlet />
      </div>
      <TabBar />
    </>
  );
}

/** Telegram'ning pastki paneli kabi: shaffof fon, ingichka chiziq, faol — aksent rangida. */
function TabBar() {
  const { t, webApp, companyId } = useApp();
  return (
    <nav
      className="fixed inset-x-0 bottom-0 z-20 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl"
      style={{
        background: 'color-mix(in srgb, var(--app-bar) 88%, transparent)',
        boxShadow: '0 -0.5px 0 var(--app-separator)',
      }}
    >
      <div className="mx-auto grid max-w-lg grid-cols-4">
        {TABS.map(({ path, key, Icon }) => (
          <NavLink
            key={key}
            to={`/tg/${companyId}${path ? `/${path}` : ''}`}
            end
            onClick={() => haptic(webApp, 'select')}
            className="flex flex-col items-center gap-0.5 pb-1.5 pt-2 text-[10.5px] font-medium"
            style={({ isActive }) => ({
              color: isActive ? 'var(--app-accent)' : 'var(--app-hint)',
            })}
          >
            {({ isActive }) => (
              <>
                <Icon className="size-6.5" strokeWidth={isActive ? 2.2 : 1.8} />
                {t(`customerApp.tabs.${key}`)}
              </>
            )}
          </NavLink>
        ))}
      </div>
    </nav>
  );
}

function NotLinked({
  t,
  webApp,
  companyName,
}: {
  t: T;
  webApp: TelegramWebApp;
  companyName: string;
}) {
  return (
    <>
      <div className="flex flex-col items-center px-8 pt-24 text-center">
        <span
          className="tg-pop flex size-24 items-center justify-center rounded-full"
          style={{ background: 'color-mix(in srgb, var(--app-button) 14%, var(--app-section))' }}
        >
          <Smartphone className="size-11 text-(--app-accent)" />
        </span>
        <p className="mt-6 text-[15px] text-(--app-hint)">{companyName}</p>
        <h1 className="mt-1 text-[24px] font-semibold">{t('customerApp.notLinked.title')}</h1>
        <p className="mt-2 text-[16px] text-(--app-hint)">{t('customerApp.notLinked.text')}</p>
      </div>
      <MainAction webApp={webApp} text={t('customerApp.notLinked.back')} onClick={() => webApp.close()} />
    </>
  );
}
