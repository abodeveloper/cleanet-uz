import { CalendarClock, PhoneMissed, PhoneOff, ShoppingBag } from 'lucide-react-native';
import { View } from 'react-native';
import type {
  CompleteFollowUpInput,
  FollowUpCompleteResult,
} from '@/modules/follow-ups';
import { DatetimeField, Select, Text, TextField } from '~/components/ui';
import { useLabels, useTranslation } from '~/i18n';
import { OutcomeOptionGrid } from './OutcomeOptionGrid';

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
    <View className="gap-4">
      <OutcomeOptionGrid value={value.result} onChange={setResult} options={resultOptions} columns={2} />

      {value.result === 'order' ? (
        <View className="gap-2 rounded-xl border border-primary/25 bg-primary/5 p-3 dark:border-primary/30 dark:bg-primary/10">
          <Text variant="caption" tone="muted">
            {t('followUps.complete.orderHint')}
          </Text>
        </View>
      ) : null}

      {value.result === 'call_later' ? (
        <View className="gap-3 rounded-xl border border-amber-200 bg-amber-50/80 p-3 dark:border-amber-900/40 dark:bg-amber-950/20">
          <Text variant="caption" tone="muted">
            {t('followUps.complete.callLaterHint')}
          </Text>
          <DatetimeField
            label={t('operatorCall.fields.scheduledAt')}
            value={value.followUpScheduledAt ?? ''}
            onChange={(followUpScheduledAt) =>
              onChange({ ...value, followUpScheduledAt })
            }
          />
          <Select
            label={t('operatorCall.fields.followUpReasonCategory')}
            value={value.followUpReasonCategory || null}
            onChange={(followUpReasonCategory) =>
              onChange({
                ...value,
                followUpReasonCategory: followUpReasonCategory ?? '',
                followUpNotes: '',
              })
            }
            hint={
              value.followUpReasonCategory && value.followUpReasonCategory !== 'other'
                ? t(`followUpDeferReasonHints.${value.followUpReasonCategory}`)
                : undefined
            }
            options={followUpDeferReasonOptions}
          />
          {value.followUpReasonCategory === 'other' ? (
            <TextField
              label={t('common.fields.notes')}
              value={value.followUpNotes ?? ''}
              onChangeText={(followUpNotes) => onChange({ ...value, followUpNotes })}
              placeholder={t('operatorCall.fields.followUpNotesPlaceholder')}
              multiline
            />
          ) : null}
        </View>
      ) : null}

      {value.result === 'declined' ? (
        <View className="gap-3 rounded-xl border border-red-200 bg-red-50/80 p-3 dark:border-red-900/40 dark:bg-red-950/20">
          <Text variant="caption" tone="muted">
            {t('followUps.complete.declinedHint')}
          </Text>
          <Select
            label={t('operatorCall.fields.declinedReasonCategory')}
            value={value.declinedReasonCategory || null}
            onChange={(declinedReasonCategory) =>
              onChange({
                ...value,
                declinedReasonCategory: declinedReasonCategory ?? '',
                declinedNote: '',
              })
            }
            hint={
              value.declinedReasonCategory && value.declinedReasonCategory !== 'other'
                ? t(`operatorDeclineReasonHints.${value.declinedReasonCategory}`)
                : undefined
            }
            options={operatorDeclineReasonOptions}
          />
          {value.declinedReasonCategory === 'other' ? (
            <TextField
              label={t('operatorCall.fields.declinedNote')}
              value={value.declinedNote ?? ''}
              onChangeText={(declinedNote) => onChange({ ...value, declinedNote })}
              placeholder={t('operatorCall.fields.declinedNotePlaceholder')}
              multiline
            />
          ) : null}
        </View>
      ) : null}

      {value.result === 'unreachable' ? (
        <View className="gap-3 rounded-xl border border-slate-200 bg-slate-50/80 p-3 dark:border-slate-700/40 dark:bg-slate-950/20">
          <Text variant="caption" tone="muted">
            {t('followUps.complete.unreachableHint')}
          </Text>
          <DatetimeField
            label={t('followUps.complete.retryAt')}
            value={value.retryScheduledAt ?? ''}
            onChange={(retryScheduledAt) => onChange({ ...value, retryScheduledAt })}
          />
          <TextField
            label={t('followUps.complete.noteLabelOptional')}
            value={value.outcomeNote ?? ''}
            onChangeText={(outcomeNote) => onChange({ ...value, outcomeNote })}
            placeholder={t('followUps.complete.unreachableNotePlaceholder')}
            multiline
          />
        </View>
      ) : null}
    </View>
  );
}
