import type { Locale } from '@/lib/site';
import type { Dict } from './types';
import { uz } from './uz';
import { ru } from './ru';

const DICTS: Record<Locale, Dict> = { uz, ru };

export const getDict = (locale: Locale): Dict => DICTS[locale];
export type { Dict } from './types';
