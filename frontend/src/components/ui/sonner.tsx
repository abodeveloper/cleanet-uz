import {
  CircleCheck,
  CircleX,
  Info,
  Loader2,
  TriangleAlert,
} from 'lucide-react';
import type { CSSProperties } from 'react';
import { Toaster as Sonner } from 'sonner';
import { resolveTheme } from '@/lib/theme';
import { useThemeStore } from '@/stores/theme-store';

/**
 * Qisqa xabar (toast) — shadcn ko'rinishi: oq karta, ma'no IKONKA rangida.
 * Rad etilgan: `richColors` — butun karta yashil/qizil bo'lib, bildirishnoma
 * kartasi yonida boshqa tizimnikidek turardi (2026-12-18).
 */
export function Toaster() {
  const theme = useThemeStore((s) => s.theme);

  return (
    <Sonner
      theme={resolveTheme(theme)}
      position="top-right"
      closeButton
      icons={{
        success: (
          <CircleCheck className="size-4 text-emerald-600 dark:text-emerald-400" />
        ),
        error: <CircleX className="size-4 text-red-600 dark:text-red-400" />,
        warning: (
          <TriangleAlert className="size-4 text-amber-600 dark:text-amber-400" />
        ),
        info: <Info className="size-4 text-blue-600 dark:text-blue-400" />,
        loading: <Loader2 className="size-4 animate-spin" />,
      }}
      style={
        {
          '--normal-bg': 'var(--color-popover)',
          '--normal-text': 'var(--color-popover-foreground)',
          '--normal-border': 'var(--color-border)',
          '--border-radius': '0.5rem',
        } as CSSProperties
      }
      toastOptions={{
        duration: 4000,
        classNames: {
          toast: 'pr-11!',
          // Yopish — burchakdan chiqib turmaydi, karta ichida.
          closeButton:
            'left-auto! right-2! top-1/2! size-7! -translate-y-1/2! transform-none! rounded-md! border-0! bg-transparent! text-muted-foreground! hover:bg-muted! hover:text-foreground!',
        },
      }}
    />
  );
}
