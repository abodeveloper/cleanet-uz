import { useColorScheme as useNativewindColorScheme } from 'nativewind';
import { useEffect, useMemo } from 'react';
import { useThemeStore, type ThemeMode } from './theme-store';
import { palette, type ColorScheme, type ThemeColors } from './tokens';

/**
 * Foydalanuvchi tanlovini (`light`/`dark`/`system`) NativeWind'ga uzatadi.
 * Root layout'da bir marta chaqiriladi.
 */
export function useThemeSync() {
  const theme = useThemeStore((s) => s.theme);
  const { setColorScheme } = useNativewindColorScheme();

  useEffect(() => {
    setColorScheme(theme);
  }, [theme, setColorScheme]);
}

/** Hozirgi haqiqiy sxema — `system` allaqachon hisoblab berilgan. */
export function useColorScheme(): ColorScheme {
  const { colorScheme } = useNativewindColorScheme();
  return colorScheme === 'dark' ? 'dark' : 'light';
}

/** JS'dan rang kerak bo'lganda (navigatsiya, SVG, sheet) — shu hook. */
export function useThemeColors(): ThemeColors {
  const scheme = useColorScheme();
  return useMemo(() => palette[scheme], [scheme]);
}

export function useThemeMode(): {
  mode: ThemeMode;
  setMode: (mode: ThemeMode) => void;
} {
  const mode = useThemeStore((s) => s.theme);
  const setMode = useThemeStore((s) => s.setTheme);
  return { mode, setMode };
}
