import { createContext, useContext } from 'react';

/** ListToolbar ichidagi DateRangeFilter selectlar bilan bir xil o‘lchamda bo‘lishi uchun. */
export const ListToolbarContext = createContext(false);

export function useInListToolbar(): boolean {
  return useContext(ListToolbarContext);
}
