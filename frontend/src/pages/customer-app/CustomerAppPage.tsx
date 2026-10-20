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
import { WorksScreen } from './works';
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
import { FloatingAction, PrimaryButton, ScreenSkeleton, ThemeRoot } from './ui';

/**
 * Mijozning Telegram Mini App'i — «Kabinet».
 *
 * Botning YONIDA, o'rnida emas: bildirishnomalar chatda qoladi (chatda
 * kelgan xabar ko'rinadi), ilova esa chat yomon qiladigan ishni oladi —
 * buyurtma qayerdaligi, hisob, buyurtma berish formasi, to'lov va baho.
 * Yozadigan har amal SERVERDA botdagi qoidadan o'tadi.
 *
 * Ko'rinish — `ui.tsx` dagi dizayn tizimi (brend gradienti, shisha
 * kartalar, progress halqasi).
 */
type Boot =
  | { kind: 'loading' }
  | { kind: 'outside' }
  | { kind: 'error' }
  | { kind: 'ready'; session: CustomerAppSession; webApp: TelegramWebApp };

/** Gradient sarlavha rangi — Telegram tepa paneli u bilan qo'shilib ketsin. */
const HEADER_COLOR = '#06b6d4';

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
      const dark = webApp.colorScheme === 'dark';
      document.documentElement.classList.toggle('dark', dark);
      webApp.setHeaderColor?.(HEADER_COLOR);
      webApp.setBackgroundColor?.(dark ? '#070b18' : '#f3f6fc');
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
        {/* Tab ekranlari — pastda suzuvchi tab-bar bilan. */}
        <Route element={<TabShell />}>
          <Route index element={<HomeTab />} />
          <Route path="orders" element={<OrdersTab />} />
          <Route path="prices" element={<PricesTab />} />
          <Route path="contact" element={<ContactTab />} />
        </Route>
        {/* Ichki ekranlar — Telegram «Orqaga» tugmasi bilan, tab-barsiz. */}
        <Route path="o/:orderNumber" element={<OrderScreen />} />
        <Route path="new" element={<NewOrderScreen />} />
        <Route path="works" element={<WorksScreen />} />
      </Routes>
    </AppProvider>
  );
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
      <Outlet />
      <TabBar />
    </>
  );
}

/** Suzuvchi shisha tab-bar — faol bo'lim gradient «tabletka» ichida. */
function TabBar() {
  const { t, webApp, companyId } = useApp();
  return (
    <nav className="fixed inset-x-0 bottom-0 z-20 px-4 pb-[max(env(safe-area-inset-bottom),14px)]">
      <div
        className="mx-auto grid max-w-md grid-cols-4 gap-1 rounded-[26px] p-1.5 backdrop-blur-xl"
        style={{
          background: 'color-mix(in srgb, var(--card) 82%, transparent)',
          boxShadow: '0 18px 40px -16px rgba(15,23,42,.35), 0 0 0 1px var(--line)',
        }}
      >
        {TABS.map(({ path, key, Icon }) => (
          <NavLink
            key={key}
            to={`/tg/${companyId}${path ? `/${path}` : ''}`}
            end
            onClick={() => haptic(webApp, 'select')}
            className="ca-press flex flex-col items-center gap-0.5 rounded-[20px] py-2 text-[11px] font-bold transition-all"
            style={({ isActive }) =>
              isActive
                ? { background: 'var(--brand)', color: '#fff', boxShadow: 'var(--glow)' }
                : { color: 'var(--muted)' }
            }
          >
            <Icon className="size-5.5" strokeWidth={2.2} />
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
    <div className="flex min-h-dvh flex-col items-center justify-center px-8 pb-28 text-center">
      <span
        className="ca-pop flex size-28 items-center justify-center rounded-4xl text-white"
        style={{ background: 'var(--brand)', boxShadow: 'var(--glow)' }}
      >
        <Smartphone className="size-14" />
      </span>
      <p className="mt-7 text-[14px] font-semibold text-(--muted)">{companyName}</p>
      <h1 className="mt-1 text-[26px] font-extrabold tracking-tight">{t('customerApp.notLinked.title')}</h1>
      <p className="mt-2 text-[15.5px] text-(--muted)">{t('customerApp.notLinked.text')}</p>
      <FloatingAction>
        <PrimaryButton onClick={() => webApp.close()}>{t('customerApp.notLinked.back')}</PrimaryButton>
      </FloatingAction>
    </div>
  );
}
