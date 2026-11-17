import { createTheme } from '@openuidev/react-ui';

/**
 * OpenUI komponentlari uchun Cleanet mavzusi — yorug' va qorong'i.
 * Asosiy ranglar ilova o'zgaruvchilaridan (`index.css`), ya'ni ilova
 * mavzusi o'zgarsa bu ham o'zgaradi; grafik palitrasi — tasdiqlangan
 * kategorik palitra (`components/charts/palette.ts`), JS hisoblaydi.
 */
/**
 * Grafik ranglari — tasdiqlangan kategorik palitra (`components/charts/palette.ts`)
 * ranglari, lekin OpenUI TARTIBIDA: u ranglarni palitraning O'RTASIDAN oladi
 * (`getDistributedColors`: 1 ta → [4], 2 ta → [3, 5], 3 ta → [3, 4, 5] …).
 * Shuning uchun o'rtada ko'k · yashil · sariq, chetlarda qolganlari; qizil eng
 * chetda — faqat 8 bo'lakda chiqadi (2 seriyada «yomon» ma'nosini bermasin).
 * Bitta rang tuslari sinab ko'rilgan va rad etilgan («hammasi yashil — g'alati»).
 */
const CLEANET_SERIES = [
  '#e34948', // qizil — faqat 8 bo'lakda
  '#008300',
  '#e87ba4',
  '#2a78d6', // ko'k
  '#1baf7a', // yashil (yolg'iz seriya)
  '#eda100', // sariq
  '#4a3aa7',
  '#eb6834',
];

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
  defaultChartPalette: CLEANET_SERIES,
  barChartPalette: CLEANET_SERIES,
  lineChartPalette: CLEANET_SERIES,
  areaChartPalette: CLEANET_SERIES,
  pieChartPalette: CLEANET_SERIES,
  radarChartPalette: CLEANET_SERIES,
  radialChartPalette: CLEANET_SERIES,
  horizontalBarChartPalette: CLEANET_SERIES,
} as const;

export const cleanetLightTheme = createTheme({
  ...shared,
  // DIQQAT: OpenUI'da `foreground` — SIRT (tooltip, karusel, sana tanlagich,
  // o'chirgich foni), matn rangi EMAS; matn — `textNeutral*`. Ilgari matn
  // rangiga bog'langan edi va tooltip yorug' rejimda qop-qora chiqardi.
  // `background` — segmentlar orasidagi tirqish va teskari belgi foni.
  background: 'var(--color-card)',
  foreground: 'var(--color-card)',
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
  // DIQQAT: OpenUI'da `foreground` — SIRT (tooltip, karusel, sana tanlagich,
  // o'chirgich foni), matn rangi EMAS; matn — `textNeutral*`. Ilgari matn
  // rangiga bog'langan edi va tooltip yorug' rejimda qop-qora chiqardi.
  // `background` — segmentlar orasidagi tirqish va teskari belgi foni.
  background: 'var(--color-card)',
  foreground: 'var(--color-card)',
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
