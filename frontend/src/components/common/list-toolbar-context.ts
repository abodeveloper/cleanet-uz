import { createContext, useContext } from 'react';

/**
 * ListToolbar ichidagi DateRangeFilter selectlar bilan bir xil ko'rinsin.
 * `row` — kompyuterdagi filtr qatori: kulrang, chegarasiz.
 * `sheet` — telefondagi filtr oynasi ichida; `applied` — qidiruv ostidagi
 * tanlangan filtr belgisi.
 */
export type ListToolbarMode = false | 'row' | 'sheet' | 'applied';

export const ListToolbarContext = createContext<ListToolbarMode>(false);

export function useListToolbarMode(): ListToolbarMode {
  return useContext(ListToolbarContext);
}

/** Toolbar `ListCard` ichida — o'z kartasini chizmaydi. */
export const InListCardContext = createContext(false);

/** Hozirgi filtrlar bo'yicha jami son: `undefined` — yuklanmoqda, `null` — noma'lum. */
export const ListTotalContext = createContext<number | null | undefined>(null);

export function useListTotal(): number | null | undefined {
  return useContext(ListTotalContext);
}

/**
 * Filtr tugmasi: bo'sh — kulrang fon, tanlangan — qora
 * chegara. Qaysi filtr ishlayotgani qatorga bir qarashda ko'rinadi.
 */
export function toolbarFilterClass(active: boolean): string {
  return active
    ? // Strelka o'rnini ✕ egallaydi (`ClearMark`).
      'pr-9 [&>svg:last-child]:hidden border-foreground bg-card font-medium text-foreground hover:bg-card dark:border-foreground'
    : 'border-transparent bg-muted/70 text-foreground hover:bg-muted data-[state=open]:bg-muted dark:border-transparent';
}
