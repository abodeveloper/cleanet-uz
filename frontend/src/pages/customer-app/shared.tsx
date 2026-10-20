import { createContext, createElement, useCallback, useContext, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  CalendarCheck,
  CalendarClock,
  CircleAlert,
  CircleCheck,
  CircleX,
  Droplets,
  Hourglass,
  Package,
  PackageCheck,
  RefreshCw,
  Truck,
  Warehouse,
  Wind,
  type LucideIcon,
} from 'lucide-react';
import { resources } from '@/i18n/resources';
import type { Locale, TranslationParams } from '@/i18n';
import { getNestedValue, interpolate } from '@/i18n/utils';
import { formatNumber } from '@/lib/number-format';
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

export function useAppT(locale: CustomerAppLocale): T {
  const lang: Locale = locale === 'ru' ? 'ru' : 'uz-Latn';
  return useCallback(
    (key, params) =>
      interpolate(
        getNestedValue(resources[lang] as Record<string, unknown>, key) ??
          getNestedValue(resources['uz-Latn'] as Record<string, unknown>, key) ??
          key,
        params,
      ),
    [lang],
  );
}

export type AppCtx = {
  t: T;
  locale: CustomerAppLocale;
  companyId: string;
  webApp: TelegramWebApp;
  /** `/tg/<korxona>` dan keyingi yo'l. */
  go: (path?: string) => void;
};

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
export function useBackButton(onBack: () => void) {
  const { webApp } = useApp();
  useEffect(() => {
    webApp.BackButton.onClick(onBack);
    webApp.BackButton.show();
    return () => {
      webApp.BackButton.offClick(onBack);
      webApp.BackButton.hide();
    };
  }, [webApp, onBack]);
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

export function money(t: T, amount: number) {
  return t('customerApp.som', { amount: formatNumber(Math.round(amount)) });
}

/** Xato — qayta urinish bilan. */
export function Retry({ t, onRetry }: { t: T; onRetry: () => void }) {
  return (
    <div className="flex flex-col items-center gap-3 px-8 pt-28 text-center">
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

/**
 * Holat ikonkasi — server bergan EMOJI o'rniga (emoji botdagi xabar uchun).
 * Ilovada emoji ikonka bo'lib turganda bachkana ko'rinardi; bu yerda bitta
 * uslubdagi chiziqli ikonka.
 */
const STATUS_ICON: Record<string, LucideIcon> = {
  pending: CalendarClock,
  in_transit: Truck,
  pending_intake: Hourglass,
  queued: Hourglass,
  washing: Droplets,
  washed: Wind,
  packaging: Package,
  packaged: PackageCheck,
  pending_storage: Warehouse,
  in_storage: Warehouse,
  ready_for_delivery: CalendarCheck,
  out_for_delivery: Truck,
  completed: CircleCheck,
  cancelled: CircleX,
};

export function statusIcon(status: string): LucideIcon {
  return STATUS_ICON[status] ?? Package;
}

export function StatusIcon({
  status,
  ...props
}: { status: string } & React.ComponentProps<LucideIcon>) {
  return createElement(statusIcon(status), props);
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

/** Tasdiq — Telegram oynasi, bo'lmasa brauzer `confirm`. */
export function confirmAsk(webApp: TelegramWebApp, message: string): Promise<boolean> {
  return new Promise((resolve) => {
    if (webApp.showConfirm) webApp.showConfirm(message, resolve);
    else resolve(window.confirm(message));
  });
}

