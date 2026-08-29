import { Platform } from 'react-native';

/**
 * Rang tokenlari — `global.css` dagi CSS o'zgaruvchilarining JS ko'zgusi.
 *
 * NativeWind klasslari uchun CSS yetarli, lekin navigatsiya mavzusi, status bar,
 * SVG diagrammalar va native sheet'lar ranglarni JS'dan so'raydi. Ikkala ro'yxat
 * bir xil bo'lishi shart — `theme-tokens.spec.ts` buni tekshiradi.
 */
export const palette = {
  light: {
    background: '#eef2f2',
    foreground: '#002a30',
    card: '#ffffff',
    cardForeground: '#002a30',
    surface: '#ffffff',
    elevated: '#ffffff',
    primary: '#14d34b',
    primaryForeground: '#002a30',
    secondary: '#e2eaea',
    secondaryForeground: '#002a30',
    muted: '#e2eaea',
    mutedForeground: '#4a6569',
    accent: '#dcfce7',
    accentForeground: '#0a7a2e',
    destructive: '#ef4444',
    destructiveForeground: '#ffffff',
    success: '#0f9f3f',
    warning: '#f59e0b',
    info: '#0ea5e9',
    border: '#dce4e4',
    divider: '#eaf0f0',
    input: '#ebeeee',
    ring: '#14d34b',
    overlay: 'rgba(0, 42, 48, 0.45)',
  },
  dark: {
    background: '#002a30',
    foreground: '#f0fdf4',
    card: '#0a363c',
    cardForeground: '#f0fdf4',
    surface: '#0a363c',
    elevated: '#0d3f46',
    primary: '#14d34b',
    primaryForeground: '#002a30',
    secondary: '#0d3f46',
    secondaryForeground: '#f0fdf4',
    muted: '#0d3f46',
    mutedForeground: '#8fb0b5',
    accent: '#0a4d28',
    accentForeground: '#86efac',
    destructive: '#f87171',
    destructiveForeground: '#002a30',
    success: '#22c55e',
    warning: '#fbbf24',
    info: '#38bdf8',
    border: '#1e464c',
    divider: '#194247',
    input: '#1e464c',
    ring: '#14d34b',
    overlay: 'rgba(0, 15, 18, 0.6)',
  },
} as const;

export type ColorScheme = keyof typeof palette;
export type ThemeColors = Record<keyof (typeof palette)['light'], string>;

/** Diagramma seriyalari — bitta tizim bo'lib ko'rinsin (web `components/charts`). */
export const chartSeries = [
  '#14d34b',
  '#0ea5e9',
  '#f59e0b',
  '#a855f7',
  '#ef4444',
  '#14b8a6',
] as const;

/**
 * Mobil o'lchov konstantalari. Barmoq uchun minimal tegish maydoni 44pt —
 * iOS HIG va Material «minimum touch target» tavsiyasi.
 */
export const layout = {
  touchTarget: 44,
  screenPadding: 16,
  cardPadding: 16,
  gap: 12,
  tabBarHeight: 58,
  headerHeight: 52,
} as const;

/**
 * Ekran soyalari — iOS'da yumshoq rangli soya, Android'da `elevation`.
 *
 * **Android'da kartada soya YO'Q.** Tizim soyasi rangni qabul qilmaydi va
 * yumaloq burchaklarda quyuq dog' bo'lib chiqadi (`elevation` ni pasaytirish
 * ham yordam bermadi). Karta 1px chegara bilan ajraladi — Material 3 dagi
 * «outlined card» shakli. iOS'da esa rangli, yumshoq soya qoladi.
 *
 * `float` (FAB) va `bar` (panel) qoladi: doira va to'g'ri to'rtburchakda
 * burchak artefakti yo'q.
 */
export const shadow = {
  card: {
    shadowColor: '#002a30',
    shadowOpacity: 0.05,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 3 },
    elevation: Platform.OS === 'android' ? 0 : 2,
  },
  float: {
    shadowColor: '#002a30',
    shadowOpacity: 0.12,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 8 },
    elevation: 8,
  },
  /**
   * Ustidan suzib chiquvchi YUMALOQ sirt (toast, varaq usti).
   * Android'da soyasiz: kartadagi kabi burchak dog'i chiqmasin.
   */
  overlay: {
    shadowColor: '#002a30',
    shadowOpacity: 0.12,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 8 },
    elevation: Platform.OS === 'android' ? 0 : 8,
  },
  /** Pastki panel / header — yuqoriga qarab yumshoq chuqurlik. */
  bar: {
    shadowColor: '#002a30',
    shadowOpacity: 0.06,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: -2 },
    elevation: 4,
  },
} as const;
