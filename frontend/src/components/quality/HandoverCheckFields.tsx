import { CircleCheck, TriangleAlert } from 'lucide-react';
import { Textarea } from '@/components/ui/textarea';
import { ComplaintItemsPicker, type ComplaintPickItem } from './ComplaintItemsPicker';
import { RatingReasonPicker } from './RatingReasonPicker';
import { useTranslation } from '@/i18n';
import type { HandoverCheckState } from './use-handover-check';
import { cn } from '@/lib/utils';

export function HandoverCheckFields({
  state,
  onChange,
  items,
  disabled,
}: {
  state: HandoverCheckState;
  onChange: (s: HandoverCheckState) => void;
  items: ComplaintPickItem[];
  disabled?: boolean;
}) {
  const { t } = useTranslation();
  const K = 'qualityComplaints.handover';
  const tile = (value: 'ok' | 'objection', label: string, Icon: typeof CircleCheck) => {
    const on = state.check === value;
    return (
      <button
        type="button"
        disabled={disabled}
        aria-pressed={on}
        onClick={() => onChange({ ...state, check: on ? null : value })}
        className={cn(
          'flex items-center justify-center gap-2 rounded-lg border px-3 py-2.5 text-sm font-medium transition-colors',
          on && value === 'ok' && 'border-primary/50 bg-primary/10 ring-1 ring-primary/30',
          on &&
            value === 'objection' &&
            'border-red-300 bg-red-50 text-red-700 ring-1 ring-red-200 dark:border-red-500/50 dark:bg-red-500/10 dark:text-red-300',
          !on && 'border-border hover:bg-muted/50',
        )}
      >
        <Icon className="size-4" aria-hidden />
        {label}
      </button>
    );
  };
  return (
    <div className="space-y-3 rounded-lg border border-border/70 p-3">
      <p className="text-sm font-medium">{t(`${K}.question`)}</p>
      <div className="grid grid-cols-2 gap-2">
        {tile('ok', t(`${K}.ok`), CircleCheck)}
        {tile('objection', t(`${K}.objection`), TriangleAlert)}
      </div>
      {state.check === 'objection' ? (
        <>
          <ComplaintItemsPicker
            items={items}
            value={state.itemIds}
            onChange={(itemIds) => onChange({ ...state, itemIds })}
          />
          <div>
            <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
              {t('qualityComplaints.reasonLabel')}
            </label>
            <RatingReasonPicker
              value={state.reason}
              onChange={(reason) => onChange({ ...state, reason })}
            />
          </div>
          <Textarea
            value={state.note}
            onChange={(e) => onChange({ ...state, note: e.target.value })}
            placeholder={t(`${K}.notePlaceholder`)}
            rows={2}
            disabled={disabled}
          />
          <p className="text-xs text-muted-foreground">{t(`${K}.objectionHint`)}</p>
        </>
      ) : null}
    </div>
  );
}
