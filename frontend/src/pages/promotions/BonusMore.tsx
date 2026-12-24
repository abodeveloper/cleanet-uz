import { useTranslation } from '@/i18n';
import { formatNumber } from '@/lib/number-format';

/** Ro'yxat ostidagi «Yana 137 ta mijoz» — bosilsa keyingi qismi qo'shiladi. */
export function BonusMore({
  list,
  left,
  label,
}: {
  list: { hasNextPage: boolean; isFetchingNextPage: boolean; fetchNextPage: () => unknown };
  left: number;
  label: 'more' | 'giftsMore';
}) {
  const { t } = useTranslation();
  if (!list.hasNextPage || left <= 0) return null;
  return (
    <button
      type="button"
      disabled={list.isFetchingNextPage}
      onClick={() => void list.fetchNextPage()}
      className="w-full border-t px-5 py-3 text-left text-sm font-medium text-primary transition-colors hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring disabled:opacity-60"
    >
      {t(`bonus.page.${label}`, { count: formatNumber(left) })}
    </button>
  );
}
