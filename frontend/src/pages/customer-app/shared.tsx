import { createContext, useCallback, useContext, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { CircleAlert, RefreshCw } from 'lucide-react';
import { dictFor } from '@/i18n/resources';
import { useLocaleLoaded } from '@/i18n/useLocaleLoaded';
import type { Locale, TranslationParams } from '@/i18n';
import { getNestedValue, interpolate } from '@/i18n/utils';
import { formatNumber } from '@/lib/number-format';
import { askConfirm, type ConfirmOptions } from './confirm-store';
import type {
  CustomerAppLocale,
  CustomerAppProgress,
  TelegramWebApp,
} from '@/modules/customer-app';

/**
 * Mini App ichidagi umumiy narsalar: kontekst, tarjima, pul, bosqichlar.
 *
 * Til — mijozning BOT tili (uz/ru), xodimning tanlovi emas: umumiy til
 * do'koni ishlatilmaydi (u xodim brauzerida saqlanadi). Kalitlar kodda
 * TO'LIQ yoziladi (`customerApp.…`) — build'dagi `check-i18n-keys` ularni
 * shunday izlaydi.
 */
export type T = (key: string, params?: TranslationParams) => string;

export function appLang(locale: CustomerAppLocale): Locale {
  return locale === 'ru' ? 'ru' : locale === 'uz-cyrl' ? 'uz-Cyrl' : locale === 'uz-new' ? 'uz-New' : locale === 'en' ? 'en' : 'uz-Latn';
}

/**
 * Til lug'ati alohida bo'lak: ochilish va til tanlash avval
 * `ensureLocale(appLang(…))` ni kutadi. Bu yerdagi `loaded` — zaxira: til boshqa
 * yo'l bilan almashsa (kirishdan keyin), lug'at kelgach matn yangilanadi.
 */
export function useAppT(locale: CustomerAppLocale): T {
  const lang = appLang(locale);
  const loaded = useLocaleLoaded(lang);
  return useCallback(
    (key, params) =>
      interpolate(
        getNestedValue(dictFor(lang) as Record<string, unknown>, key) ?? key,
        params,
      ),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `loaded`: lug'at keldi, `t` yangilansin
    [lang, loaded],
  );
}

export type AppCtx = {
  t: T;
  locale: CustomerAppLocale;
  companyId: string;
  webApp: TelegramWebApp;
  /** `/tg/<korxona>` dan keyingi yo'l. */
  go: (path?: string) => void;
  /** Til almashtirildi (serverda saqlangach) — ekran darhol shu tilda. */
  setLocale: (locale: CustomerAppLocale) => void;
  /**
   * Mehmon — raqamini hali ulashmagan. Ochiq qismlar (narxlar, ishlar, aloqa,
   * buyurtma formasi) ishlaydi; shaxsiy bo'limlar «Kirish» kartasini ko'rsatadi.
   */
  guest?: boolean;
  /** «Telegram raqami bilan kirish» — ulanganda `true` (bekor qilinsa `false`). */
  signIn?: () => Promise<boolean>;
  signInState?: SignInState;
  /**
   * Kirishdan OLDIN rozilik oynasi (shaxsiy ma'lumot — majburiy, aksiya SMS —
   * ixtiyoriy). `true` — rozi bo'ldi, kirish davom etadi.
   */
  askConsent?: () => Promise<boolean>;
  /** Telegram raqam so'rash oynasini qo'llaydimi (6.9+). */
  canSignIn?: boolean;
  /** Hozirgina kirdi: `found` — eski buyurtmalari bor, `new` — hisob ochildi. */
  welcome?: 'found' | 'new' | null;
  clearWelcome?: () => void;
  /** Oila a'zosining kartasi ko'rilyapti — ism, raqam, manzil o'zgarmaydi. */
  family?: boolean;
  /**
   * Telegramsiz — oddiy brauzerda ochilgan Kabinet. `loginEnabled` — korxona
   * «Mijozlarga SMS» ni yoqqan (SMS kod bilan kirish bor); `signOut` —
   * sessiyani serverda yopib, mehmonga qaytadi. Telegram'da `null`.
   */
  web?: {
    loginEnabled: boolean;
    /** SMS kod bilan kirish/ro'yxatdan o'tish bor. */
    sms?: boolean;
    /** Telegram orqali kirish bor (korxona boti). */
    telegram?: boolean;
    signOut: () => Promise<void>;
    hasBot: boolean;
  } | null;
  /** Boshqa kartaga o'tish (o'ziniki yoki kuzatayotgani). */
  switchCard?: (customerId: string) => Promise<void>;
};

export type SignInState = 'idle' | 'waiting' | 'declined' | 'slow';

const Ctx = createContext<AppCtx | null>(null);
export const AppProvider = Ctx.Provider;

export function useApp(): AppCtx {
  const ctx = useContext(Ctx);
  if (!ctx) throw new Error('CustomerApp konteksti yo‘q');
  return ctx;
}

export function useGo(companyId: string) {
  const navigate = useNavigate();
  return useCallback(
    (path = '') => navigate(`/tg/${companyId}${path ? `/${path}` : ''}`),
    [navigate, companyId],
  );
}

/** Telegram'ning o'z «Orqaga» tugmasi — ilova ichida ikkinchi strelka yo'q. */
/**
 * Telegram «Orqaga» tugmasi. `enabled = false` — ustida boshqa ekran ochiq
 * (masalan manzil xaritasi): ikki ekranning ikkala qaytishi birga ishlamasin.
 */
export function useBackButton(onBack: () => void, enabled = true) {
  const { webApp } = useApp();
  useEffect(() => {
    if (!enabled) return;
    webApp.BackButton.onClick(onBack);
    webApp.BackButton.show();
    return () => {
      webApp.BackButton.offClick(onBack);
      webApp.BackButton.hide();
    };
  }, [webApp, onBack, enabled]);
}

/**
 * Jonli ma'lumot: buyurtma holati, haydovchi yo'lda / yetib keldi. Mijoz
 * ilovani ochiq ushlab kutadi — qayta ochmaguncha eski holat turmasin.
 * Ilova yashirin bo'lsa (`refetchIntervalInBackground` yo'q) so'ralmaydi,
 * qaytganda react-query o'zi yangilaydi.
 */
export const LIVE_REFRESH = {
  refetchInterval: 30_000,
  refetchOnWindowFocus: true,
} as const;

/**
 * Botdagi suhbatga qaytish — ilova shu botdan ochilgan, shuning uchun uni
 * yopish mijozni AYNAN o'sha chatga qaytaradi. `t.me/<bot>` havolasi bu
 * yerda hech narsa qilmasdi (mijoz allaqachon o'sha chatda).
 */
export function backToChat(webApp: TelegramWebApp) {
  haptic(webApp, 'tap');
  webApp.close();
}

export function haptic(
  webApp: TelegramWebApp,
  kind: 'select' | 'success' | 'error' | 'tap',
) {
  const h = webApp.HapticFeedback;
  if (!h) return;
  if (kind === 'select') h.selectionChanged();
  else if (kind === 'tap') h.impactOccurred('light');
  else h.notificationOccurred(kind);
}

const UZ_MONTHS = ['yanvar', 'fevral', 'mart', 'aprel', 'may', 'iyun', 'iyul', 'avgust', 'sentabr', 'oktabr', 'noyabr', 'dekabr'];
const UZ_CYRL_MONTHS = ['январ', 'феврал', 'март', 'апрел', 'май', 'июн', 'июл', 'август', 'сентябр', 'октябр', 'ноябр', 'декабр'];

/**
 * Sana — «12-noyabr» / «12 ноября» (Toshkent). O'zbekcha qo'lda: ba'zi
 * brauzerlarda `uz` Intl yo'q va «M11 12» chiqadi.
 */
export function dayLabel(iso: string, locale: CustomerAppLocale): string {
  const d = new Date(new Date(iso).getTime() + 5 * 3_600_000);
  if (locale === 'ru' || locale === 'en') {
    return new Intl.DateTimeFormat(locale === 'ru' ? 'ru-RU' : 'en-GB', { day: 'numeric', month: 'long', timeZone: 'UTC' }).format(d);
  }
  return `${d.getUTCDate()}-${(locale === 'uz-cyrl' ? UZ_CYRL_MONTHS : UZ_MONTHS)[d.getUTCMonth()]}`;
}

/** Uzoq sana: boshqa yil bo'lsa yili bilan — 12 oylik bonus «24-dekabr» deb bugunga o'xshab qolmasin. */
export function farDayLabel(iso: string, locale: CustomerAppLocale, now = Date.now()): string {
  const year = (ms: number) => new Date(ms + 5 * 3_600_000).getUTCFullYear();
  const y = year(Date.parse(iso));
  const day = dayLabel(iso, locale);
  if (y === year(now)) return day;
  if (locale === 'ru' || locale === 'en') return `${day} ${y}`;
  return locale === 'uz-cyrl' ? `${y}-йил ${day}` : `${y}-yil ${day}`;
}

/** «19-noyabr, 14:05» — sana va Toshkent soati. */
export function dateTimeLabel(iso: string, locale: CustomerAppLocale): string {
  const d = new Date(new Date(iso).getTime() + 5 * 3_600_000);
  const hm = `${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`;
  return `${dayLabel(iso, locale)}, ${hm}`;
}

/**
 * Summa — bo'linmas bo'shliqlar bilan: «300 000 so'm» matn ichida qator oxirida
 * «300 / 000 so'm» bo'lib bo'linib ketardi (egasi, 2026-12-02: «sig'mayapti»).
 */
export function money(t: T, amount: number) {
  return t('customerApp.som', { amount: formatNumber(Math.round(amount)) }).replace(/ /g, ' ');
}

/**
 * Raqamdan keyingi bo'shliqlar bo'linmas: «15 000 so'm», «43 kun», «6 m²» qator
 * oxirida «15 000 / so'm» bo'lib uzilmasin. «×», «·», «—» atrofida bo'linish
 * qoladi. Server tayyorlagan matnlar va tarjimalar uchun.
 */
export function keepNumbersWhole<S extends string | null | undefined>(text: S): S {
  return (text ? text.replace(/(\d) (?=\S)/g, '$1\u00a0') : text) as S;
}

/** Xato — qayta urinish bilan. */
export function Retry({ t, onRetry }: { t: T; onRetry: () => void }) {
  return (
    <div className="ca-center flex flex-col items-center justify-center gap-3 px-8 pb-16 text-center">
      <span className="flex size-16 items-center justify-center rounded-full bg-(--card) shadow-(--shadow)">
        <CircleAlert className="size-8 text-(--muted)" />
      </span>
      <p className="text-[15px] font-medium">{t('customerApp.error')}</p>
      <button
        type="button"
        onClick={onRetry}
        className="ca-press flex items-center gap-1.5 rounded-full px-5 py-2.5 text-[15px] font-semibold text-white"
        style={{ background: 'var(--accent)', boxShadow: 'var(--accent-shadow)' }}
      >
        <RefreshCw className="size-4" />
        {t('customerApp.retry')}
      </button>
    </div>
  );
}

export function CenterNote({ children }: { children: React.ReactNode }) {
  return (
    <p className="mx-auto max-w-xs px-6 py-12 text-center text-[15px] text-(--muted)">
      {children}
    </p>
  );
}

/** Ixcham bosqich chizig'i. */
export function StageBar({ stages }: { stages: CustomerAppProgress['stages'] }) {
  return (
    <div className="flex gap-1">
      {stages.map((s, i) => (
        <span
          key={i}
          className="h-1.5 flex-1 rounded-full"
          style={{
            background: s.state === 'todo' ? 'var(--card-2)' : 'var(--accent)',
            opacity: s.state === 'current' ? 0.5 : 1,
          }}
        />
      ))}
    </div>
  );
}

/**
 * Tasdiq — Kabinetning o'z pastdan chiqadigan oynasi (`ConfirmHost`).
 * Brauzer `confirm` i («app.cleanet.uz says») va Telegram tizim oynasi
 * ATAYLAB ishlatilmaydi — ilova uslubidan tashqari.
 */
export function confirmAsk(webApp: TelegramWebApp, opts: ConfirmOptions): Promise<boolean> {
  haptic(webApp, 'tap');
  return askConfirm(opts);
}

