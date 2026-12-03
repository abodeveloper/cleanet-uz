import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { ConfirmHost } from './confirm';
import { ConsentGate, ConsentSheet, PrivacyScreen } from './consent';
import { savePendingConsent } from './consent-store';
import { Navigate, NavLink, Outlet, Route, Routes, useParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, Coins, House, Package, Plus, Smartphone, Sparkles, UserRound } from 'lucide-react';
import {
  brandTones,
  readBrandColor,
  saveBrandColor,
  browserBackStore,
  clearWebToken,
  createBrowserWebApp,
  customerAppApi,
  loadTelegramWebApp,
  readWebLocale,
  readWebToken,
  saveWebLocale,
  saveWebToken,
  type CustomerAppLocale,
  type CustomerAppSession,
  type CustomerAppWebBoot,
  type TelegramWebApp,
} from '@/modules/customer-app';
import { BonusTab } from './bonus';
import { HomeTab } from './home';
import { AboutScreen, PricesTab } from './info';
import { NewOrderScreen } from './new-order';
import { NewsDetailScreen, NewsScreen } from './news';
import { WorksScreen } from './works';
import { OrderScreen, OrdersTab, overviewKey } from './orders';
import { AddressesScreen, MeTab, PaymentsScreen } from './me';
import {
  AppProvider,
  Retry,
  haptic,
  useApp,
  useAppT,
  useGo,
  type AppCtx,
  type SignInState,
  type T,
} from './shared';
import { MessagesScreen } from './messages';
import { TopBar } from './top-bar';
import { FloatingAction, NotFoundState, PrimaryButton, ScreenSkeleton, ThemeRoot } from './ui';
import { WebLoginSheet } from './web-login';

/**
 * Mijozning Telegram Mini App'i — «Kabinet».
 *
 * Botning YONIDA, o'rnida emas: bildirishnoma avval chatga keladi, uning
 * nusxasi «Xabarlar» da ham saqlanadi (2026-11-22 kelishilgan); ilova chat
 * yomon qiladigan ishni oladi —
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
  | {
      kind: 'ready';
      session: CustomerAppSession;
      webApp: TelegramWebApp;
      /** Telegramsiz — oddiy brauzerda (SMS kod bilan kirish). */
      web: CustomerAppWebBoot | null;
    };

const APP_LOCALES: CustomerAppLocale[] = ['uz', 'ru', 'uz-cyrl', 'uz-new', 'en'];
const storedLocale = (): CustomerAppLocale => {
  const l = readWebLocale();
  return APP_LOCALES.includes(l as CustomerAppLocale) ? (l as CustomerAppLocale) : 'uz';
};

/**
 * Brauzerda ochildi: mehmon tokeni (narxlar, ishlar, aloqa ochiq), saqlangan
 * sessiya bo'lsa — mijoz. Sessiya o'lgan bo'lsa birinchi so'rov 401 beradi
 * va sahifa mehmonga qaytadi (`setUnauthorizedHandler`).
 */
async function bootWeb(companyId: string): Promise<Extract<Boot, { kind: 'ready' }>> {
  const web = await customerAppApi.web(companyId);
  const webApp = createBrowserWebApp({ botUsername: web.botUsername });
  document.documentElement.classList.toggle('dark', webApp.colorScheme === 'dark');
  const locale = storedLocale();
  const saved = readWebToken(companyId);
  // Kirish yo'li bittasi bo'lsa ham saqlangan sessiya amal qiladi.
  if (saved && (web.webLogin || web.telegramLogin)) {
    customerAppApi.useToken(saved);
    return { kind: 'ready', webApp, web, session: { linked: true, token: saved, locale, companyName: web.companyName } };
  }
  return {
    kind: 'ready',
    webApp,
    web,
    session: { linked: false, guestToken: web.guestToken, locale, companyName: web.companyName },
  };
}


export function CustomerAppPage() {
  const { companyId = '' } = useParams();
  const [boot, setBoot] = useState<Boot>({ kind: 'loading' });
  // Oldingi ochilishdan eslab qolingan korxona rangi — server javobidan OLDIN
  // (aks holda Kabinet standart ko'k bilan ochilib, keyin almashardi).
  const [cachedColor] = useState(() => readBrandColor(companyId));
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let alive = true;
    void (async () => {
      const webApp = await loadTelegramWebApp();
      if (!alive) return;
      if (!webApp?.initData) {
        // Telegramsiz — oddiy brauzer: mehmon rejimi va SMS kod bilan kirish.
        try {
          const ready = await bootWeb(companyId);
          if (alive) setBoot(ready);
        } catch (e) {
          const status = (e as { response?: { status?: number } })?.response?.status;
          if (alive) setBoot(status === 404 ? { kind: 'outside' } : { kind: 'error' });
        }
        return;
      }
      webApp.ready();
      webApp.expand();
      const dark = webApp.colorScheme === 'dark';
      document.documentElement.classList.toggle('dark', dark);
      // Rang hali noma'lum bo'lsa tepa panel Telegram'niki qoladi — standart
      // ko'k qo'yilsa, korxona rangi kelganda almashib «sakrardi».
      if (cachedColor !== undefined) {
        webApp.setHeaderColor?.(brandTones(cachedColor)[dark ? 'accentDark' : 'accent']);
      }
      webApp.setBackgroundColor?.(dark ? '#0b131c' : '#f4f8fb');
      try {
        const session = await customerAppApi.session(companyId, webApp.initData);
        if (session.brandColor !== undefined) {
          saveBrandColor(companyId, session.brandColor);
          webApp.setHeaderColor?.(brandTones(session.brandColor)[dark ? 'accentDark' : 'accent']);
        }
        if (alive) setBoot({ kind: 'ready', session, webApp, web: null });
      } catch {
        if (alive) setBoot({ kind: 'error' });
      }
    })();
    return () => {
      alive = false;
    };
  }, [companyId, attempt, cachedColor]);

  const [picked, setPicked] = useState<CustomerAppLocale | null>(null);
  const locale: CustomerAppLocale = picked ?? (boot.kind === 'ready' ? boot.session.locale : 'uz');
  const t = useAppT(locale);
  const qc = useQueryClient();
  const [welcome, setWelcome] = useState<'found' | 'new' | null>(null);
  const onLinked = useCallback(
    (session: CustomerAppSession) => {
      setBoot((b) => (b.kind === 'ready' ? { ...b, session } : b));
      // Mehmon keshi (bo'sh bosh ekran) — mijoz ma'lumoti bilan qayta.
      void qc.invalidateQueries({ queryKey: ['customer-app'] });
      void customerAppApi
        .overview(locale)
        .then((o) => setWelcome(o.orders.length > 0 || !o.customer.isNew ? 'found' : 'new'))
        .catch(() => setWelcome('found'));
    },
    [qc, locale],
  );
  const webAppReady = boot.kind === 'ready' && !boot.web ? boot.webApp : null;
  const telegramSign = useSignIn(companyId, webAppReady, onLinked);
  const web = boot.kind === 'ready' ? boot.web : null;

  // ─── Brauzer: SMS kod bilan kirish va chiqish ─────────────────────────
  const [codeOpen, setCodeOpen] = useState(false);
  const pendingSign = useRef<((ok: boolean) => void) | null>(null);
  const closeCode = useCallback((ok: boolean) => {
    setCodeOpen(false);
    pendingSign.current?.(ok);
    pendingSign.current = null;
  }, []);
  const webSignIn = useCallback((): Promise<boolean> => {
    setCodeOpen(true);
    return new Promise<boolean>((resolve) => {
      pendingSign.current = resolve;
    });
  }, []);
  const toGuest = useCallback(() => {
    clearWebToken(companyId);
    setAttempt((n) => n + 1);
    void qc.resetQueries({ queryKey: ['customer-app'] });
  }, [companyId, qc]);
  useEffect(() => {
    if (!web) return;
    // Saqlangan token o'lgan (chiqilgan, raqam o'zgargan) — mehmonga qaytadi.
    customerAppApi.setUnauthorizedHandler(() => {
      if (readWebToken(companyId)) toGuest();
    });
    return () => customerAppApi.setUnauthorizedHandler(null);
  }, [web, companyId, toGuest]);
  const signOut = useCallback(async () => {
    await customerAppApi.logout().catch(() => null);
    toGuest();
  }, [toGuest]);
  const pickLocale = useCallback(
    (l: CustomerAppLocale) => {
      if (web) saveWebLocale(l);
      setPicked(l);
    },
    [web],
  );
  const sign = web
    ? { canAsk: web.webLogin || !!web.telegramLogin, state: 'idle' as const, signIn: webSignIn }
    : telegramSign;
  // Server aytgan rang (yangi server) yoki eslab qolingani; noma'lum — betaraf.
  const bootColor =
    boot.kind === 'ready'
      ? (boot.session.brandColor !== undefined ? boot.session.brandColor : (web?.brandColor ?? cachedColor))
      : cachedColor;
  // Mehmon tokeni bor (yangi server) — Kabinet raqamsiz ham ochiladi.
  const guest = boot.kind === 'ready' && !boot.session.linked && Boolean(boot.session.guestToken);

  return (
    // Oddiy brauzerda keng ekranda — telefon kartasi (Telegram'da emas).
    <ThemeRoot framed={!!web} accent={bootColor === undefined ? undefined : brandTones(bootColor)}>
      {/* Ekran tarkibidan OLDIN — `sticky` faqat oqimda ishlaydi. */}
      {web ? <BrowserBackButton t={t} /> : null}
      {boot.kind === 'ready' && (boot.session.linked || guest) ? (
        // Bitta daraxt: mehmon kirgach ham ekran (to'ldirilgan forma) yo'qolmaydi.
        <LinkedApp
          t={t}
          locale={locale}
          companyId={companyId}
          webApp={boot.webApp}
          setLocale={pickLocale}
          web={
            web
              ? {
                  loginEnabled: web.webLogin || !!web.telegramLogin,
                  sms: web.webLogin,
                  telegram: !!web.telegramLogin,
                  signOut,
                  hasBot: !!web.botUsername,
                }
              : null
          }
          guest={!boot.session.linked}
          signIn={sign.signIn}
          signInState={sign.state}
          canSignIn={sign.canAsk}
          welcome={welcome}
          clearWelcome={() => setWelcome(null)}
          initialColor={bootColor}
        />
      ) : (
        <div className="mx-auto max-w-lg">
          {boot.kind === 'loading' ? <ScreenSkeleton /> : null}
          {boot.kind === 'outside' ? (
            <NotFoundState title={t('customerApp.blank.outsideTitle')} text={t('customerApp.openInTelegram')} />
          ) : null}
          {boot.kind === 'error' ? (
            <Retry t={t} onRetry={() => setAttempt((n) => n + 1)} />
          ) : null}
          {boot.kind === 'ready' && !boot.session.linked ? (
            <NotLinked t={t} webApp={boot.webApp} companyName={boot.session.companyName} sign={telegramSign} />
          ) : null}
        </div>
      )}
      {web && codeOpen ? (
        <CodeSheetHost t={t} locale={locale} companyId={companyId} webApp={boot.kind === 'ready' ? boot.webApp : null}
          sms={!!web?.webLogin}
          telegram={!!web?.telegramLogin}
          onDone={(token, isNew) => {
            saveWebToken(companyId, token);
            setBoot((b) =>
              b.kind === 'ready'
                ? { ...b, session: { linked: true, token, locale, companyName: b.session.companyName } }
                : b,
            );
            void qc.invalidateQueries({ queryKey: ['customer-app'] });
            setWelcome(isNew ? 'new' : 'found');
            closeCode(true);
          }}
          onClose={() => closeCode(false)}
        />
      ) : null}
    </ThemeRoot>
  );
}

function LinkedApp({
  t,
  locale,
  companyId,
  webApp,
  web,
  setLocale,
  guest,
  signIn,
  signInState,
  canSignIn,
  welcome,
  clearWelcome,
  initialColor,
}: Omit<AppCtx, 'go'> & { initialColor?: string | null }) {
  const go = useGo(companyId);
  const qc = useQueryClient();
  // Korxona rangi (rahbar sozlamasi) — kelgach butun ilova va Telegram tepa paneli.
  const { data } = useQuery({
    queryKey: overviewKey(locale),
    queryFn: () => customerAppApi.overview(locale),
  });
  const family = data?.viewer?.family === true;
  // Kartalar orasida almashish: yangi token, butun kesh — boshqa odamniki.
  const switchCard = useCallback(
    async (customerId: string) => {
      await customerAppApi.switchCard(customerId);
      haptic(webApp, 'success');
      go();
      await qc.resetQueries({ queryKey: ['customer-app'] });
    },
    [qc, go, webApp],
  );
  // Kirishdan OLDIN rozilik oynasi (`consent.tsx`). Eski server (`privacy`
  // yo'q) — oynasiz, avvalgidek.
  const [consentAsk, setConsentAsk] = useState<((ok: boolean) => void) | null>(null);
  const askPromo = data?.privacy?.askPromo === true;
  const serverHasPrivacy = !data || data.privacy !== undefined;
  const askConsent = useCallback(
    (): Promise<boolean> =>
      serverHasPrivacy
        ? new Promise<boolean>((resolve) => setConsentAsk(() => resolve))
        : Promise.resolve(true),
    [serverHasPrivacy],
  );
  const settleConsent = useCallback(
    (promoSms: boolean | null) => {
      if (promoSms !== null) savePendingConsent(companyId, promoSms);
      consentAsk?.(promoSms !== null);
      setConsentAsk(null);
    },
    [companyId, consentAsk],
  );
  const gatedSignIn = useMemo(
    () => (signIn ? async () => (await askConsent()) && signIn() : undefined),
    [signIn, askConsent],
  );
  const ctx = useMemo<AppCtx>(
    () => ({ t, locale, companyId, webApp, web, go, setLocale, guest, signIn: gatedSignIn, signInState, canSignIn, welcome, clearWelcome, family, switchCard, askConsent }),
    [t, locale, companyId, webApp, web, go, setLocale, guest, gatedSignIn, signInState, canSignIn, welcome, clearWelcome, family, switchCard, askConsent],
  );
  const consentDone = useCallback(() => qc.invalidateQueries({ queryKey: ['customer-app'] }), [qc]);
  // Ma'lumot kelguncha — birinchi javobdagi / eslab qolingan rang.
  const color = data?.brand ? data.brand.color : initialColor;
  const tones = brandTones(color);
  useEffect(() => {
    if (data?.brand) saveBrandColor(companyId, data.brand.color ?? null);
  }, [companyId, data?.brand]);
  useEffect(() => {
    webApp.setHeaderColor?.(webApp.colorScheme === 'dark' ? tones.accentDark : tones.accent);
  }, [webApp, tones.accent, tones.accentDark]);
  return (
    <AppProvider value={ctx}>
      <div
        className="ca-brand"
        style={{ ['--ca-accent' as string]: tones.accent, ['--ca-accent-dark' as string]: tones.accentDark }}
      >
      <Routes>
        {/* Tab ekranlari — pastda suzuvchi tab-bar bilan. */}
        <Route element={<TabShell />}>
          <Route index element={<HomeTab />} />
          <Route path="orders" element={<OrdersTab />} />
          <Route path="prices" element={<PricesTab />} />
          <Route path="bonus" element={<BonusTab />} />
          <Route path="me" element={<MeTab />} />
        </Route>
        <Route path="contact" element={<AboutScreen />} />
        <Route path="payments" element={<PaymentsScreen />} />
        <Route path="addresses" element={<AddressesScreen />} />
        {/* Ichki ekranlar — Telegram «Orqaga» tugmasi bilan, tab-barsiz. */}
        <Route path="o/:orderNumber" element={<OrderScreen />} />
        <Route path="new" element={<NewOrderScreen />} />
        <Route path="works" element={<WorksScreen />} />
        <Route path="news" element={<NewsScreen />} />
        <Route path="news/:id" element={<NewsDetailScreen />} />
        <Route path="messages" element={<MessagesScreen />} />
        <Route path="privacy" element={<PrivacyScreen />} />
        <Route path="*" element={<UnknownPage />} />
      </Routes>
      {consentAsk ? (
        <ConsentSheet mode="signIn" askPromo={askPromo} onAccept={(p) => settleConsent(p)} onClose={() => settleConsent(null)} />
      ) : null}
      {!guest && data?.privacy && !data.privacy.consented ? (
        <ConsentGate askPromo={data.privacy.askPromo} onDone={consentDone} />
      ) : null}
      <ConfirmHost />
      </div>
    </AppProvider>
  );
}

const TABS = [
  { path: '', key: 'customerApp.tabs.home', Icon: House },
  { path: 'orders', key: 'customerApp.tabs.orders', Icon: Package },
  { path: 'new', key: 'customerApp.tabs.new', Icon: Plus },
  { path: 'prices', key: 'customerApp.tabs.prices', Icon: Sparkles },
  { path: 'me', key: 'customerApp.tabs.me', Icon: UserRound },
] as const;

/**
 * Bonus dasturi yoqilgan bo'lsa «Xizmatlar» o'rnida «Bonus» (rahbar
 * 2026-12-03: bonus uchun alohida joy). Beshinchi joy yo'q — o'rtadagi
 * katta tugma bilan olti joy torayib qolardi; narxlar bosh sahifadagi
 * kalkulyator va «Xizmatlar» havolasidan ochiladi. Yaqinining kartasi va
 * mehmon — bonus yo'q, o'zgarmaydi.
 */
const BONUS_TAB = { path: 'bonus', key: 'customerApp.tabs.bonus', Icon: Coins } as const;

function useTabs() {
  const { guest, family } = useApp();
  const { data } = useQuery({
    queryKey: ['customer-app', 'bonus'],
    queryFn: customerAppApi.bonus,
    staleTime: 60_000,
    enabled: !guest && !family,
  });
  const on = !guest && !family && Boolean(data?.program);
  return on ? TABS.map((tab) => (tab.path === 'prices' ? BONUS_TAB : tab)) : TABS;
}

function TabShell() {
  return (
    <>
      <TopBar />
      <Outlet />
      <TabBar />
    </>
  );
}

/** Pastki panel — 5 joy, o'rtada asosiy amal (yangi buyurtma). */
function TabBar() {
  const { t, webApp, companyId } = useApp();
  const tabs = useTabs();
  return (
    <nav className="fixed inset-x-0 bottom-0 z-20 px-3 pb-[max(env(safe-area-inset-bottom),12px)]">
      <div
        className="mx-auto grid max-w-md grid-cols-5 items-center gap-0.5 rounded-[18px] bg-(--card) p-1.5"
        style={{ boxShadow: '0 16px 36px -14px rgba(11,60,100,.4), 0 0 0 1px var(--line)' }}
      >
        {tabs.map(({ path, key, Icon }) =>
          path === 'new' ? (
            <NavLink
              key={key}
              to={`/tg/${companyId}/new`}
              onClick={() => haptic(webApp, 'tap')}
              aria-label={t(key)}
              className="ca-press -mt-6 flex size-[54px] items-center justify-center justify-self-center rounded-[14px] text-white"
              style={{ background: 'var(--accent)', boxShadow: 'var(--accent-shadow)' }}
            >
              <Icon className="size-6" strokeWidth={2.6} />
            </NavLink>
          ) : (
            <NavLink
              key={key}
              to={`/tg/${companyId}${path ? `/${path}` : ''}`}
              end
              onClick={() => haptic(webApp, 'select')}
              className="ca-press flex flex-col items-center gap-0.5 rounded-[14px] py-2 text-[12px] font-bold tracking-tight transition-colors"
              style={({ isActive }) =>
                isActive ? { background: 'var(--accent-soft)', color: 'var(--accent)' } : { color: 'var(--muted)' }
              }
            >
              <Icon className="size-5.5" strokeWidth={2.2} />
              {t(key)}
            </NavLink>
          ),
        )}
      </div>
    </nav>
  );
}

/** Raqam so'ralgach Kabinet shuncha kutadi — keyin botdagi yo'lni aytadi. */
const LINK_WAIT_MS = 30_000;
const LINK_POLL_MS = 1_500;

/**
 * «Telegram raqami bilan kirish» — kirish ham, ro'yxatdan o'tish ham BITTA
 * tugma: raqam bazada bo'lsa eski kartaga ulanadi, bo'lmasa hisob ochiladi
 * (qarorni server qiladi). Telegram 6.9+ da raqam shu yerda so'raladi
 * (`requestContact`): u botga oddiy kontakt bo'lib boradi va bot uni Kabinet
 * uchun ulaydi (`expectContact` belgisi); Kabinet `session` ni qayta so'rab
 * ulanishni kutadi. Callback'dagi raqamga ishonilmaydi — u imzolanmagan.
 * `signIn` — ulanganda `true`, rad etilsa / vaqt o'tsa `false`.
 */
function useSignIn(
  companyId: string,
  webApp: TelegramWebApp | null,
  onLinked: (session: CustomerAppSession) => void,
) {
  const canAsk =
    !!webApp && typeof webApp.requestContact === 'function' && (webApp.isVersionAtLeast?.('6.9') ?? true);
  const [state, setState] = useState<SignInState>('idle');
  const pending = useRef<((ok: boolean) => void) | null>(null);
  const finish = useCallback((ok: boolean) => {
    pending.current?.(ok);
    pending.current = null;
  }, []);

  useEffect(() => {
    if (state !== 'waiting' || !webApp) return;
    let alive = true;
    const deadline = Date.now() + LINK_WAIT_MS;
    let timer = 0;
    const tick = async () => {
      if (!alive) return;
      try {
        const session = await customerAppApi.session(companyId, webApp.initData);
        if (!alive) return;
        if (session.linked) {
          haptic(webApp, 'success');
          setState('idle');
          onLinked(session);
          finish(true);
          return;
        }
      } catch {
        // Tarmoq uzilishi — keyingi urinishda qayta.
      }
      if (!alive) return;
      if (Date.now() >= deadline) {
        setState('slow');
        finish(false);
      } else timer = window.setTimeout(tick, LINK_POLL_MS);
    };
    timer = window.setTimeout(tick, LINK_POLL_MS);
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, [state, companyId, webApp, onLinked, finish]);

  const signIn = useCallback((): Promise<boolean> => {
    if (!webApp) return Promise.resolve(false);
    haptic(webApp, 'tap');
    if (!canAsk) {
      // Eski Telegram — botdagi «Raqamni ulashish» yo'li.
      webApp.close();
      return Promise.resolve(false);
    }
    finish(false);
    setState('waiting');
    // Belgi raqamdan OLDIN serverga yetsin: oyna ochilib, odam tugmani
    // bosguncha bu so'rov allaqachon tugagan bo'ladi.
    void customerAppApi.session(companyId, webApp.initData, { expectContact: true }).catch(() => null);
    return new Promise<boolean>((resolve) => {
      pending.current = resolve;
      webApp.requestContact?.((shared) => {
        if (!shared) {
          setState('declined');
          finish(false);
        }
      });
    });
  }, [webApp, canAsk, companyId, finish]);

  return { canAsk, state, signIn };
}

/**
 * Eski server (mehmon tokeni yo'q) — raqam ulanmaguncha Kabinet ochilmaydi.
 * Yangi serverda mehmon Kabinetni to'liq ko'radi (`LinkedApp guest`).
 */
function NotLinked({
  t,
  webApp,
  companyName,
  sign,
}: {
  t: T;
  webApp: TelegramWebApp;
  companyName: string;
  sign: ReturnType<typeof useSignIn>;
}) {
  const { canAsk, state, signIn } = sign;
  const note =
    state === 'declined'
      ? t('customerApp.notLinked.declined')
      : state === 'slow'
        ? t('customerApp.notLinked.slow')
        : null;

  return (
    <div className="ca-center flex flex-col items-center justify-center px-8 pb-40 text-center">
      <span
        className="ca-pop flex size-28 items-center justify-center rounded-3xl text-white"
        style={{ background: 'var(--brand)', boxShadow: 'var(--glow)' }}
      >
        <Smartphone className="size-14" />
      </span>
      <p className="mt-7 text-[14px] font-semibold text-(--muted)">{companyName}</p>
      <h1 className="mt-1 text-[26px] font-extrabold tracking-tight">
        {canAsk ? t('customerApp.notLinked.shareTitle') : t('customerApp.notLinked.title')}
      </h1>
      <p className="mt-2 text-[15.5px] text-(--muted)">
        {canAsk ? t('customerApp.notLinked.shareText') : t('customerApp.notLinked.text')}
      </p>
      {note ? <p className="mt-4 text-[14px] font-semibold">{note}</p> : null}
      <FloatingAction>
        {canAsk ? (
          <div className="flex flex-col gap-2.5">
            <PrimaryButton onClick={() => void signIn()} busy={state === 'waiting'} disabled={state === 'waiting'}>
              {state === 'waiting' ? t('customerApp.notLinked.waiting') : t('customerApp.notLinked.share')}
            </PrimaryButton>
            <PrimaryButton variant="soft" onClick={() => webApp.close()}>
              {t('customerApp.notLinked.back')}
            </PrimaryButton>
          </div>
        ) : (
          <PrimaryButton onClick={() => webApp.close()}>{t('customerApp.notLinked.back')}</PrimaryButton>
        )}
      </FloatingAction>
    </div>
  );
}

/** Mavjud bo'lmagan ichki manzil — jim yo'naltirish emas, aniq holat. */
function UnknownPage() {
  const { t, go } = useApp();
  return (
    <NotFoundState
      title={t('customerApp.blank.notFoundTitle')}
      text={t('customerApp.blank.notFoundText')}
      action={{ label: t('customerApp.blank.toHome'), onClick: () => go() }}
    />
  );
}

/**
 * Brauzerda Telegram'ning «Orqaga» tugmasi yo'q — o'rnida ekrandagi tugma.
 * Ekranlar avvalgidek `useBackButton` ni chaqiradi (`browserBackStore`).
 */
function BrowserBackButton({ t }: { t: T }) {
  const back = useSyncExternalStore(browserBackStore.subscribe, browserBackStore.get);
  const shown = back.visible && !!back.handler;
  // Sarlavha matni tugma ostida qolmasin — ichki ekranda sarlavha pastroqdan.
  useEffect(() => {
    document.documentElement.style.setProperty('--ca-hero-top', shown ? '4rem' : '1.5rem');
    // Sarlavhasiz ekranda qator oqimda — o'rtadagi holat (`.ca-center`) shuncha past.
    document.documentElement.style.setProperty('--ca-bar-h', shown ? '4rem' : '0px');
    return () => {
      document.documentElement.style.removeProperty('--ca-hero-top');
      document.documentElement.style.removeProperty('--ca-bar-h');
    };
  }, [shown]);
  if (!shown) return null;
  // Tugma o'z qatorida, qator QOTIRILGAN (bosh sahifalardagi `TopBar` kabi):
  // ilgari tugma `fixed` edi va ro'yxat aylantirilganda tarkib ustiga
  // chiqib qolardi («Barchasi» tugmasini yopardi — egasi, 2026-12-02).
  // Rangli sarlavha (Hero) bor ekranda qator uning bo'sh tepa qismi ustida turadi
  // (Hero unga `--ca-hero-top` bilan joy qoldiradi); sarlavhasiz ekranda — oqimda,
  // sahifa rangida. Farq CSS'da (`.ca-backbar`, `:has(.ca-hero)`).
  return (
    <div className="ca-backbar sticky top-0 z-40 flex h-16 items-center px-[max(12px,env(safe-area-inset-left))] pt-[env(safe-area-inset-top)]">
      <button
        type="button"
        aria-label={t('customerApp.code.back')}
        onClick={() => back.handler?.()}
        className="ca-press flex size-10 items-center justify-center rounded-full"
      >
        <ArrowLeft className="size-5" />
      </button>
    </div>
  );
}

/**
 * Brauzerda kirish — telefon va SMS kod (`CodeSheet`). Kontekstdan tashqarida
 * chiziladi (mehmon va mijoz daraxtidan mustaqil), shuning uchun o'z
 * `AppProvider` i bilan.
 */
function CodeSheetHost({
  t,
  locale,
  companyId,
  webApp,
  sms,
  telegram,
  onDone,
  onClose,
}: {
  t: T;
  locale: CustomerAppLocale;
  companyId: string;
  webApp: TelegramWebApp | null;
  sms: boolean;
  telegram: boolean;
  onDone: (token: string, isNew: boolean) => void;
  onClose: () => void;
}) {
  const go = useGo(companyId);
  if (!webApp) return null;
  return (
    <AppProvider value={{ t, locale, companyId, webApp, go, setLocale: () => undefined }}>
      <WebLoginSheet
        companyId={companyId}
        sms={sms}
        telegram={telegram}
        onDone={onDone}
        onClose={onClose}
      />
    </AppProvider>
  );
}

/**
 * Qisqa havola — `/c/<korxona>`: korxona mijozlarga beradigan (QR, sayt)
 * brauzer manzili. Kabinet bitta — `/tg/<korxona>` ga o'tadi.
 */
export function CustomerAppShortLink() {
  const { companyId = '' } = useParams();
  return <Navigate to={`/tg/${companyId}`} replace />;
}
