import { createTheme } from '@openuidev/react-ui';
import { SERIES_HEX } from '@/components/charts/palette';

/**
 * OpenUI komponentlari uchun Cleanet mavzusi — yorug' va qorong'i.
 * Asosiy ranglar ilova o'zgaruvchilaridan (`index.css`), ya'ni ilova
 * mavzusi o'zgarsa bu ham o'zgaradi; grafik palitrasi — tasdiqlangan
 * kategorik palitra (`components/charts/palette.ts`), JS hisoblaydi.
 */
const shared = {
  fontBody: '"Plus Jakarta Sans", system-ui, -apple-system, sans-serif',
  fontHeading: '"Plus Jakarta Sans", system-ui, -apple-system, sans-serif',
  fontLabel: '"Plus Jakarta Sans", system-ui, -apple-system, sans-serif',
  fontNumbers: '"Plus Jakarta Sans", system-ui, -apple-system, sans-serif',
  interactiveAccentDefault: '#14d34b',
  interactiveAccentHover: '#0fbf43',
  interactiveAccentPressed: '#0a9f38',
  interactiveAccentDisabled: 'rgb(20 211 75 / 0.4)',
  textBrand: 'var(--color-primary)',
  defaultChartPalette: SERIES_HEX,
  barChartPalette: SERIES_HEX,
  lineChartPalette: SERIES_HEX,
  areaChartPalette: SERIES_HEX,
  pieChartPalette: SERIES_HEX,
  radarChartPalette: SERIES_HEX,
  radialChartPalette: SERIES_HEX,
  horizontalBarChartPalette: SERIES_HEX,
} as const;

export const cleanetLightTheme = createTheme({
  ...shared,
  background: 'transparent',
  foreground: 'var(--color-foreground)',
  popoverBackground: 'var(--color-popover)',
  // Karta chat fonidan ajralib tursin (ikkalasi oq bo'lsa chegara ko'rinmasdi).
  elevatedLight: '#f7faf9',
  elevated: '#f7faf9',
  elevatedStrong: '#f2f6f5',
  elevatedIntense: '#eef3f2',
  sunkLight: 'rgb(0 42 48 / 0.03)',
  sunk: 'rgb(0 42 48 / 0.05)',
  sunkDeep: 'rgb(0 42 48 / 0.08)',
  textNeutralPrimary: 'var(--color-foreground)',
  textNeutralSecondary: 'var(--color-muted-foreground)',
  textNeutralTertiary: 'rgb(0 42 48 / 0.45)',
  textNeutralLink: '#0a9f38',
  textSuccessPrimary: '#0f9f3f',
  textInfoPrimary: '#0a7a2e',
  borderDefault: 'rgb(0 42 48 / 0.1)',
  borderInteractive: 'rgb(0 42 48 / 0.14)',
  borderAccent: 'rgb(20 211 75 / 0.25)',
  borderAccentEmphasis: 'rgb(20 211 75 / 0.5)',
  borderInteractiveSelected: '#14d34b',
  infoBackground: 'rgb(20 211 75 / 0.1)',
  successBackground: 'rgb(20 211 75 / 0.12)',
});

export const cleanetDarkTheme = createTheme({
  ...shared,
  background: 'transparent',
  foreground: 'var(--color-foreground)',
  popoverBackground: 'var(--color-popover)',
  elevatedLight: 'rgb(255 255 255 / 0.04)',
  elevated: 'rgb(255 255 255 / 0.04)',
  elevatedStrong: 'rgb(255 255 255 / 0.06)',
  elevatedIntense: 'rgb(255 255 255 / 0.08)',
  sunkLight: 'rgb(255 255 255 / 0.03)',
  sunk: 'rgb(255 255 255 / 0.05)',
  sunkDeep: 'rgb(0 0 0 / 0.2)',
  textNeutralPrimary: 'var(--color-foreground)',
  textNeutralSecondary: 'var(--color-muted-foreground)',
  textNeutralTertiary: 'rgb(240 253 244 / 0.5)',
  textNeutralLink: '#4ade80',
  textSuccessPrimary: '#4ade80',
  textInfoPrimary: '#86efac',
  borderDefault: 'rgb(255 255 255 / 0.12)',
  borderInteractive: 'rgb(255 255 255 / 0.16)',
  borderAccent: 'rgb(20 211 75 / 0.3)',
  borderAccentEmphasis: 'rgb(20 211 75 / 0.55)',
  borderInteractiveSelected: '#14d34b',
  infoBackground: 'rgb(20 211 75 / 0.12)',
  successBackground: 'rgb(20 211 75 / 0.14)',
});
