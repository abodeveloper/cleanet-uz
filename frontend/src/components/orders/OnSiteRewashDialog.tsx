import { useMemo, useState } from 'react';
import { CheckCircle2, HelpCircle, ListChecks } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { useOnValueChange } from '@/hooks/useOnValueChange';
import { RewashCategoryFields } from '@/components/orders/RewashCategoryFields';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { SearchableSelect } from '@/components/ui/searchable-select';
import { useTranslation } from '@/i18n';
import { cn } from '@/lib/utils';
import type { RewashCategory } from '@/modules/orders/rewash-categories';
import type { OrderItem } from '@/modules/orders';
import { formatShortId } from '@/modules/orders/utils/short-id';

type Scope = 'all' | 'items';

const SCOPE_OPTIONS: {
  value: Scope;
  icon: LucideIcon;
  labelKey: string;
  hintKey: string;
}[] = [
  {
    value: 'all',
    icon: HelpCircle,
    labelKey: 'orderDetail.onSiteRewash.scopeAll',
    hintKey: 'orderDetail.onSiteRewash.scopeAllHint',
  },
  {
    value: 'items',
    icon: ListChecks,
    labelKey: 'orderDetail.onSiteRewash.scopeItems',
    hintKey: 'orderDetail.onSiteRewash.scopeItemsHint',
  },
];

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  items: OrderItem[];
  washerOptions: { value: string; label: string }[];
  defaultWasherId: string;
  isPending?: boolean;
  onSubmit: (data: {
    scope: Scope;
    itemIds?: string[];
    onSiteWasherId: string;
    category: RewashCategory;
    extraCategories: RewashCategory[];
    note?: string;
  }) => Promise<void>;
};

export function OnSiteRewashDialog({
  open,
  onOpenChange,
  items,
  washerOptions,
  defaultWasherId,
  isPending,
  onSubmit,
}: Props) {
  const { t } = useTranslation();
  const [scope, setScope] = useState<Scope>('all');
  const [itemIds, setItemIds] = useState<string[]>([]);
  const [washerId, setWasherId] = useState(defaultWasherId);
  const [category, setCategory] = useState<RewashCategory | ''>('');
  const [extra, setExtra] = useState<RewashCategory[]>([]);
  const [note, setNote] = useState('');

  // Dialog ochilganda forma boshlang'ich holatga qaytadi.
  useOnValueChange(open, (isOpen) => {
    if (!isOpen) return;
    setScope('all');
    setItemIds([]);
    setWasherId(defaultWasherId);
    setCategory('');
    setExtra([]);
    setNote('');
  });

  const completedItems = useMemo(
    () => items.filter((i) => i.itemStatus === 'completed'),
    [items],
  );

  const canSubmit =
    Boolean(washerId) &&
    Boolean(category) &&
    (category !== 'other' || note.trim().length > 0) &&
    (scope === 'all' || itemIds.length > 0);

  const toggleItem = (id: string) => {
    setItemIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  };

  const handleSubmit = async () => {
    if (!canSubmit || !category) return;
    await onSubmit({
      scope,
      itemIds: scope === 'items' ? itemIds : undefined,
      onSiteWasherId: washerId,
      category,
      extraCategories: extra,
      note: note.trim() || undefined,
    });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>{t('orderDetail.onSiteRewash.title')}</DialogTitle>
          <DialogDescription>
            {t('orderDetail.onSiteRewash.description')}
          </DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-4">
          <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-900 dark:border-amber-800/50 dark:bg-amber-950/30 dark:text-amber-100">
            {t('orderDetail.onSiteRewash.noPayment')}
          </p>

          <div className="space-y-2">
            <Label>{t('orderDetail.onSiteRewash.scopeLabel')}</Label>
            <div className="grid gap-2.5">
              {SCOPE_OPTIONS.map(({ value, icon: Icon, labelKey, hintKey }) => {
                const selected = scope === value;
                return (
                  <button
                    key={value}
                    type="button"
                    onClick={() => setScope(value)}
                    className={cn(
                      'flex items-start gap-3 rounded-2xl border p-4 text-left transition-all',
                      selected
                        ? 'border-primary bg-primary/[0.06] shadow-sm ring-1 ring-primary'
                        : 'border-border/70 hover:border-border hover:bg-muted/35',
                    )}
                  >
                    <span
                      className={cn(
                        'flex size-9 shrink-0 items-center justify-center rounded-xl',
                        selected
                          ? 'bg-primary text-primary-foreground'
                          : 'bg-muted text-muted-foreground',
                      )}
                    >
                      <Icon className="size-4" />
                    </span>
                    <span className="min-w-0 pt-0.5">
                      <span className="block text-sm font-semibold text-foreground">
                        {t(labelKey)}
                      </span>
                      <span className="mt-0.5 block text-[13px] leading-relaxed text-muted-foreground">
                        {t(hintKey)}
                      </span>
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {scope === 'items' && (
            <div className="space-y-2">
              <Label>{t('orderDetail.onSiteRewash.selectItems')}</Label>
              <ul className="grid gap-2">
                {completedItems.map((item) => {
                  const selected = itemIds.includes(item.id);
                  return (
                    <li key={item.id}>
                      <button
                        type="button"
                        onClick={() => toggleItem(item.id)}
                        className={`flex w-full items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left text-sm transition-colors ${
                          selected
                            ? 'border-orange-400 bg-orange-50 dark:border-orange-700 dark:bg-orange-950/40'
                            : 'border-border hover:bg-muted/50'
                        }`}
                      >
                        <span>
                          <span className="whitespace-nowrap font-mono text-xs text-muted-foreground">
                            {formatShortId(item.shortId)}
                          </span>
                          {' · '}
                          {item.service?.name ?? '—'}
                        </span>
                        {selected && (
                          <CheckCircle2 className="size-4 shrink-0 text-orange-600" />
                        )}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}

          <div className="space-y-2">
            <Label htmlFor="onSiteRewashWasher">
              {t('createOrder.fields.onSiteWasher')}
            </Label>
            <SearchableSelect
              id="onSiteRewashWasher"
              options={washerOptions}
              value={washerId}
              onValueChange={setWasherId}
              placeholder={t('orderDetail.onSiteRewash.washerPlaceholder')}
            />
          </div>

          <RewashCategoryFields
            category={category}
            extraCategories={extra}
            note={note}
            onCategoryChange={setCategory}
            onExtraChange={setExtra}
            onNoteChange={setNote}
          />
        </DialogBody>
        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={isPending}
          >
            {t('common.actions.cancel')}
          </Button>
          <Button
            type="button"
            onClick={() => void handleSubmit()}
            disabled={!canSubmit || isPending}
          >
            {isPending
              ? t('common.actions.saving')
              : t('orderDetail.onSiteRewash.submit')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
