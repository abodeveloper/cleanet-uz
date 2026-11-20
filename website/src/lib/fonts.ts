import { Inter, JetBrains_Mono, Unbounded } from 'next/font/google';

/** Shriftlar build paytida yuklab olinadi va o'z serverimizdan beriladi. */
export const fontBody = Inter({ subsets: ['latin', 'cyrillic'], variable: '--font-body', display: 'swap' });
export const fontDisplay = Unbounded({
  subsets: ['latin', 'cyrillic'],
  weight: ['500', '600', '700', '800'],
  variable: '--font-display',
  display: 'swap',
});
export const fontMono = JetBrains_Mono({
  subsets: ['latin', 'cyrillic'],
  weight: ['500', '600'],
  variable: '--font-mono',
  display: 'swap',
});

export const fontClasses = `${fontBody.variable} ${fontDisplay.variable} ${fontMono.variable}`;
