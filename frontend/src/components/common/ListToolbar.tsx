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
}: ListToolbarProps) {
  const { t } = useTranslation();

  return (
    <Card className="shadow-[var(--shadow-card)]">
      <CardContent className="flex flex-col gap-3 p-4 lg:flex-row lg:items-center">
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

        <div className="flex flex-wrap items-center gap-2">
          {dateFilter}

          {filters?.map((filter) => (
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
                  {t("common.filters.all", { label: filter.label })}
                </SelectItem>
                {filter.options.map((opt) => (
                  <SelectItem key={opt.value} value={opt.value}>
                    {opt.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          ))}

          {children}

          {showClear && onClear && (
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
          )}
        </div>
      </CardContent>
    </Card>
  );
}
