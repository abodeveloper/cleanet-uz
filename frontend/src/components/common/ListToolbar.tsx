import { useState, type ReactNode } from 'react';
import { Search, SlidersHorizontal, X } from 'lucide-react';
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
import { cn } from '@/lib/utils';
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
  // Telefonda filtrlar «Filtrlar» tugmasi ortida yig'iladi: ustma-ust
  // to'liq enli 5–7 ta dropdown ro'yxatning o'zini birinchi ekrandan
  // pastga surib yuborardi. Kompyuterda doim ochiq.
  const [filtersOpen, setFiltersOpen] = useState(false);
  const hasFilterControls = Boolean(
    dateFilter || filters?.length || children,
  );
  const activeCount = filters?.filter((f) => f.value !== '').length ?? 0;

  const filtersToggle = hasFilterControls ? (
    <Button
      type="button"
      variant={filtersOpen ? 'secondary' : 'outline'}
      className="shrink-0 gap-1.5 px-3 sm:hidden"
      aria-expanded={filtersOpen}
      onClick={() => setFiltersOpen((v) => !v)}
    >
      <SlidersHorizontal className="size-4" />
      {t('common.filters.title')}
      {activeCount > 0 || showClear ? (
        <span className="inline-flex min-w-5 items-center justify-center rounded-full bg-primary px-1.5 text-[11px] font-semibold leading-5 text-primary-foreground">
          {activeCount > 0 ? activeCount : '•'}
        </span>
      ) : null}
    </Button>
  ) : null;

  /** Telefonda yopiq panel yashiriladi; ochiqda ikki ustunli to'r. */
  const panelClass = cn(
    filtersOpen ? 'grid' : 'hidden',
    'grid-cols-2 gap-2 sm:flex sm:flex-row sm:flex-wrap sm:items-center',
  );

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
      <SelectTrigger className="w-full min-w-0 sm:w-[180px] sm:min-w-[140px]">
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
        className="col-span-2 px-3"
        onClick={onClear}
      >
        <X className="size-4" />
        {t("common.filters.clear")}
      </Button>
    ) : null;

  // Sana va qo'shimcha boshqaruvlar telefonda to'liq qatorni oladi.
  const wide = (node: ReactNode) =>
    node ? <div className="col-span-2 min-w-0 sm:contents">{node}</div> : null;

  const searchRow = (
    <div className="flex min-w-0 flex-1 gap-2">
      {searchInput}
      {filtersToggle}
    </div>
  );

  return (
    <ListToolbarContext.Provider value={true}>
    <Card className="shadow-[var(--shadow-card)]">
      {filterLayout === 'stacked' ? (
        <CardContent className="flex flex-col gap-3 p-4">
          {searchRow}
          {(hasFilterControls || clearButton) ? (
            <div className={panelClass}>
              {wide(dateFilter)}
              {filterSelects}
              {wide(children)}
              {clearButton}
            </div>
          ) : null}
        </CardContent>
      ) : (
      <CardContent className="flex flex-col gap-3 p-4 lg:flex-row lg:items-center">
        {searchRow}

        {(hasFilterControls || clearButton) ? (
          <div className={cn(panelClass, 'w-full sm:w-auto')}>
            {filterLayout === 'inline' ? wide(dateFilter) : null}
            {filterSelects}
            {wide(children)}
            {clearButton}
          </div>
        ) : null}
      </CardContent>
      )}
    </Card>
    </ListToolbarContext.Provider>
  );
}
