import { createContext, useCallback, useContext, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Check, CircleAlert, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { resources } from '@/i18n/resources';
import type { Locale, TranslationParams } from '@/i18n';
import { getNestedValue, interpolate } from '@/i18n/utils';
import { formatNumber } from '@/lib/number-format';
import { cn } from '@/lib/utils';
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

export function Card({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section
      className={cn(
        'rounded-2xl border border-border bg-card p-4 shadow-[var(--shadow-card)]',
        className,
      )}
    >
      {children}
    </section>
  );
}

export function CardTitle({ children }: { children: React.ReactNode }) {
  return (
    <h2 className="mb-3 text-sm font-semibold text-muted-foreground">
      {children}
    </h2>
  );
}

export function CenterNote({ children }: { children: React.ReactNode }) {
  return (
    <p className="mx-auto mt-16 max-w-xs text-center text-sm text-muted-foreground">
      {children}
    </p>
  );
}

export function Retry({ t, onRetry }: { t: T; onRetry: () => void }) {
  return (
    <div className="mt-24 flex flex-col items-center gap-3 text-center">
      <CircleAlert className="size-8 text-muted-foreground" />
      <p className="text-sm">{t('customerApp.error')}</p>
      <Button variant="outline" onClick={onRetry}>
        <RefreshCw className="size-4" />
        {t('customerApp.retry')}
      </Button>
    </div>
  );
}

/** Ixcham bosqich chizig'i — bosh ekran kartasi uchun. */
export function StageBar({ stages }: { stages: CustomerAppProgress['stages'] }) {
  const current = stages.findIndex((s) => s.state === 'current');
  const label = stages[current]?.title ?? stages[stages.length - 1]?.title;
  return (
    <div className="space-y-1.5">
      <div className="flex gap-1">
        {stages.map((s, i) => (
          <span
            key={i}
            className={cn(
              'h-1.5 flex-1 rounded-full',
              s.state === 'done' && 'bg-primary',
              s.state === 'current' && 'bg-primary/60 animate-pulse',
              s.state === 'todo' && 'bg-muted',
            )}
          />
        ))}
      </div>
      {label ? (
        <p className="text-xs text-muted-foreground">
          {current >= 0 ? `${current + 1}/${stages.length} · ` : ''}
          {label}
        </p>
      ) : null}
    </div>
  );
}

/** To'liq bosqichlar — buyurtma tafsilotida. */
export function StageList({ stages }: { stages: CustomerAppProgress['stages'] }) {
  return (
    <ol>
      {stages.map((s, i) => (
        <li key={i} className="flex gap-3">
          <span className="flex flex-col items-center">
            <span
              className={cn(
                'flex size-5 items-center justify-center rounded-full border-2',
                s.state === 'done' && 'border-primary bg-primary text-primary-foreground',
                s.state === 'current' && 'border-primary bg-background',
                s.state === 'todo' && 'border-border bg-background',
              )}
            >
              {s.state === 'done' ? <Check className="size-3" /> : null}
              {s.state === 'current' ? (
                <span className="size-2 rounded-full bg-primary" />
              ) : null}
            </span>
            {i < stages.length - 1 ? (
              <span
                className={cn(
                  'my-0.5 min-h-4 w-0.5 flex-1',
                  s.state === 'done' ? 'bg-primary' : 'bg-border',
                )}
              />
            ) : null}
          </span>
          <span
            className={cn(
              'pb-3 text-sm leading-5',
              s.state === 'current' && 'font-semibold',
              s.state === 'todo' && 'text-muted-foreground',
            )}
          >
            {s.title}
          </span>
        </li>
      ))}
    </ol>
  );
}

export function Row({
  label,
  value,
  strong,
  tone,
}: {
  label: string;
  value: string;
  strong?: boolean;
  tone?: 'danger';
}) {
  return (
    <div className="flex items-baseline justify-between gap-3">
      <span className="text-muted-foreground">{label}</span>
      <span
        className={cn(
          'text-right tabular-nums',
          strong && 'font-semibold',
          tone === 'danger' && 'text-destructive',
        )}
      >
        {value}
      </span>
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
