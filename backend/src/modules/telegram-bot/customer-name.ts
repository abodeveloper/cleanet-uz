import type { Customer } from '../../entities/customer.entity';

/**
 * Javobsiz qo'ng'iroqdan ismsiz saqlangan odam (`name_unknown`, ism o'rnida
 * raqam) botda raqamini ulashdi — Telegram'dagi ismi olinadi. Aks holda
 * salomlashuv va Kabinetda «Assalomu alaykum, +998…!» chiqardi. Tanish
 * mijozning ismiga TEGILMAYDI.
 */
export function adoptTelegramName(
  customer: Pick<Customer, 'fullName' | 'nameUnknown'>,
  name?: string | null,
): void {
  const clean = name?.trim().slice(0, 255);
  if (!customer.nameUnknown || !clean) return;
  customer.fullName = clean;
  customer.nameUnknown = false;
}
