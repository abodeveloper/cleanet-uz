import { CalendarClock, PhoneMissed, PhoneOff, ShoppingBag } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { OutcomeOptionGrid } from '@/components/follow-ups/OutcomeOptionGrid';
import type {
  CompleteFollowUpInput,
  FollowUpCompleteResult,
} from '@/modules/follow-ups';
import { useLabels } from '@/i18n/useLabels';
import { useTranslation } from '@/i18n';

const COMPLETE_OUTCOME_META = {
  order: { icon: ShoppingBag, tone: 'primary' as const },
  call_later: { icon: CalendarClock, tone: 'amber' as const },
  declined: { icon: PhoneOff, tone: 'red' as const },
  unreachable: { icon: PhoneMissed, tone: 'slate' as const },
};

type Props = {
  value: CompleteFollowUpInput;
  onChange: (value: CompleteFollowUpInput) => void;
  allowOrder?: boolean;
};

export function FollowUpCompleteFields({
  value,
  onChange,
  allowOrder = true,
}: Props) {
  const { t } = useTranslation();
  const { followUpDeferReasonOptions, operatorDeclineReasonOptions } = useLabels();

  const resultOptions = (
    allowOrder
      ? (['order', 'call_later', 'declined', 'unreachable'] as const)
      : (['call_later', 'declined', 'unreachable'] as const)
  ).map((result) => ({
    value: result,
    ...COMPLETE_OUTCOME_META[result],
    label: t(`followUps.complete.results.${result}`),
  }));

  const setResult = (result: FollowUpCompleteResult) => onChange({ ...value, result });

  return (
    <div className="grid gap-4">
      <OutcomeOptionGrid
        value={value.result}
        onChange={setResult}
        options={resultOptions}
        columns={2}
      />

      {value.result === 'order' ? (
        <div className="grid gap-2 rounded-lg border border-primary/25 bg-primary/5 p-3 dark:border-primary/30 dark:bg-primary/10">
          <p className="text-xs text-muted-foreground">
            {t('followUps.complete.orderHint')}
          </p>
        </div>
      ) : null}

      {value.result === 'call_later' ? (
        <div className="grid gap-3 rounded-lg border border-amber-200/80 bg-amber-50/50 p-3 dark:border-amber-900/40 dark:bg-amber-950/20">
          <p className="text-xs text-muted-foreground">
            {t('followUps.complete.callLaterHint')}
          </p>
          <div>
            <label className="mb-1 block text-xs font-medium text-muted-foreground">
              {t('operatorCall.fields.scheduledAt')}
            </label>
            <Input
              type="datetime-local"
              value={value.followUpScheduledAt ?? ''}
              onChange={(e) =>
                onChange({ ...value, followUpScheduledAt: e.target.value })
              }
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-muted-foreground">
              {t('operatorCall.fields.followUpReasonCategory')}
            </label>
            <Select
              value={value.followUpReasonCategory || undefined}
              onValueChange={(followUpReasonCategory) =>
                onChange({ ...value, followUpReasonCategory, followUpNotes: '' })
              }
            >
              <SelectTrigger>
                <SelectValue placeholder={t('common.actions.select')} />
              </SelectTrigger>
              <SelectContent>
                {followUpDeferReasonOptions.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {value.followUpReasonCategory &&
            value.followUpReasonCategory !== 'other' ? (
              <p className="mt-1 text-xs text-muted-foreground">
                {t(`followUpDeferReasonHints.${value.followUpReasonCategory}`)}
              </p>
            ) : null}
          </div>
          {value.followUpReasonCategory === 'other' ? (
            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">
                {t('common.fields.notes')}
              </label>
              <Textarea
                value={value.followUpNotes ?? ''}
                onChange={(e) => onChange({ ...value, followUpNotes: e.target.value })}
                placeholder={t('operatorCall.fields.followUpNotesPlaceholder')}
                rows={2}
              />
            </div>
          ) : null}
        </div>
      ) : null}

      {value.result === 'declined' ? (
        <div className="grid gap-3 rounded-lg border border-red-200/80 bg-red-50/50 p-3 dark:border-red-900/40 dark:bg-red-950/20">
          <p className="text-xs text-muted-foreground">
            {t('followUps.complete.declinedHint')}
          </p>
          <div>
            <label className="mb-1 block text-xs font-medium text-muted-foreground">
              {t('operatorCall.fields.declinedReasonCategory')}
            </label>
            <Select
              value={value.declinedReasonCategory || undefined}
              onValueChange={(declinedReasonCategory) =>
                onChange({ ...value, declinedReasonCategory, declinedNote: '' })
              }
            >
              <SelectTrigger>
                <SelectValue placeholder={t('common.actions.select')} />
              </SelectTrigger>
              <SelectContent>
                {operatorDeclineReasonOptions.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {value.declinedReasonCategory &&
            value.declinedReasonCategory !== 'other' ? (
              <p className="mt-1 text-xs text-muted-foreground">
                {t(`operatorDeclineReasonHints.${value.declinedReasonCategory}`)}
              </p>
            ) : null}
          </div>
          {value.declinedReasonCategory === 'other' ? (
            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">
                {t('operatorCall.fields.declinedNote')}
              </label>
              <Textarea
                value={value.declinedNote ?? ''}
                onChange={(e) => onChange({ ...value, declinedNote: e.target.value })}
                placeholder={t('operatorCall.fields.declinedNotePlaceholder')}
                rows={2}
              />
            </div>
          ) : null}
        </div>
      ) : null}

      {value.result === 'unreachable' ? (
        <div className="grid gap-3 rounded-lg border border-slate-200/80 bg-slate-50/50 p-3 dark:border-slate-700/40 dark:bg-slate-950/20">
          <p className="text-xs text-muted-foreground">
            {t('followUps.complete.unreachableHint')}
          </p>
          <div>
            <label className="mb-1 block text-xs font-medium text-muted-foreground">
              {t('followUps.complete.retryAt')}
            </label>
            <Input
              type="datetime-local"
              value={value.retryScheduledAt ?? ''}
              onChange={(e) =>
                onChange({ ...value, retryScheduledAt: e.target.value })
              }
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-muted-foreground">
              {t('followUps.complete.noteLabelOptional')}
            </label>
            <Textarea
              value={value.outcomeNote ?? ''}
              onChange={(e) => onChange({ ...value, outcomeNote: e.target.value })}
              placeholder={t('followUps.complete.unreachableNotePlaceholder')}
              rows={2}
            />
          </div>
        </div>
      ) : null}
    </div>
  );
}
