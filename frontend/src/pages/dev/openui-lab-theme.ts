import { createTheme } from '@openuidev/react-ui';

/**
 * OpenUI sinov — Cleanet brendiga mos tema.
 *
 * Muhim: bitta seriyali grafik palitraning O'RTA rangini oladi
 * (`getDistributedColors` midIndex). Shuning uchun o'rtada yashil turadi.
 */
const CLEANET_CHART_PALETTE = [
  '#002a30',
  '#0a7a2e',
  '#0a9f38',
  '#14d34b', // o'rta — bitta LineChart shu rangda
  '#4ade80',
  '#f59e0b',
  '#14b8a6',
  '#8b5cf6',
];

/** Ko‘k accentlarni Cleanet yashiliga almashtirish. */
export const cleanetOpenUiTheme = createTheme({
  background: '#eef2f2',
  foreground: '#002a30',
  // Odatiy elevated — qora 2–8%: ochiq fonda ham zaif. KPI kartasi oq.
  elevatedLight: '#ffffff',
  elevated: '#ffffff',
  elevatedStrong: '#ffffff',
  elevatedIntense: '#ffffff',
  interactiveAccentDefault: '#14d34b',
  interactiveAccentHover: '#0a9f38',
  interactiveAccentPressed: '#0a7a2e',
  interactiveAccentDisabled: 'rgb(20 211 75 / 0.4)',
  textBrand: '#0a9f38',
  textInfoPrimary: '#0a7a2e',
  textInfoInverted: '#dcfce7',
  textSuccessPrimary: '#0f9f3f',
  borderAccent: 'rgb(20 211 75 / 0.2)',
  borderAccentEmphasis: 'rgb(20 211 75 / 0.45)',
  borderInfo: 'rgb(20 211 75 / 0.2)',
  borderInfoEmphasis: '#14d34b',
  borderInteractiveSelected: '#14d34b',
  borderDefault: 'rgb(0 42 48 / 0.12)',
  infoBackground: 'rgb(20 211 75 / 0.12)',
  successBackground: 'rgb(220 252 231 / 1)',
  defaultChartPalette: CLEANET_CHART_PALETTE,
  barChartPalette: CLEANET_CHART_PALETTE,
  lineChartPalette: CLEANET_CHART_PALETTE,
  areaChartPalette: CLEANET_CHART_PALETTE,
  pieChartPalette: [
    '#14d34b',
    '#0a9f38',
    '#f59e0b',
    '#14b8a6',
    '#3b82f6',
    '#8b5cf6',
    '#ef4444',
    '#002a30',
  ],
  radarChartPalette: CLEANET_CHART_PALETTE,
  radialChartPalette: CLEANET_CHART_PALETTE,
  horizontalBarChartPalette: CLEANET_CHART_PALETTE,
});
