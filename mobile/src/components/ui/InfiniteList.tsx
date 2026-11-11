import { FlashList, type FlashListRef } from '@shopify/flash-list';
import type { LucideIcon } from 'lucide-react-native';
import { ArrowUp, SearchX, X } from 'lucide-react-native';
import { useMemo, useRef, useState, type ReactElement } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFormatDate, useTranslation } from '~/i18n';
import { toBusinessDateKey } from '~/lib/format-date';
import { useThemeColors } from '~/theme/ThemeProvider';
import { Button } from './Button';
import { EmptyState } from './Screen';
import { SkeletonList } from './Skeleton';
import { SwipeRow, type SwipeAction } from './SwipeRow';
import { Text } from './Text';
import { getErrorMessage } from './Toast';

export type { SwipeAction };

/** Ro'yxat qatori: sana sarlavhasi yoki yozuvning o'zi. */
type Row<T> =
  | { kind: 'header'; key: string; label: string }
  | { kind: 'item'; key: string; item: T; index: number };

/**
 * Uzun ro'yxatlar uchun yagona konteyner: cheksiz aylantirish,
 * pull-to-refresh, skelet, bo'sh va xato holatlari bir joyda.
 * Har ekran o'zi yozmasin — biri unutadi va foydalanuvchi bo'm-bo'sh
 * oq ekran ko'radi.
 *
 * Web'da jadval + sahifalash bor. Telefonda ikkalasi ham yaramaydi
 * (11 ustun sig'maydi, sahifa raqami barmoq uchun mayda), shuning uchun
 * cheksiz aylantirish — lekin jadval bergan uchta narsa qaytarilgan:
 *   1. nechta yozuv borligi     → tepadagi natija paneli
 *   2. «qayerdaman»             → sana bo'limlari
 *   3. qatordagi tezkor amallar → chapga surish
 */
export function InfiniteList<T>({
  items,
  renderItem,
  keyExtractor,
  isLoading,
  isRefetching,
  isFetchingNextPage,
  onEndReached,
  onRefresh,
  error,
  emptyIcon,
  emptyTitle,
  emptyDescription,
  hasFab = false,
  emptyAction,
  hasActiveFilters = false,
  onClearFilters,
  header,
  footer,
  total,
  groupByDate,
  summaryHint,
  swipeActions,
}: {
  items: T[];
  renderItem: (item: T, index: number) => ReactElement;
  keyExtractor: (item: T, index: number) => string;
  isLoading: boolean;
  isRefetching?: boolean;
  isFetchingNextPage?: boolean;
  onEndReached: () => void;
  onRefresh: () => void;
  error?: unknown;
  emptyIcon?: LucideIcon;
  emptyTitle: string;
  emptyDescription?: string;
  /** Ekranda suzuvchi tugma bormi — pastki bo'shliq shunga qarab. */
  hasFab?: boolean;
  emptyAction?: ReactElement;
  /** Filtr yoqilganmi — bo'sh natija boshqacha tushuntiriladi. */
  hasActiveFilters?: boolean;
  /** Berilsa, filtrlangan bo'sh natijada «tozalash» tugmasi chiqadi. */
  onClearFilters?: () => void;
  header?: ReactElement;
  /** Ro'yxat oxiridagi qo'shimcha blok. */
  footer?: ReactElement;
  /** Serverdagi umumiy soni — tepadagi natija paneli uchun. */
  total?: number;
  /**
   * Berilsa, ro'yxat sana bo'limlariga bo'linadi (Bugun / Kecha / sana).
   * Faqat vaqt bo'yicha saralangan ro'yxatlarda ma'noli.
   */
  groupByDate?: (item: T) => string | null | undefined;
  /** Natija panelidagi qo'shimcha qator — masalan faol filtr nomi. */
  summaryHint?: string;
  /** Qatorni chapga surganda chiqadigan amallar. */
  swipeActions?: (item: T) => SwipeAction[];
}) {
  const { t } = useTranslation();
  const { formatDate } = useFormatDate();
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const listRef = useRef<FlashListRef<Row<T>>>(null);
  const [showTop, setShowTop] = useState(false);

  const rows = useMemo<Row<T>[]>(() => {
    if (!groupByDate) {
      return items.map((item, index) => ({
        kind: 'item' as const,
        key: keyExtractor(item, index),
        item,
        index,
      }));
    }

    const todayKey = toBusinessDateKey(new Date());
    const yesterdayKey = toBusinessDateKey(new Date(Date.now() - 864e5));
    const out: Row<T>[] = [];
    let current: string | null = null;

    items.forEach((item, index) => {
      const raw = groupByDate(item);
      const key = raw ? toBusinessDateKey(raw) : '';
      if (key && key !== current) {
        current = key;
        out.push({
          kind: 'header',
          key: `section-${key}`,
          label:
            key === todayKey
              ? t('common.dateFilter.today')
              : key === yesterdayKey
                ? t('common.dateFilter.yesterday')
                : formatDate(raw as string),
        });
      }
      out.push({
        kind: 'item',
        key: keyExtractor(item, index),
        item,
        index,
      });
    });

    return out;
  }, [items, groupByDate, keyExtractor, t, formatDate]);

  if (error) {
    return (
      <View className="p-4">
        {header}
        <EmptyState
          icon={SearchX}
          title={t('common.error.generic')}
          description={getErrorMessage(error)}
          action={
            <Button
              label={t('mobile.common.retry')}
              variant="outline"
              onPress={onRefresh}
            />
          }
        />
      </View>
    );
  }

  if (isLoading) {
    return (
      <View className="gap-3 p-4">
        {header}
        <SkeletonList count={5} />
      </View>
    );
  }

  return (
    <View className="flex-1">
      {/* Natija paneli — «filtrim ishladimi, nechta topildi?» degan savolga
          darhol javob. Ilgari bu son faqat ro'yxat OXIRIDA turardi. */}
      {items.length > 0 ? (
        <View className="flex-row items-center gap-2 border-b border-divider bg-background px-4 py-2">
          <Text variant="caption" tone="muted" className="flex-1">
            {t('pagination.totalRecords', { total: total ?? items.length })}
            {summaryHint ? ` · ${summaryHint}` : ''}
          </Text>
          {hasActiveFilters && onClearFilters ? (
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t('common.filters.clear')}
              onPress={onClearFilters}
              className="flex-row items-center gap-1 rounded-full border border-border px-2.5 py-1 active:bg-muted"
            >
              <X size={12} color={colors.mutedForeground} />
              <Text variant="caption" tone="muted">
                {t('common.filters.clear')}
              </Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}

      <FlashList
        ref={listRef}
        data={rows}
        getItemType={(row) => row.kind}
        renderItem={({ item: row }) =>
          row.kind === 'header' ? (
            <View className="px-1 pb-1 pt-2">
              <Text
                variant="label"
                tone="muted"
                className="text-[11px] font-semibold uppercase tracking-wide"
              >
                {row.label}
              </Text>
            </View>
          ) : swipeActions ? (
            <SwipeRow actions={swipeActions(row.item)}>
              {renderItem(row.item, row.index)}
            </SwipeRow>
          ) : (
            renderItem(row.item, row.index)
          )
        }
        keyExtractor={(row) => row.key}
        ListHeaderComponent={header}
        contentContainerStyle={{
          padding: 16,
          // FAB oxirgi kartani to'sib qo'ymasin (56pt tugma + oraliq).
          paddingBottom: insets.bottom + (hasFab ? 96 : 24),
        }}
        ItemSeparatorComponent={() => <View className="h-3" />}
        onEndReached={onEndReached}
        onEndReachedThreshold={0.4}
        onScroll={(event) => {
          setShowTop(event.nativeEvent.contentOffset.y > 800);
        }}
        scrollEventThrottle={32}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        refreshControl={
          <RefreshControl
            refreshing={Boolean(isRefetching)}
            onRefresh={onRefresh}
            tintColor={colors.primary}
            colors={[colors.primary]}
            progressBackgroundColor={colors.card}
          />
        }
        ListEmptyComponent={
          // Filtr yoqilganda bo'sh ro'yxat «ma'lumot yo'q» emas, «filtrga
          // mos kelmadi» degani — aks holda foydalanuvchi navbat bo'sh deb
          // o'ylab, yoqib qo'ygan filtrini ko'rmay ketadi.
          hasActiveFilters ? (
            <EmptyState
              icon={SearchX}
              title={t('common.emptyFiltered.title')}
              description={t('common.emptyFiltered.description')}
              action={
                onClearFilters ? (
                  <Button
                    label={t('common.filters.clear')}
                    variant="outline"
                    onPress={onClearFilters}
                  />
                ) : (
                  emptyAction
                )
              }
            />
          ) : (
            <EmptyState
              icon={emptyIcon ?? SearchX}
              title={emptyTitle}
              description={emptyDescription}
              action={emptyAction}
            />
          )
        }
        ListFooterComponent={
          isFetchingNextPage ? (
            <View className="items-center py-6">
              <ActivityIndicator color={colors.primary} />
            </View>
          ) : (
            footer ?? null
          )
        }
      />

      {/* Uzun ro'yxatda boshiga qaytish — web'dagi «1-sahifa» o'rnida.
          FAB bilan urishmasin uchun chap tomonda. */}
      {showTop ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('mobile.list.backToTop')}
          onPress={() => listRef.current?.scrollToOffset({ offset: 0, animated: true })}
          style={{ bottom: insets.bottom + 20 }}
          className="absolute left-4 flex-row items-center gap-1.5 rounded-full border border-border bg-card px-3.5 py-2.5 active:opacity-80"
        >
          <ArrowUp size={15} color={colors.foreground} />
          <Text variant="label">{t('mobile.list.backToTop')}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}
