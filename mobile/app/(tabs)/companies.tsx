import { useLocalSearchParams, useRouter } from 'expo-router';
import { Building2, Phone, UserX } from 'lucide-react-native';
import { useEffect, useRef, useState } from 'react';
import { Linking, View } from 'react-native';
import type { Company } from '@/modules/companies';
import { queryKeys } from '~/api';
import { AppTopBar } from '~/components/app/AppTopBar';
import {
  Avatar,
  Badge,
  Button,
  Card,
  Fab,
  FilterBar,
  FilterChips,
  InfiniteList,
  SearchField,
  StatRow,
  Text,
} from '~/components/ui';
import { CreateCompanySheet } from '~/features/companies/CompanyAdminSheets';
import { useFormatDate, useLabels, useTranslation } from '~/i18n';
import { formatMoney } from '~/lib/format';
import { useInfiniteList } from '~/lib/use-infinite-list';
import { useListFilters } from '~/lib/use-list-filters';

interface CompanyFilters extends Record<string, string> {
  subscriptionStatus: string;
  expiry: string;
  admin: string;
  archived: string;
}

/**
 * Arxiv ko'rinishi standart holda «barchasi» — mobil ro'yxatda arxivlangan
 * korxona ham topilishi kerak (super admin uni tiklaydi).
 */
const COMPANY_DEFAULTS: CompanyFilters = {
  subscriptionStatus: '',
  expiry: '',
  admin: '',
  archived: 'all',
};

/** Platforma mijozlari — faqat super admin uchun. */
export default function CompaniesScreen() {
  const { t } = useTranslation();
  const labels = useLabels();
  const [createOpen, setCreateOpen] = useState(false);
  const filters = useListFilters<CompanyFilters>(COMPANY_DEFAULTS, {
    withDateRange: true,
    sort: { defaultSortBy: 'createdAt', defaultSortOrder: 'desc' },
  });

  // Dashboard e'tibor qatorlari `/companies?admin=none` kabi deep link
  // yuboradi — filtr holati URL'da emas, shuning uchun query o'qiladi.
  // Tozalashdan keyin qayta qo'yilmasin (faqat route kaliti o'zgaganda).
  const routeParams = useLocalSearchParams<{
    admin?: string;
    expiry?: string;
    subscriptionStatus?: string;
  }>();
  const routeKey = [
    routeParams.admin ?? '',
    routeParams.expiry ?? '',
    routeParams.subscriptionStatus ?? '',
  ].join('|');
  const lastRouteKey = useRef('');
  const setFilters = filters.setFilters;
  useEffect(() => {
    if (!routeKey || routeKey === '||' || routeKey === lastRouteKey.current) {
      return;
    }
    lastRouteKey.current = routeKey;
    const patch: Partial<CompanyFilters> = {};
    if (typeof routeParams.admin === 'string' && routeParams.admin) {
      patch.admin = routeParams.admin;
    }
    if (typeof routeParams.expiry === 'string' && routeParams.expiry) {
      patch.expiry = routeParams.expiry;
    }
    if (
      typeof routeParams.subscriptionStatus === 'string' &&
      routeParams.subscriptionStatus
    ) {
      patch.subscriptionStatus = routeParams.subscriptionStatus;
    }
    if (Object.keys(patch).length > 0) setFilters(patch);
  }, [routeKey, routeParams, setFilters]);

  const list = useInfiniteList<Company>(queryKeys.companies.all, '/companies', {
    params: filters.params,
  });

  return (
    <>
      <AppTopBar
        title={t('nav.companies')}
      />

      <View className="gap-3 bg-background px-4 pb-2 pt-3">
        <SearchField
          value={filters.search}
          onChangeText={filters.setSearch}
        />
        <FilterBar
          dateRange={filters.dateRange}
          onDateRangeChange={filters.setDateRange}
          groups={[
            {
              key: 'expiry',
              label: t('companies.filters.expiry'),
              value: filters.filters.expiry,
              options: [
                { value: '', label: t('common.dateFilter.all') },
                {
                  value: 'expiring',
                  label: t('companies.filters.expiringSoon'),
                },
                { value: 'grace', label: t('companies.filters.grace') },
                { value: 'expired', label: t('companies.filters.expired') },
                { value: 'unlimited', label: t('companies.filters.unlimited') },
              ],
            },
            {
              key: 'admin',
              label: t('companies.filters.admin'),
              value: filters.filters.admin,
              options: [
                { value: '', label: t('common.dateFilter.all') },
                { value: 'none', label: t('companies.filters.noAdmin') },
              ],
            },
            {
              key: 'archived',
              label: t('companies.view.label'),
              value: filters.filters.archived,
              options: [
                { value: 'all', label: t('companies.view.all') },
                { value: 'hide', label: t('companies.view.active') },
                { value: 'only', label: t('companies.view.archived') },
                { value: 'cleanup', label: t('companies.view.cleanup') },
              ],
            },
          ]}
          onGroupChange={(key, value) =>
            filters.setFilter(
              key as keyof CompanyFilters,
              // Arxiv ko'rinishi bo'sh bo'lmasin — backend uni majburiy
              // ro'yxatdan tanlaydi.
              key === 'archived' && !value ? 'all' : value,
            )
          }
          sort={
            filters.sort
              ? {
                  sortBy: filters.sort.sortBy,
                  sortOrder: filters.sort.sortOrder,
                  onChange: filters.sort.setSort,
                  options: [
                    { value: 'createdAt', label: t('common.fields.createdAt') },
                    { value: 'name', label: t('common.fields.name') },
                    { value: 'phone', label: t('common.fields.phone') },
                    {
                      value: 'subscriptionStatus',
                      label: t('companies.filters.subscription'),
                    },
                    {
                      value: 'subscriptionExpiresAt',
                      label: t('companies.filters.expiry'),
                    },
                  ],
                }
              : undefined
          }
          onClear={filters.clearAll}
          hasActive={filters.hasActiveFilters}
        />
        <FilterChips
          value={filters.filters.subscriptionStatus}
          onChange={(value) =>
            filters.setFilter('subscriptionStatus', value)
          }
          options={[
            { value: '', label: t('common.dateFilter.all') },
            ...labels.subscriptionStatuses,
          ]}
        />
      </View>

      <View className="flex-1 bg-background">
        <InfiniteList<Company>
          items={list.items}
          total={list.total}
          isLoading={list.isLoading}
          isRefetching={list.isRefetching}
          isFetchingNextPage={list.isFetchingNextPage}
          error={list.error}
          onEndReached={list.loadMore}
          onRefresh={() => void list.refetch()}
          keyExtractor={(company) => company.id}
          renderItem={(company) => <CompanyCard company={company} />}
          hasFab
          emptyIcon={Building2}
          emptyTitle={t('companies.empty.title')}
          hasActiveFilters={filters.hasActiveFilters}
          onClearFilters={filters.clearAll}
        />
      </View>

      <CreateCompanySheet
        visible={createOpen}
        onClose={() => setCreateOpen(false)}
      />

      <Fab
        accessibilityLabel={t('companies.actions.new')}
        onPress={() => setCreateOpen(true)}
      />
    </>
  );
}

function CompanyCard({ company }: { company: Company }) {
  const { t } = useTranslation();
  const labels = useLabels();
  const router = useRouter();
  const { formatDate } = useFormatDate();

  const stateTone =
    company.state === 'active'
      ? 'success'
      : company.state === 'trial'
        ? 'info'
        : company.state === 'expiring_soon' || company.state === 'grace'
          ? 'warning'
          : 'destructive';

  return (
    <Card onPress={() => router.push(`/companies/${company.id}`)}>
      <View className="flex-row items-center gap-3">
        <Avatar name={company.name} url={company.logoUrl} size={44} />
        <View className="flex-1 gap-1">
          <Text variant="subheading" numberOfLines={1}>
            {company.name}
          </Text>
          <Badge
            label={labels.subscriptionState?.[company.state] ?? company.state}
            tone={stateTone}
          />
        </View>
      </View>

      <View className="mt-2">
        {company.subscriptionExpiresAt ? (
          <StatRow
            label={t('subscription.fields.expiresAt')}
            value={formatDate(company.subscriptionExpiresAt)}
          />
        ) : null}
        {company.monthlyFee ? (
          <StatRow
            label={t('subscription.fields.monthlyFee')}
            value={formatMoney(company.monthlyFee)}
          />
        ) : null}
        {company.usagePreview ? (
          <StatRow
            label={t('dashboard.stats.orders')}
            value={String(company.usagePreview.orders)}
          />
        ) : null}
      </View>

      {company.primaryAdmin ? (
        <Button
          label={company.primaryAdmin.phone}
          icon={Phone}
          variant="outline"
          size="sm"
          onPress={() =>
            void Linking.openURL(`tel:${company.primaryAdmin?.phone}`)
          }
        />
      ) : (
        <View className="flex-row items-center gap-2">
          <Badge
            label={t('dashboard.superAdmin.attention.noAdmin')}
            tone="destructive"
            icon={UserX}
          />
        </View>
      )}
    </Card>
  );
}
