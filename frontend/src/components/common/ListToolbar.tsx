import { useContext, useState, type ReactNode } from 'react';
import { Search, SlidersHorizontal } from 'lucide-react';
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
import { InListCardContext, ListToolbarContext, toolbarFilterClass } from './list-toolbar-context';
import type { ListSortConfig } from './list-sort';
import { ClearMark } from './ClearMark';
import { AppliedFilter, FilterChoice, FilterSection, FilterSheet } from './FilterSheet';

const EMPTY_FILTER_VALUE = '__all__';

/** Bundan uzun ro'yxat (masalan xodimlar) oynani tugmalar bilan to'ldirmaydi. */
const MAX_VISIBLE_CHOICES = 14;

export interface ListFilterOption {
  value: string;
  label: string;
  /** Shu tanlovdagi yozuvlar soni. */
  count?: number;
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
  /** Filtr yonidagi kichik «?» tugma */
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
  /** Telefondagi filtr oynasida «Saralash» */
  sort?: ListSortConfig;
  /** Shu filtrlar bo'yicha jami son — ro'yxat `PaginatedListView` bo'lmasa. */
  total?: number;
  /** Filtr oynasidagi tugma: «12 ta buyurtmani ko'rsatish». */
  resultsLabel?: (count: number) => string;
}

/**
 * Qidiruv va filtr qatori — hamma ro'yxatda bir xil (egasi, 2026-12-20):
 * filtrlar kulrang va qisqa nomli, qidiruv maydoni bilan adashmasin. Jadvalli
 * ro'yxatda `ListCard` ichida turadi; qatorlari alohida karta bo'lsa — o'z
 * kartasida. Tablarni shu qatorga qo'yish rad etilgan (2026-12-18): tab,
 * qidiruv va filtr bir xil oq quticha bo'lib aralashib ketgan edi.
 */
export function ListToolbar({
  search,
  onSearchChange,
  searchPlaceholder,
  filters,
  dateFilter,
  onClear,
  showClear,
  children,
  sort,
  resultsLabel,
  total,
}: ListToolbarProps) {
  const { t } = useTranslation();
  const inCard = useContext(InListCardContext);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const isPhone = useMediaQuery('(max-width: 639px)');
  const hasFilterControls = Boolean(
    dateFilter || filters?.length || children,
  );

  const searchInput = (
    <div className="relative min-w-0 flex-1">
      <Search className="pointer-events-none absolute left-3 top-1/2 z-10 size-4 -translate-y-1/2 text-muted-foreground" />
      <Input
        value={search}
        onChange={(e) => onSearchChange(e.target.value)}
        placeholder={searchPlaceholder ?? t("common.search.placeholder")}
        className={cn("pl-9", search && "pr-9")}
        aria-label={t("common.search.label")}
      />
      {search ? (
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
          "w-full min-w-0 sm:w-auto sm:max-w-[200px]",
          toolbarFilterClass(filter.value !== ""),
        )}
        aria-label={filter.label}
      >
        {filter.value === "" ? (
          <span>{filter.emptyLabel ?? filter.label}</span>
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

  if (isPhone) {
    const sorted = sort && sort.value !== sort.defaultValue;
    // Oynadagi «Tozalash» qidiruvga tegmaydi — u oynada ko'rinmaydi.
    const clearInSheet = onClear
      ? () => {
          onClear();
          if (search) onSearchChange(search);
        }
      : undefined;
    const phone = (
      <div className="flex flex-col gap-2">
        <div className="flex min-w-0 gap-2">
          {searchInput}
          {hasFilterControls || sort ? (
            <Button
              type="button"
              variant="outline"
              size="icon"
              // Yozuvsiz: yozuv bilan qidiruv maydoni torayib, ko'rsatma
              // matni kesilardi. Tanlangan filtrlar pastda ko'rinib turadi.
              className="shrink-0"
              aria-haspopup="dialog"
              aria-label={t('common.filters.title')}
              title={t('common.filters.title')}
              onClick={() => setFiltersOpen(true)}
            >
              <SlidersHorizontal className="size-5" />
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
          onClear={clearInSheet}
          canClear={showClear || sorted}
          total={total}
          resultsLabel={resultsLabel}
        >
          <ListToolbarContext.Provider value="sheet">{dateFilter}</ListToolbarContext.Provider>
          {/* Varianti yo'q filtr (hali xodim yozmagan) tanlov bermaydi. */}
          {filters?.filter((filter) => filter.options.length > 0).map((filter) => (
            <FilterSection key={filter.key} title={filter.label} help={filter.help}>
              <FilterChoice active={filter.value === ''} onClick={() => filter.onChange('')}>
                {filter.emptyLabel ?? t('common.dateFilter.all')}
              </FilterChoice>
              {filter.options.length > MAX_VISIBLE_CHOICES ? (
                <LongChoice filter={filter} />
              ) : filter.options.map((option) => (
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
    return inCard ? (
      phone
    ) : (
      <Card className="shadow-[var(--shadow-card)]">
        <CardContent className="p-3">{phone}</CardContent>
      </Card>
    );
  }

  // Umumiy «Tozalash» YO'Q (egasi, 2026-12-18): natija topilmasa pastda
  // xuddi shu tugma chiqib, ikkita bo'lib qolardi. Har filtr o'z ✕ i bilan.
  const row = (
    <ListToolbarContext.Provider value="row">
      <div className="flex flex-wrap items-center gap-2">
        {/* Filtrlardan ortgan joy qidiruvniki (egasi, 2026-12-20). */}
        <div className="flex min-w-64 flex-1">{searchInput}</div>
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
  return inCard ? (
    row
  ) : (
    <Card className="shadow-[var(--shadow-card)]">
      <CardContent className="p-3">{row}</CardContent>
    </Card>
  );
}

function LongChoice({ filter }: { filter: ListFilterConfig }) {
  return (
    <Select value={filter.value} onValueChange={filter.onChange}>
      <SelectTrigger className="w-full" aria-label={filter.label}>
        <SelectValue placeholder={filter.label} />
      </SelectTrigger>
      <SelectContent>
        {filter.options.map((option) => (
          <SelectItem key={option.value} value={option.value}>
            {optionText(option)}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
