import { Toaster as Sonner } from 'sonner';
import { resolveTheme } from '@/lib/theme';
import { useThemeStore } from '@/stores/theme-store';

export function Toaster() {
  const theme = useThemeStore((s) => s.theme);

  return (
    <Sonner
      theme={resolveTheme(theme)}
      position="top-right"
      richColors
      closeButton
      toastOptions={{
        duration: 4000,
      }}
    />
  );
}
