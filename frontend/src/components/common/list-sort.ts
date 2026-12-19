/** Telefonda jadval sarlavhasi yo'q — saralash filtr oynasida, so'z bilan. */
export interface ListSortConfig {
  value: string;
  defaultValue: string;
  options: { value: string; label: string }[];
  onChange: (value: string) => void;
}

/** Saralash sozlamasi; ro'yxatning odatiy tartibi — BIRINCHI variant. */
export function listSort(
  list: {
    sortBy?: string;
    sortOrder?: string;
    setSort?: (column: string, order: 'asc' | 'desc') => void;
  },
  options: { value: string; label: string }[],
): ListSortConfig {
  return {
    value: `${list.sortBy}:${list.sortOrder}`,
    defaultValue: options[0].value,
    options,
    onChange: (value) => {
      const [column, order] = value.split(':');
      list.setSort?.(column, order as 'asc' | 'desc');
    },
  };
}
