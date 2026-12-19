import type { ReactNode } from 'react';
import { Loader2, SearchX } from 'lucide-react';
import { DEFAULT_PAGE_SIZE } from '@/api';
import { useMediaQuery } from '@/hooks/useMediaQuery';
import type { PaginationMeta } from '@/modules/pagination';
import { Pagination, usePaginatedQuery } from '@/modules/pagination';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { useTranslation } from '@/i18n';
import { ListTotalContext } from './list-toolbar-context';
import { EmptyState, ErrorAlert, ListLoadingState } from './PageHeader';
import { getErrorMessage } from '@/lib/app-toast';
import { cn } from '@/lib/utils';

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
  /** Bo'sh ro'yxat rasmi — faqat filtrsiz bo'sh holatda (filtrda «topilmadi»). */
  emptyIllustration?: ReactNode;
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
  /**
   * Qidiruv/filtr qatori (`ListToolbar embedded`) — jadval bilan BITTA karta.
   * Yuklanish, bo'sh va xato holatda ham o'z joyida qoladi: aks holda
   * yozayotgan odamning qidiruv maydoni fokusni yo'qotardi.
   */
  toolbar?: ReactNode;
  /**
   * Telefonda qatorlar ALOHIDA kartalar (rahbar, 2026-12-20): umumiy karta
   * yechiladi, qidiruv sahifa ustida turadi. `toolbar` bilan.
   */
  phoneCards?: boolean;
  /**
   * Ro'yxat ustidagi qidiruv/filtr (o'z kartasida). Shu yerda berilsa telefon
   * filtr oynasi natija sonini biladi; yonma-yon qo'yilsa — bilmaydi.
   */
  above?: ReactNode;
  children: (data: T[], context: PaginatedListRenderContext) => ReactNode;
}

/** `above` doim bir joyda turadi: ro'yxat holati almashsa ham fokus qolsin. */
export function PaginatedListView<T>(props: PaginatedListViewProps<T>) {
  const { above, queryKey, url, params, refetchInterval } = props;
  const query = usePaginatedQuery<T>(queryKey, url, { params, refetchInterval });
  const body = <ListBody {...props} query={query} />;
  if (!above) return body;
  return (
    <>
      <ListTotalContext.Provider value={query.error ? null : query.meta?.total}>
        {above}
      </ListTotalContext.Provider>
      {body}
    </>
  );
}

function ListBody<T>({
  emptyTitle,
  emptyDescription,
  emptyAction,
  emptyIllustration,
  hasActiveFilters,
  onClearFilters,
  bare = false,
  loadingState,
  toolbar,
  phoneCards = false,
  children,
  query,
}: PaginatedListViewProps<T> & { query: ReturnType<typeof usePaginatedQuery<T>> }) {
  const { t } = useTranslation();
  const { data, meta, page, limit, isLoading, isFetching, error, goToPage, setLimit } = query;

  const rowOffset = (page - 1) * limit;
  const isPhone = useMediaQuery('(max-width: 639px)');

  // Toolbar barcha holatlarda daraxtning BIR XIL joyida — fokus saqlansin.
  const split = phoneCards && isPhone;
  const inToolbarCard = (body: ReactNode, footer?: ReactNode, flush = false) =>
    toolbar ? (
      <Card
        className={
          split
            ? 'rounded-none border-0 bg-transparent shadow-none'
            : 'overflow-hidden shadow-[var(--shadow-card)]'
        }
      >
        <div
          className={
            split ? 'pb-3 [&_input]:bg-card' : 'border-b border-divider p-3'
          }
        >
          <ListTotalContext.Provider value={error ? null : meta?.total}>{toolbar}</ListTotalContext.Provider>
        </div>
        <div
          className={
            flush ? undefined : cn('p-4', split && 'rounded-xl border border-border/70 bg-card')
          }
        >
          {body}
        </div>
        {footer ? (
          <div className={split ? 'pt-3 empty:hidden' : 'border-t border-divider px-4 py-3 empty:hidden'}>
            {footer}
          </div>
        ) : null}
      </Card>
    ) : (
      <>{body}</>
    );

  if (error) {
    return inToolbarCard(<ErrorAlert message={getErrorMessage(error) ?? ''} />);
  }

  if (isLoading && !data.length) {
    return inToolbarCard(
      loadingState ?? (
        <ListLoadingState
          bare={bare || Boolean(toolbar)}
          rows={5}
          variant={bare || split ? 'cards' : 'table'}
        />
      ),
      undefined,
      true,
    );
  }

  if (!data.length) {
    if (hasActiveFilters) {
      return inToolbarCard(
        <div className="min-h-[180px]">
          <EmptyState
          bare={Boolean(toolbar)}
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
        </div>,
      );
    }
    return inToolbarCard(
      <div className="min-h-[180px]">
        <EmptyState
          bare={Boolean(toolbar)}
          title={emptyTitle}
          description={emptyDescription}
          action={emptyAction}
          illustration={emptyIllustration}
        />
      </div>,
    );
  }

  const footer =
    meta && isPhone && page === 1 && limit < LOAD_MORE_MAX ? (
      <LoadMore
        shown={data.length}
        total={meta.total}
        loading={isFetching}
        onMore={() => setLimit(Math.min(limit + DEFAULT_PAGE_SIZE, LOAD_MORE_MAX))}
      />
    ) : meta ? (
      <Pagination meta={meta} onPageChange={goToPage} onLimitChange={setLimit} />
    ) : null;

  if (toolbar) {
    return inToolbarCard(children(data, { rowOffset }), footer, true);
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
      {footer}
    </div>
  );
}

/** Server bir so'rovda shundan ko'p bermaydi (`MAX_LIMIT`) — keyin oddiy sahifalash. */
const LOAD_MORE_MAX = 100;

/**
 * Telefonda sahifalash o'rniga — «Yana ko'rsatish»: keyingi qatorlar shu
 * ro'yxatning DAVOMIGA qo'shiladi, odam o'z joyida qoladi. Sahifa raqami va
 * «Ko'rsatish 10» tanlovi kichik ekranda noqulay edi: pastga yetib raqamni
 * bosgach yana tepaga chiqish kerak bo'lardi. Kompyuterda sahifalash qoladi.
 */
function LoadMore({
  shown,
  total,
  loading,
  onMore,
}: {
  shown: number;
  total: number;
  loading: boolean;
  onMore: () => void;
}) {
  const { t } = useTranslation();
  if (total <= DEFAULT_PAGE_SIZE && shown >= total) return null;
  const more = shown < total;
  return (
    <div className="flex flex-col items-center gap-2 pt-1">
      <p className="text-xs text-muted-foreground">
        {more ? t('pagination.shownOf', { shown, total }) : t('pagination.allShown', { total })}
      </p>
      {more ? (
        <Button
          type="button"
          variant="outline"
          className="h-11 w-full"
          disabled={loading}
          onClick={onMore}
        >
          {loading ? <Loader2 className="animate-spin" /> : null}
          {t('pagination.loadMore')}
        </Button>
      ) : null}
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
