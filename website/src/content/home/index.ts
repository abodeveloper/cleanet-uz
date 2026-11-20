import { cyrillize } from '@/lib/cyrillic';
import type { HomeLocale } from '@/lib/site';
import type { HomeContent } from './types';
import { ru } from './ru';
import { uz } from './uz';

/** Kirill nusxa lotin matndan hosil bo'ladi — alohida yozilmaydi. */
const oz = cyrillize(uz);

const HOME: Record<HomeLocale, HomeContent> = { uz, oz, ru };

export const getHome = (locale: HomeLocale): HomeContent => HOME[locale];
export type { HomeContent, Block } from './types';
