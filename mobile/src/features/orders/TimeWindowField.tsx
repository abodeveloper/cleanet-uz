import * as Haptics from 'expo-haptics';
import {
  ArrowLeftRight,
  CalendarCheck2,
  CalendarDays,
  Clock,
  Hourglass,
  SunMedium,
  type LucideIcon,
} from 'lucide-react-native';
import { useMemo, useState } from 'react';
import { Pressable, View } from 'react-native';
import {
  DateLocalField,
  Select,
  Switch,
  Text,
} from '~/components/ui';
import { useTranslation } from '~/i18n';
import { cn } from '~/lib/utils';
import { useThemeColors } from '~/theme/ThemeProvider';
import {
  RANGE_PRESETS,
  TIME_WINDOW_KINDS,
  addDaysKey,
  businessDayKey,
  dayLabel,
  weekdayLabel,
  defaultTimeWindowDraft,
  describeTimeWindow,
  draftAsWire,
  presetForDay,
  timeSlotOptions,
  timeWindowDraftError,
  type TimeWindowDraft,
  type TimeWindowKind,
} from '@/modules/orders/utils/time-window';

const OTHER = 'other';

const KIND_ICON: Record<TimeWindowKind, LucideIcon> = {
  day: SunMedium,
  range: ArrowLeftRight,
  until: Hourglass,
  exact: Clock,
};

/**
 * Kelishilgan vaqt — mijoz AYTGANIDEK (web `TimeWindowField` bilan bir xil
 * qoida, `modules/orders/utils/time-window.ts`). Tartib: qaysi kun → mijoz
 * nima dedi → soat → «Mijozga aytiladi».
 */
export function TimeWindowField({
  value,
  onChange,
  label,
  optional = true,
}: {
  value: TimeWindowDraft | null;
  onChange: (value: TimeWindowDraft | null) => void;
  label?: string;
  optional?: boolean;
}) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const now = useMemo(() => new Date(), []);
  const today = businessDayKey(now);
  const quickDays = [today, addDaysKey(today, 1), addDaysKey(today, 2)];

  // O'chirilib qayta yoqilsa — oxirgi tanlov qaytadi.
  const [lastDraft, setLastDraft] = useState<TimeWindowDraft | null>(value);
  const toggle = (on: boolean) => {
    if (on) {
      onChange(lastDraft ?? defaultTimeWindowDraft(now));
    } else {
      setLastDraft(value);
      onChange(null);
    }
  };

  // Nom + «Vaqt kelishildi» o'chirgichi (web bilan bir xil).
  const header = (
    <View className="flex-row items-center justify-between gap-3">
      {label ? (
        <Text variant="label" tone="muted" className="flex-1">
          {label}
        </Text>
      ) : (
        <View className="flex-1" />
      )}
      {optional ? (
        <View className="flex-row items-center gap-2">
          <Text variant="caption" tone="muted">
            {t('timeWindow.toggle')}
          </Text>
          <Switch value={!!value} onValueChange={toggle} />
        </View>
      ) : null}
    </View>
  );

  if (!value) {
    return (
      <View className="gap-2">
        {header}
        <View className="flex-row items-center gap-2 rounded-xl bg-muted/50 px-3 py-2.5">
          <CalendarDays size={16} color={colors.mutedForeground} />
          <Text tone="muted">{t('timeWindow.notAgreed')}</Text>
        </View>
      </View>
    );
  }

  const set = (patch: Partial<TimeWindowDraft>) => onChange({ ...value, ...patch });
  const dayChoice = quickDays.includes(value.date) ? value.date : OTHER;
  const error = timeWindowDraftError(value, now);
  const wire = draftAsWire(value);

  return (
    <View className="gap-2">
      {header}

      <View className="gap-3 rounded-2xl border border-border bg-card p-3">
        {/* Kun — bitta qatorda to'rtta teng katak (tepada hafta kuni).
            Chip qatori o'ralib «Boshqa sana» yolg'iz ikkinchi qatorga
            tushardi. */}
        <View className="flex-row gap-1.5">
          {[...quickDays, OTHER].map((day) => {
            const selected = dayChoice === day;
            const other = day === OTHER;
            return (
              <Pressable
                key={day}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                onPress={() => {
                  void Haptics.selectionAsync();
                  if (other) {
                    if (!selected) set({ date: addDaysKey(today, 3) });
                  } else {
                    set({ date: day });
                  }
                }}
                className={cn(
                  'min-h-12 flex-1 justify-center rounded-xl border px-2 py-1.5',
                  selected ? 'border-primary bg-primary/5' : 'border-border',
                )}
              >
                {other ? (
                  <CalendarDays
                    size={12}
                    color={selected ? colors.primary : colors.mutedForeground}
                  />
                ) : (
                  <Text variant="caption" tone={selected ? 'primary' : 'muted'} numberOfLines={1}>
                    {weekdayLabel(t, day)}
                  </Text>
                )}
                <Text
                  numberOfLines={1}
                  tone={selected ? 'primary' : 'default'}
                  className="text-[13px] font-medium"
                >
                  {other
                    ? t('timeWindow.otherDateShort')
                    : day === today || day === quickDays[1]
                      ? dayLabel(t, day, now)
                      : // «30-oktabr» telefon chipiga sig'maydi — «30.10».
                        `${day.slice(8)}.${day.slice(5, 7)}`}
                </Text>
              </Pressable>
            );
          })}
        </View>
        {dayChoice === OTHER ? (
          <DateLocalField
            label={t('timeWindow.dateLabel')}
            value={value.date}
            minimumDate={new Date(`${today}T00:00:00+05:00`)}
            onChange={(date) => set({ date: date || today })}
          />
        ) : null}

        <Text variant="caption" tone="muted">
          {t('timeWindow.stepKind')}
        </Text>
        {/* 2×2: ikonka tepada, nom va izoh ostida — telefon enida yonma-yon
            joylashganda matn kesilardi («Kun davomi…»). */}
        <View className="flex-row flex-wrap justify-between gap-y-2">
          {TIME_WINDOW_KINDS.map((kind) => {
            const selected = value.kind === kind;
            const Icon = KIND_ICON[kind];
            return (
              <Pressable
                key={kind}
                accessibilityRole="radio"
                accessibilityState={{ selected }}
                onPress={() => {
                  if (selected) return;
                  void Haptics.selectionAsync();
                  set({ kind });
                }}
                style={{ width: '48.5%' }}
                className={cn(
                  'gap-2 rounded-xl border p-2.5',
                  selected ? 'border-primary bg-primary/5' : 'border-border',
                )}
              >
                <View
                  className={cn(
                    'size-7 items-center justify-center rounded-lg',
                    selected ? 'bg-primary' : 'bg-muted',
                  )}
                >
                  <Icon
                    size={15}
                    color={selected ? colors.primaryForeground : colors.mutedForeground}
                  />
                </View>
                <View>
                  <Text
                    numberOfLines={1}
                    tone={selected ? 'primary' : 'default'}
                    className="text-sm font-medium"
                  >
                    {t(`timeWindow.kinds.${kind}`)}
                  </Text>
                  <Text variant="caption" tone="muted" numberOfLines={2}>
                    {t(`timeWindow.kindShort.${kind}`)}
                  </Text>
                </View>
              </Pressable>
            );
          })}
        </View>

        {value.kind === 'range' ? (
          <View className="gap-2">
            <View className="flex-row gap-2">
              <View className="flex-1">
                <TimeSelect
                  label={t('timeWindow.from')}
                  value={value.from}
                  slots={timeSlotOptions(value.date, 'start', { now, current: value.from })}
                  onChange={(from) => set({ from })}
                />
              </View>
              <View className="flex-1">
                <TimeSelect
                  label={t('timeWindow.to')}
                  value={value.to}
                  slots={timeSlotOptions(value.date, 'end', {
                    now,
                    after: value.from || undefined,
                    current: value.to,
                  })}
                  onChange={(to) => set({ to })}
                />
              </View>
            </View>
            <View className="flex-row gap-1.5">
              {RANGE_PRESETS.map((p) => {
                // Bugun — o'tib ketgan qism kesiladi, butunlay o'tgani o'chiq.
                const fit = presetForDay(p, value.date, now);
                const active = !!fit && value.from === fit.from && value.to === fit.to;
                return (
                  <Pressable
                    key={p.key}
                    accessibilityRole="button"
                    disabled={!fit}
                    onPress={() => {
                      if (!fit) return;
                      void Haptics.selectionAsync();
                      set(fit);
                    }}
                    className={cn(
                      'flex-1 items-center rounded-xl border px-1 py-1.5',
                      active ? 'border-primary/40 bg-primary/10' : 'border-border',
                      !fit && 'opacity-40',
                    )}
                  >
                    <Text variant="caption" tone={active ? 'primary' : 'default'} numberOfLines={1}>
                      {t(`timeWindow.presets.${p.key}`)}
                    </Text>
                    <Text variant="caption" tone="muted" className="tabular-nums">
                      {p.from.slice(0, 2)}–{p.to.slice(0, 2)}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </View>
        ) : null}

        {value.kind === 'until' ? (
          <TimeSelect
            label={t('timeWindow.to')}
            value={value.to}
            slots={timeSlotOptions(value.date, 'end', { now, current: value.to })}
            onChange={(to) => set({ to })}
          />
        ) : null}

        {value.kind === 'exact' ? (
          <TimeSelect
            label={t('timeWindow.at')}
            value={value.from}
            slots={timeSlotOptions(value.date, 'start', { now, current: value.from })}
            onChange={(from) => set({ from })}
          />
        ) : null}

        {error ? (
          <Text variant="caption" tone="destructive">
            {t(error)}
          </Text>
        ) : wire ? (
          <View className="flex-row items-center gap-2.5 rounded-xl bg-muted/50 px-3 py-2.5">
            <CalendarCheck2 size={18} color={colors.primary} />
            <View className="flex-1">
              <Text variant="caption" tone="muted">
                {t('timeWindow.summary')}
              </Text>
              <Text className="font-semibold">{describeTimeWindow(t, wire, now)}</Text>
            </View>
          </View>
        ) : null}
      </View>
    </View>
  );
}

/**
 * Soat — `TIME_STEP_MINUTES` qadamli ro'yxat (web bilan bir xil,
 * `timeSlotOptions`): tasodifiy daqiqa ham, o'tib ketgan soat ham yo'q.
 */
function TimeSelect({
  label,
  value,
  slots,
  onChange,
}: {
  label: string;
  value: string;
  slots: string[];
  onChange: (clock: string) => void;
}) {
  const { t } = useTranslation();
  return (
    <Select
      label={label}
      value={value || null}
      placeholder={t('timeWindow.pickTime')}
      searchable={false}
      options={slots.map((slot) => ({ value: slot, label: slot }))}
      onChange={onChange}
    />
  );
}
