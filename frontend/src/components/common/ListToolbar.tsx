import type { ReactNode } from 'react';
import { Search, X } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useTranslation } from '@/i18n';
import { ListToolbarContext } from './list-toolbar-context';

const EMPTY_FILTER_VALUE = '__all__';

export interface ListFilterOption {
  value: string;
  label: string;
}

export interface ListFilterConfig {
  key: string;
  label: string;
  value: string;
  options: ListFilterOption[];
  onChange: (value: string) => void;
  /**
   * Bo'sh qiymatning nomi. Odatda «{label}: barchasi», lekin ba'zi filtrda
   * bo'sh qiymat «barchasi» EMAS (masalan korxonalar ro'yxati standart holda
   * arxivlanganlarni yashiradi) — o'shanda nomni aniq berish shart, aks holda
   * ro'yxat «barchasi» deb turadi-yu, aslida filtrlab ko'rsatadi.
   */
  emptyLabel?: string;
}

interface ListToolbarProps {
  search: string;
  onSearchChange: (value: string) => void;
  searchPlaceholder?: string;
  filters?: ListFilterConfig[];
  /** Vaqt bo'yicha filtr (DateRangeFilter) — oddiy select filterlar yonida ko'rsatiladi */
  dateFilter?: ReactNode;
  onClear?: () => void;
  showClear?: boolean;
  children?: ReactNode;
  /** Desktopda qidiruv/sana va select filterlarni alohida qatorga ajratadi. */
  filterLayout?: 'inline' | 'stacked';
}

export function ListToolbar({
  search,
  onSearchChange,
  searchPlaceholder,
  filters,
  dateFilter,
  onClear,
  showClear,
  children,
  filterLayout = 'inline',
}: ListToolbarProps) {
  const { t } = useTranslation();

  const searchInput = (
    <div className="relative min-w-0 flex-1">
      <Search className="pointer-events-none absolute left-3 top-1/2 z-10 size-4 -translate-y-1/2 text-muted-foreground" />
      <Input
        value={search}
        onChange={(e) => onSearchChange(e.target.value)}
        placeholder={searchPlaceholder ?? t("common.search.placeholder")}
        className="pl-9"
        aria-label={t("common.search.label")}
      />
    </div>
  );

  const filterSelects = filters?.map((filter) => (
    <Select
      key={filter.key}
      value={filter.value === "" ? EMPTY_FILTER_VALUE : filter.value}
      onValueChange={(v) =>
        filter.onChange(v === EMPTY_FILTER_VALUE ? "" : v)
      }
    >
      <SelectTrigger className="w-full min-w-[140px] sm:w-[180px]">
        <SelectValue placeholder={filter.label} />
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={EMPTY_FILTER_VALUE}>
          {filter.emptyLabel ??
            t("common.filters.all", { label: filter.label })}
        </SelectItem>
        {filter.options.map((opt) => (
          <SelectItem key={opt.value} value={opt.value}>
            {opt.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  ));

  const clearButton =
    showClear && onClear ? (
      <Button
        type="button"
        variant="default"
        size="lg"
        className="px-3"
        onClick={onClear}
      >
        <X className="size-4" />
        {t("common.filters.clear")}
      </Button>
    ) : null;

  const filterControls = (
    <>
      {filterLayout === 'inline' ? dateFilter : null}
      {filterSelects}
      {children}
      {clearButton}
    </>
  );

  return (
    <ListToolbarContext.Provider value={true}>
    <Card className="shadow-[var(--shadow-card)]">
      {filterLayout === 'stacked' ? (
        <CardContent className="flex flex-col gap-3 p-4">
          {searchInput}
          {(dateFilter || filters?.length || children || clearButton) ? (
            <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
              {dateFilter}
              {filterSelects}
              {children}
              {clearButton}
            </div>
          ) : null}
        </CardContent>
      ) : (
      <CardContent className="flex flex-col gap-3 p-4 lg:flex-row lg:items-center">
        {searchInput}

        <div className="flex w-full flex-col gap-2 sm:w-auto sm:flex-row sm:flex-wrap sm:items-center">
          {filterControls}
        </div>
      </CardContent>
      )}
    </Card>
    </ListToolbarContext.Provider>
  );
}
