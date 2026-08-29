import { useRouter } from 'expo-router';
import { Phone, ShoppingBag, Users } from 'lucide-react-native';
import { useState } from 'react';
import { Linking, View } from 'react-native';
import type { Customer } from '@/modules/customers';
import {
  CUSTOMER_SEGMENTS,
  CUSTOMER_SOURCES,
  useCreateCustomer,
} from '@/modules/customers';
import { queryKeys } from '~/api';
import {
  Avatar,
  Badge,
  Button,
  Card,
  Fab,
  FilterBar,
  FilterChips,
  InfiniteList,
  PhoneField,
  ScreenHeader,
  SearchField,
  Select,
  Sheet,
  StatRow,
  Text,
  TextField,
} from '~/components/ui';
import { useTranslation } from '~/i18n';
import { formatMoney } from '~/lib/format';
import { canManageCustomers } from '~/lib/role-access';
import { useInfiniteList } from '~/lib/use-infinite-list';
import { useListFilters } from '~/lib/use-list-filters';
import { useCurrentRole } from '~/stores/auth-store';

interface CustomerFilters extends Record<string, string> {
  segment: string;
  source: string;
  hasDebt: string;
}

const CUSTOMER_DEFAULTS: CustomerFilters = {
  segment: '',
  source: '',
  hasDebt: '',
};

/** Mijozlar bazasi — qidiruv, segment filtri va tez qo'ng'iroq. */
export default function CustomersScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const role = useCurrentRole();
  const [createOpen, setCreateOpen] = useState(false);
  const filters = useListFilters<CustomerFilters>(CUSTOMER_DEFAULTS, {
    withDateRange: true,
    sort: { defaultSortBy: 'createdAt', defaultSortOrder: 'desc' },
  });

  const list = useInfiniteList<Customer>(
    queryKeys.customers.all,
    '/customers',
    { params: filters.params },
  );

  return (
    <>
      <ScreenHeader
        title={t('customers.title')}
        subtitle={t('customers.description')}
      />

      <View className="gap-3 bg-background px-4 pb-2 pt-3">
        <SearchField
          value={filters.search}
          onChangeText={filters.setSearch}
          placeholder={t('customers.searchPlaceholder')}
        />
        <FilterBar
          dateRange={filters.dateRange}
          onDateRangeChange={filters.setDateRange}
          dateLabel={t('common.dateFilter.byRegistered')}
          groups={[
            {
              key: 'hasDebt',
              label: t('customers.filters.debt'),
              value: filters.filters.hasDebt,
              options: [
                { value: '', label: t('common.dateFilter.all') },
                { value: 'true', label: t('customers.filters.withDebt') },
              ],
            },
            {
              key: 'source',
              label: t('customers.filters.source'),
              value: filters.filters.source,
              options: [
                { value: '', label: t('common.dateFilter.all') },
                ...CUSTOMER_SOURCES.map((value) => ({
                  value,
                  label: t(`customerSource.${value}`),
                })),
              ],
            },
          ]}
          onGroupChange={(key, value) =>
            filters.setFilter(key as keyof CustomerFilters, value)
          }
          sort={
            filters.sort
              ? {
                  sortBy: filters.sort.sortBy,
                  sortOrder: filters.sort.sortOrder,
                  onChange: filters.sort.setSort,
                  options: [
                    { value: 'createdAt', label: t('common.fields.createdAt') },
                    { value: 'fullName', label: t('common.fields.fullName') },
                    { value: 'phoneNumber', label: t('common.fields.phone') },
                    { value: 'segment', label: t('customers.fields.segment') },
                    { value: 'source', label: t('customers.fields.source') },
                    { value: 'debtBalance', label: t('customers.fields.debt') },
                  ],
                }
              : undefined
          }
          onClear={filters.clearAll}
          hasActive={filters.hasActiveFilters}
        />
        <FilterChips
          value={filters.filters.segment}
          onChange={(value) => filters.setFilter('segment', value)}
          options={[
            { value: '', label: t('common.dateFilter.all') },
            ...CUSTOMER_SEGMENTS.map((value) => ({
              value,
              label: t(`customerSegment.${value}`),
            })),
          ]}
        />
      </View>

      <View className="flex-1 bg-background">
        <InfiniteList<Customer>
          items={list.items}
          total={list.total}
          isLoading={list.isLoading}
          isRefetching={list.isRefetching}
          isFetchingNextPage={list.isFetchingNextPage}
          error={list.error}
          onEndReached={list.loadMore}
          onRefresh={() => void list.refetch()}
          keyExtractor={(customer) => customer.id}
          renderItem={(customer) => <CustomerCard customer={customer} />}
          groupByDate={
            filters.sort?.sortBy === 'createdAt'
              ? (customer) => customer.createdAt
              : undefined
          }
          /* Qo'ng'iroq kartada bor — surish kartada YO'Q amalni beradi. */
          swipeActions={(customer) => [
            {
              label: t('nav.newOrder'),
              icon: ShoppingBag,
              onPress: () =>
                router.push(`/orders/new?phone=${customer.phoneNumber}`),
            },
          ]}
          hasFab={canManageCustomers(role)}
          emptyIcon={Users}
          emptyTitle={t('customers.empty.title')}
          hasActiveFilters={filters.hasActiveFilters}
          onClearFilters={filters.clearAll}
        />
      </View>

      <CreateCustomerSheet
        visible={createOpen}
        onClose={() => setCreateOpen(false)}
      />

      {canManageCustomers(role) ? (
        <Fab
          accessibilityLabel={t('customers.createDialog.description')}
          onPress={() => setCreateOpen(true)}
        />
      ) : null}
    </>
  );
}

function CustomerCard({ customer }: { customer: Customer }) {
  const { t } = useTranslation();
  const router = useRouter();
  const debt = Number(customer.debtBalance || 0);

  return (
    <Card onPress={() => router.push(`/customers/${customer.id}`)}>
      <View className="flex-row items-center gap-3">
        <Avatar name={customer.fullName} size={44} />
        <View className="flex-1 gap-1">
          <Text variant="subheading" numberOfLines={1}>
            {customer.fullName}
          </Text>
          <Text variant="caption" tone="muted">
            {customer.phoneNumber}
          </Text>
        </View>
        <View className="items-end gap-1">
          {debt > 0 ? (
            <Badge label={formatMoney(debt)} tone="destructive" />
          ) : null}
          <Badge label={t(`customerSegment.${customer.segment}`)} />
        </View>
      </View>

      {customer.address ? (
        <StatRow
          label={t('common.fields.address')}
          value={customer.address}
        />
      ) : null}

      <Button
        label={t('common.actions.call')}
        icon={Phone}
        variant="outline"
        size="sm"
        onPress={() => void Linking.openURL(`tel:${customer.phoneNumber}`)}
      />
    </Card>
  );
}

function CreateCustomerSheet({
  visible,
  onClose,
}: {
  visible: boolean;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const create = useCreateCustomer();

  const [fullName, setFullName] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [address, setAddress] = useState('');
  const [segment, setSegment] = useState<string>('narx');
  const [source, setSource] = useState<string>('instagram');

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={t('customers.createDialog.description')}
      scrollable
    >
      <TextField
        label={t('common.fields.fullNameLong')}
        value={fullName}
        onChangeText={setFullName}
        required
      />
      <PhoneField
        label={t('common.fields.phone')}
        value={phoneNumber}
        onChangeValue={setPhoneNumber}
        required
      />
      <TextField
        label={t('common.fields.address')}
        value={address}
        onChangeText={setAddress}
        multiline
      />
      <Select
        label={t('customers.fields.segment')}
        value={segment}
        onChange={setSegment}
        options={CUSTOMER_SEGMENTS.map((value) => ({
          value,
          label: t(`customerSegment.${value}`),
        }))}
      />
      <Select
        label={t('customers.fields.source')}
        value={source}
        onChange={setSource}
        options={['instagram', 'telegram', 'referral', 'manual'].map(
          (value) => ({
            value,
            label: t(`customerSource.${value}`),
          }),
        )}
      />

      <Button
        label={t('common.actions.create')}
        size="lg"
        fullWidth
        haptic="success"
        loading={create.isPending}
        disabled={!fullName.trim() || phoneNumber.length !== 13}
        onPress={() =>
          create.mutate(
            {
              fullName: fullName.trim(),
              phoneNumber,
              phoneNumber2: '',
              address: address.trim(),
              segment: segment as 'narx',
              source: source as 'instagram',
              sourceNote: '',
            },
            {
              onSuccess: () => {
                setFullName('');
                setPhoneNumber('');
                setAddress('');
                onClose();
              },
            },
          )
        }
      />
    </Sheet>
  );
}
