import { X } from 'lucide-react';
import { useTranslation } from '@/i18n';

/**
 * Tanlangan filtr/qidiruv ichidagi ✕ — faqat O'SHANI tozalaydi. Ota element
 * `relative` bo'lishi va o'ngda joy qoldirishi kerak.
 */
export function ClearMark({ label, onClear }: { label: string; onClear: () => void }) {
  const { t } = useTranslation();
  const text = `${label}: ${t('common.dateFilter.clear')}`;
  return (
    <button
      type="button"
      onClick={onClear}
      aria-label={text}
      title={text}
      className="absolute inset-y-0 right-0 z-10 flex w-9 cursor-pointer items-center justify-center rounded-md text-muted-foreground transition-colors hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
    >
      <X className="size-4" />
    </button>
  );
}
