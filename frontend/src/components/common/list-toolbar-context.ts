import { createContext, useContext } from 'react';

/**
 * ListToolbar ichidagi DateRangeFilter selectlar bilan bir xil ko'rinsin.
 * `embedded` — toolbar jadval kartasining ichida: filtrlar kulrang, chegarasiz.
 */
export type ListToolbarMode = boolean | 'embedded';

export const ListToolbarContext = createContext<ListToolbarMode>(false);

export function useListToolbarMode(): ListToolbarMode {
  return useContext(ListToolbarContext);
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
