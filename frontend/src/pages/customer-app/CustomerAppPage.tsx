import { useEffect, useMemo, useState } from 'react';
import { NavLink, Outlet, Route, Routes, useParams } from 'react-router-dom';
import { House, Package, Phone, Send, Tag } from 'lucide-react';
import { LoadingState } from '@/components/common';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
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

/**
 * Mijozning Telegram Mini App'i — «Kabinet».
 *
 * Botning YONIDA, o'rnida emas: bildirishnomalar chatda qoladi (chatda
 * kelgan xabar ko'rinadi), ilova esa chat yomon qiladigan ishni oladi —
 * buyurtma qayerdaligi, hisob, buyurtma berish formasi, to'lov va baho.
 * Yozadigan har amal SERVERDA botdagi qoidadan o'tadi.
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
      webApp.setHeaderColor?.('bg_color');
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
    <div className="min-h-dvh bg-background text-foreground">
      {boot.kind === 'ready' && boot.session.linked ? (
        <LinkedApp t={t} locale={locale} companyId={companyId} webApp={boot.webApp} />
      ) : (
        <div className="mx-auto max-w-lg px-4 pb-10 pt-4">
          {boot.kind === 'loading' ? <LoadingState /> : null}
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
    </div>
  );
}

function LinkedApp({
  t,
  locale,
  companyId,
  webApp,
}: Omit<AppCtx, 'go'>) {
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
  return <div className="mx-auto max-w-lg px-4 pb-10 pt-4">{children}</div>;
}

const TABS = [
  { path: '', key: 'home', Icon: House },
  { path: 'orders', key: 'orders', Icon: Package },
  { path: 'prices', key: 'prices', Icon: Tag },
  { path: 'contact', key: 'contact', Icon: Phone },
] as const;

function TabShell() {
  const { companyId = '' } = useParams();
  return (
    <>
      <div className="mx-auto max-w-lg px-4 pb-28 pt-4">
        <Outlet />
      </div>
      <TabBar companyId={companyId} />
    </>
  );
}

function TabBar({ companyId }: { companyId: string }) {
  const { t, webApp } = useApp();
  return (
    <nav className="fixed inset-x-0 bottom-0 z-20 border-t border-border bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur">
      <div className="mx-auto grid max-w-lg grid-cols-4">
        {TABS.map(({ path, key, Icon }) => (
          <NavLink
            key={key}
            to={`/tg/${companyId}${path ? `/${path}` : ''}`}
            end
            onClick={() => haptic(webApp, 'select')}
            className={({ isActive }) =>
              cn(
                'flex flex-col items-center gap-0.5 py-2 text-[11px] font-medium transition-colors',
                isActive ? 'text-primary' : 'text-muted-foreground',
              )
            }
          >
            <Icon className="size-5" />
            {t(`customerApp.tabs.${key}`)}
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
    <div className="mt-20 flex flex-col items-center gap-3 text-center">
      <p className="text-sm text-muted-foreground">{companyName}</p>
      <h1 className="text-lg font-semibold">{t('customerApp.notLinked.title')}</h1>
      <p className="max-w-xs text-sm text-muted-foreground">
        {t('customerApp.notLinked.text')}
      </p>
      <Button className="mt-2" onClick={() => webApp.close()}>
        <Send className="size-4" />
        {t('customerApp.notLinked.back')}
      </Button>
    </div>
  );
}
