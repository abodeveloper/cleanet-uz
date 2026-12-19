import { createContext, useContext } from 'react';

/**
 * ListToolbar ichidagi DateRangeFilter selectlar bilan bir xil ko'rinsin.
 * `embedded` — toolbar jadval kartasining ichida: filtrlar kulrang, chegarasiz.
 * `sheet` — telefondagi filtr oynasi ichida; `applied` — qidiruv ostidagi
 * tanlangan filtr belgisi.
 */
export type ListToolbarMode = boolean | 'embedded' | 'sheet' | 'applied';

export const ListToolbarContext = createContext<ListToolbarMode>(false);

export function useListToolbarMode(): ListToolbarMode {
  return useContext(ListToolbarContext);
}

/** Hozirgi filtrlar bo'yicha jami son: `undefined` — yuklanmoqda, `null` — xato. */
export const ListTotalContext = createContext<number | null | undefined>(undefined);

export function useListTotal(): number | null | undefined {
  return useContext(ListTotalContext);
}

/**
 * Karta ichidagi filtr tugmasi: bo'sh — kulrang fon, tanlangan — qora
 * chegara. Qaysi filtr ishlayotgani qatorga bir qarashda ko'rinadi.
 */
export function embeddedFilterClass(active: boolean): string {
  return active
    ? // Strelka o'rnini ✕ egallaydi (`ClearMark`).
      'pr-9 [&>svg:last-child]:hidden border-foreground bg-card font-medium text-foreground hover:bg-card dark:border-foreground'
    : 'border-transparent bg-muted/70 text-foreground hover:bg-muted data-[state=open]:bg-muted dark:border-transparent';
}
