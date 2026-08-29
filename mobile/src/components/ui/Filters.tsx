import {
  ArrowDownNarrowWide,
  ArrowUpNarrowWide,
  CalendarDays,
  Check,
  SlidersHorizontal,
  X,
} from 'lucide-react-native';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { useTranslation } from '~/i18n';
import { cn } from '~/lib/utils';
import { toBusinessDateKey } from '~/lib/format-date';
import {
  formatDateRangeBounds,
  resolveDateRangeBounds,
} from '~/lib/resolve-date-range';
import { useThemeColors } from '~/theme/ThemeProvider';
import { Badge, CountBadge } from './Badge';
import { Button } from './Button';
import { DateField } from './DatetimeField';
import { Sheet } from './Sheet';
import { Text } from './Text';

export interface DateRangeValue {
  period: string;
  dateFrom: string;
  dateTo: string;
}

export interface SortConfig {
  sortBy: string;
  sortOrder: 'asc' | 'desc';
  /** Bir xil ustunni qayta tanlash tartibni teskarisiga o'girsin. */
  onChange: (column: string) => void;
  options: { value: string; label: string }[];
}

export interface FilterGroup {
  key: string;
  label: string;
  value: string;
  options: { value: string; label: string }[];
}

const PRESETS = [
  'today',
  'yesterday',
  'last7',
  'last30',
  'thisWeek',
  'lastWeek',
  'thisMonth',
  'lastMonth',
  'thisYear',
] as const;

export function dateRangeLabel(
  value: DateRangeValue,
  t: (key: string) => string,
): string {
  if (!value.period) return t('common.dateFilter.all');
  const bounds = resolveDateRangeBounds(value);
  if (value.period === 'custom' && bounds) return formatDateRangeBounds(bounds);
  return t(`common.dateFilter.${value.period}`);
}

/**
 * Sana oralig'i varaqchasi — tayyor davrlar + qo'lda kiritish.
 * Telefonda ochiluvchi kalendar juda tor bo'ladi, shuning uchun kunlar
 * `YYYY-MM-DD` ko'rinishida yoziladi (klaviatura raqamli).
 */
/** «2026-08-01» kaliti → Date (bo'sh bo'lsa bugun). */
function dateKeyToDate(key: string): Date {
  return key ? new Date(`${key}T12:00:00Z`) : new Date();
}

export function DateRangeSheet({
  visible,
  onClose,
  value,
  onChange,
  title,
}: {
  visible: boolean;
  onClose: () => void;
  value: DateRangeValue;
  onChange: (value: DateRangeValue) => void;
  title?: string;
}) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const [from, setFrom] = useState(value.dateFrom);
  const [to, setTo] = useState(value.dateTo);

  const pick = (period: string) => {
    onChange({ period, dateFrom: '', dateTo: '' });
    onClose();
  };

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={title ?? t('common.dateFilter.byCreated')}
      scrollable
    >
      <View className="overflow-hidden rounded-xl border border-border">
        <Pressable
          accessibilityRole="button"
          onPress={() => pick('')}
          className="min-h-13 flex-row items-center gap-3 px-4 py-3 active:bg-muted"
        >
          <Text variant="body" className="flex-1">
            {t('common.dateFilter.all')}
          </Text>
          {!value.period ? <Check size={18} color={colors.primary} /> : null}
        </Pressable>
        {PRESETS.map((preset) => (
          <Pressable
            key={preset}
            accessibilityRole="button"
            onPress={() => pick(preset)}
            className="min-h-13 flex-row items-center gap-3 border-t border-divider px-4 py-3 active:bg-muted"
          >
            <Text variant="body" className="flex-1">
              {t(`common.dateFilter.${preset}`)}
            </Text>
            {value.period === preset ? (
              <Check size={18} color={colors.primary} />
            ) : null}
          </Pressable>
        ))}
      </View>

      <Text variant="label" tone="muted" className="px-1 uppercase">
        {t('common.dateFilter.custom')}
      </Text>
      {/* Sanani qo'lda «2026-08-01» deb yozdirish telefonda azob edi —
          endi taqvim ochiladi. */}
      <View className="flex-row gap-2">
        <View className="flex-1">
          <DateField
            label={t('common.dateFilter.from')}
            value={dateKeyToDate(from)}
            onChange={(date) => setFrom(toBusinessDateKey(date))}
          />
        </View>
        <View className="flex-1">
          <DateField
            label={t('common.dateFilter.to')}
            value={dateKeyToDate(to)}
            onChange={(date) => setTo(toBusinessDateKey(date))}
          />
        </View>
      </View>
      <Button
        label={t('common.dateFilter.apply')}
        variant="secondary"
        disabled={!from || !to}
        onPress={() => {
          onChange({ period: 'custom', dateFrom: from, dateTo: to });
          onClose();
        }}
      />
    </Sheet>
  );
}

/**
 * Qo'shimcha filtrlar varaqchasi. Chiplar qatoriga hamma filtr sig'maydi
 * (telefon eni 390pt), shuning uchun asosiy filtr chip bo'lib qoladi,
 * qolgani shu yerga yig'iladi va faol soni tugmada ko'rinadi.
 */
export function FilterSheet({
  visible,
  onClose,
  groups,
  onChange,
  onClear,
}: {
  visible: boolean;
  onClose: () => void;
  groups: FilterGroup[];
  onChange: (key: string, value: string) => void;
  onClear: () => void;
}) {
  const { t } = useTranslation();

  /*
   * Tanlov QORALAMA bo'lib turadi: «Qo'llash» tugmasi bor ekan, ro'yxat
   * shu tugmadan keyin o'zgarishi kerak (ilgari har tegishda darhol
   * filtrlanib, tugma ma'nosiz bo'lib qolardi).
   *
   * Qo'llashda o'zgarishlar tanlangan TARTIBDA yuboriladi: ba'zi filtr
   * boshqasini tozalaydi (bajarish turi → holat), tartib buzilsa yangi
   * tanlov yo'qolardi.
   */
  const [draft, setDraft] = useState<Record<string, string>>({});

  useEffect(() => {
    if (visible) setDraft({});
  }, [visible]);

  const valueOf = (group: FilterGroup) => draft[group.key] ?? group.value;
  const dirty = Object.keys(draft).length > 0;

  const apply = () => {
    for (const [key, value] of Object.entries(draft)) onChange(key, value);
    onClose();
  };

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={t('common.filters.title')}
      scrollable
      footer={
        <View className="flex-row gap-2">
          <View className="flex-1">
            <Button
              label={t('common.filters.clear')}
              variant="outline"
              onPress={() => {
                onClear();
                onClose();
              }}
            />
          </View>
          <View className="flex-1">
            <Button
              label={t('common.dateFilter.apply')}
              disabled={!dirty}
              haptic="success"
              onPress={apply}
            />
          </View>
        </View>
      }
    >
      {groups.map((group) => (
        <View key={group.key} className="gap-2">
          <Text variant="label" tone="muted" className="px-1 uppercase">
            {group.label}
          </Text>
          <View className="flex-row flex-wrap gap-2">
            {group.options.map((option) => {
              const active = option.value === valueOf(group);
              return (
                <Pressable
                  key={option.value || 'all'}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  onPress={() =>
                    setDraft((prev) => ({ ...prev, [group.key]: option.value }))
                  }
                  className={cn(
                    'min-h-10 justify-center rounded-full border px-3.5',
                    active
                      ? 'border-primary bg-primary/15'
                      : 'border-border bg-card',
                  )}
                >
                  <Text
                    variant="label"
                    tone={active ? 'primary' : 'muted'}
                    numberOfLines={1}
                  >
                    {option.label}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      ))}
    </Sheet>
  );
}

/**
 * Saralash varaqchasi. Web'da ustun sarlavhasi bosiladi, mobilda jadval
 * yo'q — shuning uchun ustunlar ro'yxat bo'lib chiqadi, tanlangani yonida
 * yo'nalish o'qi turadi (qayta bosilsa teskarisiga o'giriladi).
 */
export function SortSheet({
  visible,
  onClose,
  sort,
}: {
  visible: boolean;
  onClose: () => void;
  sort: SortConfig;
}) {
  const { t } = useTranslation();
  const colors = useThemeColors();

  return (
    <Sheet visible={visible} onClose={onClose} title={t('common.sort.title')} scrollable>
      <View className="overflow-hidden rounded-xl border border-border">
        {sort.options.map((option, index) => {
          const active = option.value === sort.sortBy;
          const Arrow =
            sort.sortOrder === 'asc' ? ArrowUpNarrowWide : ArrowDownNarrowWide;
          return (
            <Pressable
              key={option.value}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              onPress={() => sort.onChange(option.value)}
              className={cn(
                'min-h-13 flex-row items-center gap-3 px-4 py-3 active:bg-muted',
                index > 0 && 'border-t border-divider',
              )}
            >
              <Text variant="body" className="flex-1">
                {option.label}
              </Text>
              {active ? (
                <>
                  <Text variant="caption" tone="primary">
                    {t(`common.sort.${sort.sortOrder}`)}
                  </Text>
                  <Arrow size={18} color={colors.primary} />
                </>
              ) : null}
            </Pressable>
          );
        })}
      </View>
      <Text variant="caption" tone="muted" className="px-1">
        {t('common.sort.hint')}
      </Text>
    </Sheet>
  );
}

/**
 * Ro'yxat ekranlarining filtr qatori: sana tugmasi, qo'shimcha filtrlar
 * tugmasi (faol soni bilan) va tozalash. Ostida asosiy filtr chiplari
 * turadi — ular `FilterChips` bilan alohida chiziladi.
 */
export function FilterBar({
  dateRange,
  onDateRangeChange,
  dateLabel,
  groups,
  onGroupChange,
  sort,
  onClear,
  hasActive,
  right,
}: {
  dateRange?: DateRangeValue;
  onDateRangeChange?: (value: DateRangeValue) => void;
  dateLabel?: string;
  groups?: FilterGroup[];
  onGroupChange?: (key: string, value: string) => void;
  sort?: SortConfig;
  onClear?: () => void;
  hasActive?: boolean;
  right?: React.ReactNode;
}) {
  const { t } = useTranslation();
  const colors = useThemeColors();
  const [dateOpen, setDateOpen] = useState(false);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [sortOpen, setSortOpen] = useState(false);

  const activeCount = useMemo(
    () => (groups ?? []).filter((group) => group.value).length,
    [groups],
  );

  return (
    <>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerClassName="gap-2 px-4"
        className="-mx-4 grow-0"
      >
        {dateRange && onDateRangeChange ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={dateLabel ?? t('common.dateFilter.byCreated')}
            onPress={() => setDateOpen(true)}
            className={cn(
              'h-10 flex-row items-center gap-1.5 rounded-full border px-3.5',
              dateRange.period
                ? 'border-primary bg-primary/15'
                : 'border-border bg-card',
            )}
          >
            <CalendarDays
              size={15}
              color={dateRange.period ? colors.primary : colors.mutedForeground}
            />
            <Text
              variant="label"
              tone={dateRange.period ? 'primary' : 'muted'}
              numberOfLines={1}
            >
              {dateRangeLabel(dateRange, t)}
            </Text>
          </Pressable>
        ) : null}

        {groups && groups.length > 0 && onGroupChange ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('common.filters.title')}
            onPress={() => setFiltersOpen(true)}
            className={cn(
              'h-10 flex-row items-center gap-1.5 rounded-full border px-3.5',
              activeCount > 0
                ? 'border-primary bg-primary/15'
                : 'border-border bg-card',
            )}
          >
            <SlidersHorizontal
              size={15}
              color={activeCount > 0 ? colors.primary : colors.mutedForeground}
            />
            <Text
              variant="label"
              tone={activeCount > 0 ? 'primary' : 'muted'}
              numberOfLines={1}
            >
              {t('common.filters.title')}
            </Text>
            {/* Chip ichida yana bir keng pilla g'alati ko'rinardi — ixcham son. */}
            {activeCount > 0 ? (
              <CountBadge count={activeCount} tone="primary" size="sm" />
            ) : null}
          </Pressable>
        ) : null}

        {sort ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('common.sort.title')}
            onPress={() => setSortOpen(true)}
            className="h-10 flex-row items-center gap-1.5 rounded-full border border-border bg-card px-3.5"
          >
            {sort.sortOrder === 'asc' ? (
              <ArrowUpNarrowWide size={15} color={colors.mutedForeground} />
            ) : (
              <ArrowDownNarrowWide size={15} color={colors.mutedForeground} />
            )}
            <Text variant="label" tone="muted" numberOfLines={1}>
              {sort.options.find((option) => option.value === sort.sortBy)
                ?.label ?? t('common.sort.title')}
            </Text>
          </Pressable>
        ) : null}

        {right}

        {hasActive && onClear ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('common.filters.clear')}
            onPress={onClear}
            className="h-10 flex-row items-center gap-1.5 rounded-full border border-border bg-card px-3.5"
          >
            <X size={15} color={colors.mutedForeground} />
            <Text variant="label" tone="muted">
              {t('common.filters.clear')}
            </Text>
          </Pressable>
        ) : null}
      </ScrollView>

      {dateRange && onDateRangeChange ? (
        <DateRangeSheet
          visible={dateOpen}
          onClose={() => setDateOpen(false)}
          value={dateRange}
          onChange={onDateRangeChange}
          title={dateLabel}
        />
      ) : null}

      {sort ? (
        <SortSheet
          visible={sortOpen}
          onClose={() => setSortOpen(false)}
          sort={sort}
        />
      ) : null}

      {groups && onGroupChange ? (
        <FilterSheet
          visible={filtersOpen}
          onClose={() => setFiltersOpen(false)}
          groups={groups}
          onChange={onGroupChange}
          onClear={() => onClear?.()}
        />
      ) : null}
    </>
  );
}
