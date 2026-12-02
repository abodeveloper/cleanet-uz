/**
 * Telegram Mini App SDK — faqat kerakli qismi. Skript faqat `/tg` da
 * yuklanadi: qolgan sahifalarga tashqi skript qo'shilmasin.
 */
export interface TelegramWebApp {
  initData: string;
  /** Imzosiz nusxa — faqat KO'RSATISH uchun (rasm); serverga ishonch `initData` dan. */
  initDataUnsafe?: { user?: { photo_url?: string } };
  colorScheme: 'light' | 'dark';
  ready(): void;
  expand(): void;
  close(): void;
  setHeaderColor?(color: string): void;
  setBackgroundColor?(color: string): void;
  /** Tashqi sahifa (Click to'lovi) — Telegram ichidagi brauzerda. */
  openLink?(url: string): void;
  /** `t.me/...` havolasi — Telegram ICHIDA (chat ochiladi). */
  openTelegramLink?(url: string): void;
  showConfirm?(message: string, cb: (ok: boolean) => void): void;
  HapticFeedback?: {
    impactOccurred(style: 'light' | 'medium' | 'heavy' | 'rigid' | 'soft'): void;
    notificationOccurred(type: 'error' | 'success' | 'warning'): void;
    selectionChanged(): void;
  };
  /** Pastdagi tizim tugmasi — Telegram uni o'zi chizadi (mavzu rangida). */
  MainButton?: {
    setParams(p: {
      text?: string;
      color?: string;
      text_color?: string;
      is_active?: boolean;
      is_visible?: boolean;
      has_shine_effect?: boolean;
    }): void;
    show(): void;
    hide(): void;
    enable(): void;
    disable(): void;
    showProgress(leaveActive?: boolean): void;
    hideProgress(): void;
    onClick(cb: () => void): void;
    offClick(cb: () => void): void;
  };
  isVersionAtLeast?(version: string): boolean;
  /**
   * Bot API 6.9+: telefon raqamini so'rash oynasi. Raqam botga ODDIY kontakt
   * xabari bo'lib keladi; callback faqat «ulashdimi» (`true`/`false`) —
   * raqamning o'zi bu yerda yo'q va unga ishonilmaydi.
   */
  requestContact?(cb?: (shared: boolean) => void): void;
  setBottomBarColor?(color: string): void;
  BackButton: {
    show(): void;
    hide(): void;
    onClick(cb: () => void): void;
    offClick(cb: () => void): void;
  };
}

declare global {
  interface Window {
    Telegram?: { WebApp?: TelegramWebApp };
  }
}

const SDK_URL = 'https://telegram.org/js/telegram-web-app.js';

let loading: Promise<TelegramWebApp | null> | null = null;

export function loadTelegramWebApp(): Promise<TelegramWebApp | null> {
  if (window.Telegram?.WebApp) return Promise.resolve(window.Telegram.WebApp);
  loading ??= new Promise((resolve) => {
    const script = document.createElement('script');
    script.src = SDK_URL;
    script.async = true;
    script.onload = () => resolve(window.Telegram?.WebApp ?? null);
    script.onerror = () => resolve(null);
    document.head.appendChild(script);
  });
  return loading;
}
