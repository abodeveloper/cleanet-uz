import { Check } from 'lucide-react';
import { useTranslation } from '@/i18n';
import { cn } from '@/lib/utils';

export interface ComplaintPickItem {
  id: string;
  shortId: string;
  name: string | null;
}

/**
 * «Qaysi buyumda muammo?» — shikoyat buyumga bog'lansin: ayb faqat shu
 * buyumni yuvgan/qadoqlaganlarga (ulushiga qarab) yoziladi. Hech biri
 * tanlanmasa — butun buyurtma. Bitta buyumli buyurtmada chizilmaydi.
 */
export function ComplaintItemsPicker({
  items,
  value,
  onChange,
}: {
  items: ComplaintPickItem[];
  value: string[];
  onChange: (ids: string[]) => void;
}) {
  const { t } = useTranslation();
  if (items.length < 2) return null;
  const toggle = (id: string) =>
    onChange(value.includes(id) ? value.filter((v) => v !== id) : [...value, id]);
  return (
    <div>
      <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
        {t('qualityComplaints.whichItem')}
      </label>
      <div className="grid gap-1.5 sm:grid-cols-2">
        <Row on={value.length === 0} label={t('qualityComplaints.wholeOrder')} onClick={() => onChange([])} />
        {items.map((it) => (
          <Row
            key={it.id}
            on={value.includes(it.id)}
            label={`${it.name ?? t('qualityComplaints.itemFallback')}, № ${it.shortId}`}
            onClick={() => toggle(it.id)}
          />
        ))}
      </div>
    </div>
  );
}

function Row({ on, label, onClick }: { on: boolean; label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={on}
      className={cn(
        'flex items-center gap-2.5 rounded-lg border px-3 py-2 text-left text-sm transition-colors',
        on
          ? 'border-red-300 bg-red-50/70 dark:border-red-500/40 dark:bg-red-500/10'
          : 'border-border hover:bg-muted/50',
      )}
    >
      <span
        className={cn(
          'flex size-4 shrink-0 items-center justify-center rounded border',
          on ? 'border-red-500 bg-red-500 text-white' : 'border-muted-foreground/40',
        )}
      >
        {on ? <Check className="size-3" /> : null}
      </span>
      <span className="min-w-0 break-words">{label}</span>
    </button>
  );
}
