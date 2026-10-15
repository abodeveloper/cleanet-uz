import type { ReactNode } from 'react';
import { SearchX } from 'lucide-react';
import type { PaginationMeta } from '@/modules/pagination';
import { Pagination, usePaginatedQuery } from '@/modules/pagination';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { useTranslation } from '@/i18n';
import { EmptyState, ErrorAlert, ListLoadingState } from './PageHeader';
import { getErrorMessage } from '@/lib/app-toast';

export interface PaginatedListRenderContext {
  rowOffset: number;
}

interface PaginatedListViewProps<T> {
  queryKey: readonly unknown[];
  url: string;
  params?: Record<string, string | number | undefined>;
  emptyTitle: string;
  emptyDescription?: string;
  emptyAction?: ReactNode;
  /** Filtr/qidiruv faol bo'lsa — natija topilmagan holatini ko'rsatadi (tozalash tugmasi bilan) */
  hasActiveFilters?: boolean;
  onClearFilters?: () => void;
  /** Har bir qator alohida Card bo'lsa, tashqi Card o'ramasiz ko'rsatish */
  bare?: boolean;
  refetchInterval?: number | false;
  /**
   * Yuklanish ko'rinishi. Bermasa — umumiy skelet; sahifa boshqa
   * sahifalardagidek `LoadingState` ko'rsatishi kerak bo'lsa shu bilan.
   */
  loadingState?: ReactNode;
  children: (data: T[], context: PaginatedListRenderContext) => ReactNode;
}

export function PaginatedListView<T>({
  queryKey,
  url,
  params,
  emptyTitle,
  emptyDescription,
  emptyAction,
  hasActiveFilters,
  onClearFilters,
  bare = false,
  refetchInterval,
  loadingState,
  children,
}: PaginatedListViewProps<T>) {
  const { t } = useTranslation();
  const { data, meta, page, limit, isLoading, error, goToPage, setLimit } = usePaginatedQuery<T>(
    queryKey,
    url,
    { params, refetchInterval },
  );

  const rowOffset = (page - 1) * limit;

  if (error) {
    return <ErrorAlert message={getErrorMessage(error) ?? ''} />;
  }

  if (isLoading && !data.length) {
    return (
      loadingState ?? (
        <ListLoadingState bare={bare} rows={5} variant={bare ? 'cards' : 'table'} />
      )
    );
  }

  if (!data.length) {
    if (hasActiveFilters) {
      return (
        <div className="min-h-[180px]">
          <EmptyState
            icon={SearchX}
            title={t('common.emptyFiltered.title')}
            description={t('common.emptyFiltered.description')}
            action={
              onClearFilters ? (
                <Button variant="outline" onClick={onClearFilters}>
                  {t('common.filters.clear')}
                </Button>
              ) : undefined
            }
          />
        </div>
      );
    }
    return (
      <div className="min-h-[180px]">
        <EmptyState title={emptyTitle} description={emptyDescription} action={emptyAction} />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {bare ? (
        children(data, { rowOffset })
      ) : (
        <Card className="overflow-hidden shadow-[var(--shadow-card)]">
          <CardContent className="p-0">{children(data, { rowOffset })}</CardContent>
        </Card>
      )}
      {meta && (
        <Pagination meta={meta} onPageChange={goToPage} onLimitChange={setLimit} />
      )}
    </div>
  );
}

interface PaginatedListViewControlledProps {
  isLoading: boolean;
  error?: Error | null;
  dataLength: number;
  meta?: PaginationMeta;
  emptyTitle: string;
  emptyAction?: ReactNode;
  onPageChange: (page: number) => void;
  onLimitChange?: (limit: number) => void;
  children: ReactNode;
}

export function PaginatedListViewControlled({
  isLoading,
  error,
  dataLength,
  meta,
  emptyTitle,
  emptyAction,
  onPageChange,
  onLimitChange,
  children,
}: PaginatedListViewControlledProps) {
  if (error) {
    return <ErrorAlert message={getErrorMessage(error) ?? ''} />;
  }

  if (isLoading && !dataLength) {
    return <ListLoadingState />;
  }

  if (!dataLength) {
    return <EmptyState title={emptyTitle} action={emptyAction} />;
  }

  return (
    <div className="space-y-4">
      <Card className="overflow-hidden shadow-[var(--shadow-card)]">
        <CardContent className="p-0">{children}</CardContent>
      </Card>
      {meta && (
        <Pagination
          meta={meta}
          onPageChange={onPageChange}
          onLimitChange={onLimitChange}
        />
      )}
    </div>
  );
}
