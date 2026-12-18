import { ChevronLeft, ChevronRight } from 'lucide-react';
import { PAGE_SIZE_OPTIONS } from '@/api/types';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useTranslation } from '@/i18n';
import { cn } from '@/lib/utils';
import type { PaginationMeta } from '../types';

interface PaginationProps {
  meta: PaginationMeta;
  onPageChange: (page: number) => void;
  onLimitChange?: (limit: number) => void;
  className?: string;
}

function getPageNumbers(current: number, total: number): (number | '...')[] {
  if (total <= 7) {
    return Array.from({ length: total }, (_, i) => i + 1);
  }

  const pages: (number | '...')[] = [1];

  if (current > 3) pages.push('...');

  const start = Math.max(2, current - 1);
  const end = Math.min(total - 1, current + 1);

  for (let i = start; i <= end; i += 1) {
    pages.push(i);
  }

  if (current < total - 2) pages.push('...');

  pages.push(total);
  return pages;
}

export function Pagination({
  meta,
  onPageChange,
  onLimitChange,
  className,
}: PaginationProps) {
  const { t } = useTranslation();
  const { page, totalPages, total, limit, hasPrevPage, hasNextPage } = meta;
  const from = total === 0 ? 0 : (page - 1) * limit + 1;
  const to = Math.min(page * limit, total);
  const showPageControls = totalPages > 1;

  return (
    <div
      className={cn(
        'flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between',
        className,
      )}
    >
      <p className="text-sm text-muted-foreground">
        {t('pagination.range', { from, to, total })}
      </p>

      <div className="flex items-center justify-between gap-3 sm:justify-end">
        {onLimitChange && (
          <div className="flex items-center gap-2">
            <span className="text-sm text-muted-foreground">
              {t('pagination.perPage')}
            </span>
            <Select
              value={String(limit)}
              onValueChange={(value) => onLimitChange(Number(value))}
            >
              <SelectTrigger
                aria-label={t('pagination.perPage')}
                className="h-9 w-auto min-w-[72px] gap-2 border border-border bg-card focus:bg-card"
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {PAGE_SIZE_OPTIONS.map((size) => (
                  <SelectItem key={size} value={String(size)}>
                    {t('pagination.perPageValue', { count: size })}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}

        {showPageControls && (
          <div className="flex items-center gap-1">
            <span className="text-sm font-medium text-muted-foreground sm:hidden">
              {page} / {totalPages}
            </span>
            <Button
              variant="ghost"
              size="icon"
              className="size-9"
              aria-label={t('pagination.previousPage')}
              disabled={!hasPrevPage}
              onClick={() => onPageChange(page - 1)}
            >
              <ChevronLeft size={16} />
            </Button>

            <div className="hidden items-center gap-0.5 sm:flex">
              {getPageNumbers(page, totalPages).map((p, idx) =>
                p === '...' ? (
                  <span key={`dots-${idx}`} className="px-2 text-muted-foreground">
                    …
                  </span>
                ) : (
                  <Button
                    key={p}
                    // Joriy sahifa tanlangan tab kabi QORA — yashil faqat asosiy amalniki.
                    variant="ghost"
                    size="sm"
                    aria-current={p === page ? 'page' : undefined}
                    className={cn(
                      'min-w-9 tabular-nums',
                      p === page &&
                        'bg-foreground text-background hover:bg-foreground hover:text-background dark:bg-white/15 dark:text-foreground dark:hover:bg-white/15 dark:hover:text-foreground',
                    )}
                    onClick={() => onPageChange(p)}
                  >
                    {p}
                  </Button>
                ),
              )}
            </div>

            <Button
              variant="ghost"
              size="icon"
              className="size-9"
              aria-label={t('pagination.nextPage')}
              disabled={!hasNextPage}
              onClick={() => onPageChange(page + 1)}
            >
              <ChevronRight size={16} />
            </Button>
          </div>
        )}
      </div>
    </div>
  );
}
