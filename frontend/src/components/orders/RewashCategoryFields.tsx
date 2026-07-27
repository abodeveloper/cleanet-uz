import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import { useTranslation } from '@/i18n';
import {
  REWASH_CATEGORIES,
  type RewashCategory,
} from '@/modules/orders/rewash-categories';

type Props = {
  category: RewashCategory | '';
  extraCategories: RewashCategory[];
  note: string;
  onCategoryChange: (v: RewashCategory | '') => void;
  onExtraChange: (v: RewashCategory[]) => void;
  onNoteChange: (v: string) => void;
  className?: string;
};

const MAX_EXTRA = 2;

export function RewashCategoryFields({
  category,
  extraCategories,
  note,
  onCategoryChange,
  onExtraChange,
  onNoteChange,
  className,
}: Props) {
  const { t } = useTranslation();
  const noteRequired = category === 'other';

  const toggleExtra = (value: RewashCategory) => {
    if (value === category) return;
    if (extraCategories.includes(value)) {
      onExtraChange(extraCategories.filter((c) => c !== value));
      return;
    }
    if (extraCategories.length >= MAX_EXTRA) return;
    onExtraChange([...extraCategories, value]);
  };

  return (
    <div className={cn('grid gap-3', className)}>
      <div>
        <Label className="mb-1.5 block text-xs font-medium text-muted-foreground">
          {t('tasks.rewashReturn.categoryLabel')}
          <span className="text-destructive"> *</span>
        </Label>
        <div className="flex flex-wrap gap-1.5">
          {REWASH_CATEGORIES.map((value) => {
            const selected = category === value;
            return (
              <button
                key={value}
                type="button"
                onClick={() => {
                  onCategoryChange(value);
                  onExtraChange(extraCategories.filter((c) => c !== value));
                }}
                className={cn(
                  'rounded-full border px-2.5 py-1 text-xs transition-colors',
                  selected
                    ? 'border-primary bg-primary text-primary-foreground'
                    : 'border-border bg-background text-foreground hover:bg-muted/60',
                )}
              >
                {t(`rewashCategories.${value}`)}
              </button>
            );
          })}
        </div>
      </div>

      {category ? (
        <div>
          <Label className="mb-1.5 block text-xs font-medium text-muted-foreground">
            {t('tasks.rewashReturn.extraLabel')}
          </Label>
          <div className="flex flex-wrap gap-1.5">
            {REWASH_CATEGORIES.filter((v) => v !== category).map((value) => {
              const selected = extraCategories.includes(value);
              const disabled =
                !selected && extraCategories.length >= MAX_EXTRA;
              return (
                <button
                  key={value}
                  type="button"
                  disabled={disabled}
                  onClick={() => toggleExtra(value)}
                  className={cn(
                    'rounded-full border px-2.5 py-1 text-xs transition-colors',
                    selected
                      ? 'border-primary/70 bg-primary/10 text-foreground'
                      : 'border-border bg-background text-muted-foreground hover:bg-muted/60',
                    disabled && 'opacity-40',
                  )}
                >
                  {t(`rewashCategories.${value}`)}
                </button>
              );
            })}
          </div>
          <p className="mt-1 text-[11px] text-muted-foreground">
            {t('tasks.rewashReturn.extraHint')}
          </p>
        </div>
      ) : null}

      <div>
        <Label className="mb-1 block text-xs font-medium text-muted-foreground">
          {t('tasks.rewashReturn.noteLabel')}
          {noteRequired ? (
            <span className="text-destructive"> *</span>
          ) : null}
        </Label>
        <Textarea
          rows={2}
          placeholder={
            noteRequired
              ? t('tasks.rewashReturn.noteRequiredPlaceholder')
              : t('tasks.rewashReturn.notePlaceholder')
          }
          value={note}
          onChange={(e) => onNoteChange(e.target.value)}
        />
      </div>
    </div>
  );
}

export function canSubmitRewash(
  category: RewashCategory | '',
  note: string,
): boolean {
  if (!category) return false;
  if (category === 'other' && !note.trim()) return false;
  return true;
}
