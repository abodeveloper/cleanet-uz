import type { RewashCategory } from '@/modules/orders/rewash-categories';

/** Qayta yuvishni yuborish mumkinmi: kategoriya tanlangan, «boshqa» bo'lsa izoh bor. */
export function canSubmitRewash(
  category: RewashCategory | '',
  note: string,
): boolean {
  if (!category) return false;
  if (category === 'other' && !note.trim()) return false;
  return true;
}
