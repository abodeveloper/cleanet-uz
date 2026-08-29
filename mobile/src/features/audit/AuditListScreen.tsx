import { ScrollText, type LucideIcon } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';
import {
  Badge,
  Card,
  FilterChips,
  InfiniteList,
  ScreenHeader,
  SearchField,
  StatRow,
  Text,
  type BadgeTone,
} from '~/components/ui';
import { useFormatDate, useLabels, useTranslation } from '~/i18n';
import { useThemeColors } from '~/theme/ThemeProvider';
import { useDebouncedValue } from '~/lib/use-debounced-value';
import { useInfiniteList, type ListParams } from '~/lib/use-infinite-list';

/** Jurnal satrining «nima o'zgardi» tafsiloti. */
export interface AuditDetailLine {
  key: string;
  icon?: LucideIcon;
  text: string;
  change?: { from: string; to: string };
}

/** Har xil jurnal satridan bir xil karta yasash uchun umumiy shakl. */
export interface AuditRowView {
  id: string;
  title: string;
  tone?: BadgeTone;
  badge?: string;
  actor?: string | null;
  actorRole?: string | null;
  note?: string | null;
  createdAt: string;
  /** Qo'shimcha qatorlar — «nimadan nimaga», summa, manzil va h.k. */
  details?: AuditDetailLine[];
  /** IP/qurilma — faqat admin jurnallarida. */
  meta?: string | null;
}

/**
 * Nazorat jurnallarining umumiy ekrani. Barcha jurnallar bir xil savolga
 * javob beradi — KIM, NIMA QILDI, QACHON — shuning uchun ko'rinish ham
 * bitta: har manba faqat `mapRow` bilan farq qiladi.
 */
export function AuditListScreen<T>({
  title,
  subtitle,
  url,
  queryKey,
  params,
  filters,
  filterKey = 'action',
  mapRow,
  searchable = true,
}: {
  title: string;
  subtitle?: string;
  url: string;
  queryKey: readonly unknown[];
  params?: ListParams;
  filters?: { value: string; label: string }[];
  /** Chip qaysi so'rov parametriga tushadi — jurnallar har xil filtrlanadi. */
  filterKey?: string;
  mapRow: (row: T) => AuditRowView;
  searchable?: boolean;
}) {
  const { t } = useTranslation();
  const labels = useLabels();
  const { formatDateTime } = useFormatDate();
  const colors = useThemeColors();

  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState('all');
  const debounced = useDebouncedValue(search, 400);

  const list = useInfiniteList<T>(queryKey, url, {
    params: {
      ...params,
      search: debounced || undefined,
      ...(filters && filter !== 'all' ? { [filterKey]: filter } : {}),
    },
  });

  const hasActiveFilters =
    Boolean(search.trim()) || (Boolean(filters) && filter !== 'all');
  const clearFilters = () => {
    setSearch('');
    setFilter('all');
  };

  return (
    <>
      <ScreenHeader title={title} subtitle={subtitle} />

      <View className="gap-3 bg-background px-4 pb-2 pt-3">
        {searchable ? (
          <SearchField value={search} onChangeText={setSearch} />
        ) : null}
        {filters ? (
          <FilterChips value={filter} onChange={setFilter} options={filters} />
        ) : null}
      </View>

      <View className="flex-1 bg-background">
        <InfiniteList<T>
          items={list.items}
          total={list.total}
          isLoading={list.isLoading}
          isRefetching={list.isRefetching}
          isFetchingNextPage={list.isFetchingNextPage}
          error={list.error}
          onEndReached={list.loadMore}
          onRefresh={() => void list.refetch()}
          keyExtractor={(row) => mapRow(row).id}
          groupByDate={(row) => mapRow(row).createdAt}
          renderItem={(row) => {
            const view = mapRow(row);
            return (
              <Card>
                <View className="flex-row items-start justify-between gap-3">
                  <View className="flex-1 gap-1">
                    <Text variant="bodyStrong">{view.title}</Text>
                    <Text variant="caption" tone="muted">
                      {formatDateTime(view.createdAt)}
                    </Text>
                  </View>
                  {view.badge ? (
                    <Badge label={view.badge} tone={view.tone ?? 'neutral'} />
                  ) : null}
                </View>

                {view.actor ? (
                  <StatRow
                    label={t('auditHub.domain.colActor')}
                    value={
                      view.actorRole
                        ? `${view.actor} (${labels.roles[view.actorRole] ?? view.actorRole})`
                        : view.actor
                    }
                  />
                ) : null}
                {view.note ? (
                  <StatRow
                    label={t('finance.audit.colNote')}
                    value={view.note}
                  />
                ) : null}

                {/* Tafsilot qatorlari: web'dagi jadval ustunlari mobilda
                    shu yerga tushadi — «nimadan nimaga» bir xil shaklda. */}
                {view.details?.length ? (
                  <View className="mt-2 gap-1.5 border-t border-divider pt-2">
                    {view.details.map((line) => (
                      <View
                        key={line.key}
                        className="flex-row items-start gap-2"
                      >
                        {line.icon ? (
                          <line.icon
                            size={14}
                            color={colors.mutedForeground}
                            style={{ marginTop: 3 }}
                          />
                        ) : null}
                        <View className="flex-1">
                          <Text variant="caption" tone="muted">
                            {line.text}
                          </Text>
                          {line.change ? (
                            <View className="flex-row flex-wrap items-center gap-1">
                              <Text
                                variant="caption"
                                tone="muted"
                                className="line-through"
                              >
                                {line.change.from}
                              </Text>
                              <Text variant="caption" tone="muted">
                                →
                              </Text>
                              <Text variant="caption">{line.change.to}</Text>
                            </View>
                          ) : null}
                        </View>
                      </View>
                    ))}
                  </View>
                ) : null}

                {view.meta ? (
                  <Text variant="caption" tone="muted" className="mt-2">
                    {view.meta}
                  </Text>
                ) : null}
              </Card>
            );
          }}
          emptyIcon={ScrollText}
          emptyTitle={t('auditHub.domain.empty')}
          hasActiveFilters={hasActiveFilters}
          onClearFilters={clearFilters}
        />
      </View>
    </>
  );
}
