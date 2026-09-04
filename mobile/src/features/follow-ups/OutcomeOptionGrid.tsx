import type { LucideIcon } from 'lucide-react-native';
import {
  Frown,
  Meh,
  Smile,
} from 'lucide-react-native';
import * as Haptics from 'expo-haptics';
import { Pressable, View } from 'react-native';
import {
  QUALITY_CALL_RESULTS,
  type QualityCallResult,
} from '@/modules/follow-ups';
import { useTranslation } from '~/i18n';
import { cn } from '~/lib/utils';
import { Text } from '~/components/ui';

type Tone = 'primary' | 'amber' | 'red' | 'slate' | 'violet' | 'emerald';

const selectedCard: Record<Tone, string> = {
  primary: 'border-primary/50 bg-primary/10',
  amber: 'border-amber-300 bg-amber-50 dark:border-amber-700/50 dark:bg-amber-950/20',
  red: 'border-red-300 bg-red-50 dark:border-red-800/50 dark:bg-red-950/20',
  slate: 'border-slate-300 bg-slate-50 dark:border-slate-600/50 dark:bg-slate-950/20',
  violet:
    'border-violet-300 bg-violet-50 dark:border-violet-700/50 dark:bg-violet-950/20',
  emerald:
    'border-emerald-300 bg-emerald-50 dark:border-emerald-700/50 dark:bg-emerald-950/20',
};

const chipBg: Record<Tone, string> = {
  primary: 'bg-primary',
  amber: 'bg-amber-500',
  red: 'bg-red-500',
  slate: 'bg-slate-500',
  violet: 'bg-violet-500',
  emerald: 'bg-emerald-500',
};

const chipIcon = '#ffffff';
const idleChip = 'bg-muted';

const QUALITY_META: Record<
  (typeof QUALITY_CALL_RESULTS)[number],
  { icon: LucideIcon; tone: Tone }
> = {
  satisfied: { icon: Smile, tone: 'emerald' },
  neutral: { icon: Meh, tone: 'amber' },
  dissatisfied: { icon: Frown, tone: 'red' },
};

type OptionConfig<T extends string> = {
  value: T;
  icon: LucideIcon;
  tone: Tone;
  label: string;
};

export function OutcomeOptionGrid<T extends string>({
  value,
  onChange,
  options,
  columns = 2,
}: {
  value: T;
  onChange: (value: T) => void;
  options: OptionConfig<T>[];
  columns?: 2 | 3;
}) {
  return (
    <View
      className={cn(
        'flex-row flex-wrap gap-2',
        columns === 3 ? 'justify-between' : undefined,
      )}
    >
      {options.map((option) => {
        const Icon = option.icon;
        const selected = value === option.value;
        const width =
          columns === 3 ? 'w-[31%]' : 'w-[48%]';
        return (
          <Pressable
            key={option.value}
            onPress={() => {
              void Haptics.selectionAsync();
              onChange(option.value);
            }}
            className={cn(
              'items-center gap-2 rounded-xl border p-3',
              width,
              selected ? selectedCard[option.tone] : 'border-border bg-card',
            )}
          >
            <View
              className={cn(
                'h-10 w-10 items-center justify-center rounded-full',
                selected ? chipBg[option.tone] : idleChip,
              )}
            >
              <Icon size={18} color={selected ? chipIcon : '#64748b'} />
            </View>
            <Text
              variant="caption"
              className={cn(
                'text-center font-semibold leading-4',
                selected ? 'text-foreground' : 'text-muted-foreground',
              )}
            >
              {option.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

export function QualityFeedbackOutcomeGrid({
  value,
  onChange,
}: {
  value: QualityCallResult;
  onChange: (value: QualityCallResult) => void;
}) {
  const { t } = useTranslation();
  const options = QUALITY_CALL_RESULTS.map((result) => ({
    value: result,
    ...QUALITY_META[result],
    label: t(`followUps.quality.feedback.results.${result}`),
  }));

  return (
    <OutcomeOptionGrid value={value} onChange={onChange} options={options} columns={3} />
  );
}
