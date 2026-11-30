import { Inter, JetBrains_Mono, Plus_Jakarta_Sans } from 'next/font/google';

/**
 * Brend shriftlari (docs/agents/ui/i18n-brand.md): matn va sarlavhalar — Inter, faqat
 * «Cleanet» logotipi — Plus Jakarta Sans (unda kirill yo'q, shuning uchun
 * boshqa joyda ishlatilmaydi). Build paytida yuklanib, o'z serverimizdan.
 */
export const fontBody = Inter({ subsets: ['latin', 'cyrillic'], variable: '--font-body', display: 'swap' });
export const fontBrand = Plus_Jakarta_Sans({ subsets: ['latin'], weight: ['700', '800'], variable: '--font-brand', display: 'swap' });
export const fontMono = JetBrains_Mono({ subsets: ['latin', 'cyrillic'], weight: ['500', '600'], variable: '--font-mono', display: 'swap' });

export const fontClasses = `${fontBody.variable} ${fontBrand.variable} ${fontMono.variable}`;
