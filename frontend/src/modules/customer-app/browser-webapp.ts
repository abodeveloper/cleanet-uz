import type { TelegramWebApp } from './telegram-webapp';

/**
 * Telegramsiz (oddiy brauzerda) ochilgan Kabinet uchun `TelegramWebApp`
 * moslamasi. Ekran fayllari SDK'ni chaqiraveradi — ularda `if (telegram)`
 * tarqalmaydi, farq faqat shu yerda:
 * - «Orqaga» — ekrandagi o'z tugmamiz (`BrowserBackButton`), shu do'kon orqali;
 * - havolalar — yangi oynada;
 * - «Savol berish» (`close`) — korxona botiga havola, bot bo'lmasa hech narsa;
 * - tasdiq — `confirmAsk` Kabinetning o'z oynasi (`ConfirmHost`), hamma joyda bir xil;
 * - raqam so'rash (`requestContact`) yo'q — raqam almashtirish Telegram'da.
 */
type BackState = { visible: boolean; handler: (() => void) | null };

let back: BackState = { visible: false, handler: null };
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

export const browserBackStore = {
  subscribe(l: () => void) {
    listeners.add(l);
    return () => listeners.delete(l);
  },
  get: (): BackState => back,
};

const open = (url: string) => {
  window.open(url, '_blank', 'noopener');
};

export function createBrowserWebApp(opts: { botUsername: string | null }): TelegramWebApp {
  const dark = window.matchMedia?.('(prefers-color-scheme: dark)').matches === true;
  return {
    initData: '',
    colorScheme: dark ? 'dark' : 'light',
    ready() {},
    expand() {},
    close() {
      if (opts.botUsername) open(`https://t.me/${opts.botUsername}`);
    },
    openLink: open,
    openTelegramLink: open,
    BackButton: {
      show() {
        back = { ...back, visible: true };
        emit();
      },
      hide() {
        back = { ...back, visible: false };
        emit();
      },
      onClick(cb) {
        back = { ...back, handler: cb };
        emit();
      },
      offClick(cb) {
        if (back.handler === cb) {
          back = { ...back, handler: null };
          emit();
        }
      },
    },
  };
}
