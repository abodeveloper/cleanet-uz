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
import { useMediaQuery } from '@/hooks/useMediaQuery';
import { useTranslation } from '@/i18n';
import { cn } from '@/lib/utils';
import { embeddedFilterClass, ListToolbarContext } from './list-toolbar-context';
import { ClearMark } from './ClearMark';
import { AppliedFilter, FilterChoice, FilterSection, FilterSheet } from './FilterSheet';

const EMPTY_FILTER_VALUE = '__all__';

export interface ListFilterOption {
  value: string;
  label: string;
  /** Shu tanlovdagi yozuvlar soni. */
  count?: number;
}

/** Telefonda jadval sarlavhasi yo'q — saralash filtr oynasida, so'z bilan. */
export interface ListSortConfig {
  value: string;
  defaultValue: string;
  options: { value: string; label: string }[];
  onChange: (value: string) => void;
}

const optionText = (option: ListFilterOption) =>
  option.count == null ? option.label : `${option.label} (${option.count})`;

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
  /** Filtr yonidagi kichik «?» tugma (`embedded` da). */
  help?: ReactNode;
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
  /**
   * Jadval kartasining ICHIDA turadi (`PaginatedListView toolbar`): o'z
   * kartasi yo'q, filtrlar esa kulrang — qidiruv maydoni bilan adashmasin.
   * Tablarni shu qatorga qo'yish rad etilgan (egasi, 2026-12-18): tab,
   * qidiruv va filtr bir xil oq quticha bo'lib aralashib ketgan edi.
   */
  embedded?: boolean;
  /** Telefondagi filtr oynasida «Saralash» (`embedded` da). */
  sort?: ListSortConfig;
  /** Filtr oynasidagi tugma: «12 ta buyurtmani ko'rsatish». */
  resultsLabel?: (count: number) => string;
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
  embedded = false,
  sort,
  resultsLabel,
}: ListToolbarProps) {
  const { t } = useTranslation();
  // Telefonda filtrlar «Filtrlar» tugmasi ortida yig'iladi: ustma-ust
  // to'liq enli 5–7 ta dropdown ro'yxatning o'zini birinchi ekrandan
  // pastga surib yuborardi. Kompyuterda doim ochiq.
  const [filtersOpen, setFiltersOpen] = useState(false);
  const isPhone = useMediaQuery('(max-width: 639px)');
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
        className={cn("pl-9", embedded && search && "pr-9")}
        aria-label={t("common.search.label")}
      />
      {embedded && search ? (
        <ClearMark
          label={t("common.search.label")}
          onClear={() => onSearchChange("")}
        />
      ) : null}
    </div>
  );

  const filterSelects = filters?.map((filter) => {
    const select = (
    <Select
      key={filter.key}
      value={filter.value === "" ? EMPTY_FILTER_VALUE : filter.value}
      onValueChange={(v) =>
        filter.onChange(v === EMPTY_FILTER_VALUE ? "" : v)
      }
    >
      <SelectTrigger
        className={cn(
          "w-full min-w-0",
          embedded
            ? cn("sm:w-auto sm:max-w-[200px]", embeddedFilterClass(filter.value !== ""))
            : "sm:w-[180px] sm:min-w-[140px]",
        )}
        aria-label={filter.label}
      >
        {embedded && filter.value === "" ? (
          <span>{filter.label}</span>
        ) : (
          <SelectValue placeholder={filter.label} />
        )}
      </SelectTrigger>
      <SelectContent>
        <SelectItem value={EMPTY_FILTER_VALUE}>
          {filter.emptyLabel ??
            t("common.filters.all", { label: filter.label })}
        </SelectItem>
        {filter.options.map((opt) => (
          <SelectItem key={opt.value} value={opt.value}>
            {optionText(opt)}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
    );
    if (!embedded) return select;
    return (
      <div key={filter.key} className="flex min-w-0 items-center gap-0.5">
        <div className="relative min-w-0">
          {select}
          {filter.value !== "" ? (
            <ClearMark label={filter.label} onClear={() => filter.onChange("")} />
          ) : null}
        </div>
        {filter.help}
      </div>
    );
  });

  const clearButton =
    showClear && onClear ? (
      <Button
        // Yashil faqat asosiy amalniki — tozalash yordamchi ish.
        variant="outline"
        type="button"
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

  if (embedded && isPhone) {
    const sorted = sort && sort.value !== sort.defaultValue;
    return (
      <div className="space-y-2">
        <div className="flex min-w-0 gap-2">
          {searchInput}
          {hasFilterControls || sort ? (
            <Button
              type="button"
              variant="outline"
              className="shrink-0 gap-1.5 px-3"
              aria-haspopup="dialog"
              onClick={() => setFiltersOpen(true)}
            >
              <SlidersHorizontal className="size-4" />
              {t('common.filters.title')}
            </Button>
          ) : null}
        </div>
        <div className="flex flex-wrap gap-1.5 empty:hidden">
          <ListToolbarContext.Provider value="applied">{dateFilter}</ListToolbarContext.Provider>
          {filters
            ?.filter((filter) => filter.value !== '')
            .map((filter) => (
              <AppliedFilter
                key={filter.key}
                label={filter.options.find((o) => o.value === filter.value)?.label ?? filter.label}
                onClear={() => filter.onChange('')}
              />
            ))}
          {sorted ? (
            <AppliedFilter
              label={sort.options.find((o) => o.value === sort.value)?.label ?? t('common.sort.title')}
              onClear={() => sort.onChange(sort.defaultValue)}
            />
          ) : null}
        </div>
        <FilterSheet
          open={filtersOpen}
          onOpenChange={setFiltersOpen}
          onClear={onClear}
          canClear={showClear}
          resultsLabel={resultsLabel}
        >
          <ListToolbarContext.Provider value="sheet">{dateFilter}</ListToolbarContext.Provider>
          {filters?.map((filter) => (
            <FilterSection key={filter.key} title={filter.label} help={filter.help}>
              <FilterChoice active={filter.value === ''} onClick={() => filter.onChange('')}>
                {filter.emptyLabel ?? t('common.dateFilter.all')}
              </FilterChoice>
              {filter.options.map((option) => (
                <FilterChoice
                  key={option.value}
                  active={filter.value === option.value}
                  count={option.count}
                  onClick={() => filter.onChange(option.value)}
                >
                  {option.label}
                </FilterChoice>
              ))}
            </FilterSection>
          ))}
          {children}
          {sort ? (
            <FilterSection title={t('common.sort.title')}>
              {sort.options.map((option) => (
                <FilterChoice
                  key={option.value}
                  active={sort.value === option.value}
                  onClick={() => sort.onChange(option.value)}
                >
                  {option.label}
                </FilterChoice>
              ))}
            </FilterSection>
          ) : null}
        </FilterSheet>
      </div>
    );
  }

  if (embedded) {
    // Umumiy «Tozalash» YO'Q (egasi, 2026-12-18): natija topilmasa pastda
    // xuddi shu tugma chiqib, ikkita bo'lib qolardi. Har filtr o'z ✕ i bilan.
    return (
      <ListToolbarContext.Provider value="embedded">
        <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
          <div className="flex min-w-0 sm:w-72">{searchInput}</div>
          {hasFilterControls ? (
            <div className="flex flex-wrap items-center gap-2">
              {dateFilter}
              {filterSelects}
              {children}
            </div>
          ) : null}
        </div>
      </ListToolbarContext.Provider>
    );
  }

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
