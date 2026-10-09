import { Phone, UserCog } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Linking, View } from 'react-native';
import { useRouter, type Href } from 'expo-router';
import type { UserItem } from '@/modules/users';
import {
  CREATABLE_ROLES,
  formatPresenceLabel,
  hasNeverSignedIn,
  useCreateUser,
} from '@/modules/users';
import { useTelephonyEnabled } from '@/modules/companies/hooks/useCompanyBranding';
import { queryKeys } from '~/api';
import {
  Avatar,
  Badge,
  Button,
  Card,
  DateField,
  Fab,
  FilterBar,
  InfiniteList,
  PasswordField,
  PhoneField,
  ScreenHeader,
  SearchField,
  Select,
  Sheet,
  StatRow,
  Text,
  TextField,
} from '~/components/ui';
import { useLabels, useFormatDate, useTranslation } from '~/i18n';
import { formatMoney } from '~/lib/format';
import { pickedDayKey } from '~/lib/format-date';
import { useInfiniteList } from '~/lib/use-infinite-list';
import { useListFilters } from '~/lib/use-list-filters';

interface UserFilters extends Record<string, string> {
  role: string;
  isActive: string;
}

const USER_DEFAULTS: UserFilters = { role: '', isActive: '' };

/** Xodimlar ro'yxati — tafsilot `/users/[id]` da. */
export default function UsersScreen() {
  const { t } = useTranslation();
  const labels = useLabels();
  const router = useRouter();
  const [createOpen, setCreateOpen] = useState(false);
  const filters = useListFilters<UserFilters>(USER_DEFAULTS, {
    withDateRange: true,
    sort: { defaultSortBy: 'createdAt', defaultSortOrder: 'desc' },
  });

  const list = useInfiniteList<UserItem>(queryKeys.users.all, '/users', {
    params: filters.params,
  });

  return (
    <>
      <ScreenHeader
        title={t('users.title')}
        subtitle={t('users.description')}
      />

      <View className="gap-2.5 bg-background px-4 pb-2 pt-3">
        <SearchField
          value={filters.search}
          onChangeText={filters.setSearch}
          placeholder={t('users.searchPlaceholder')}
        />
        <FilterBar
          dateRange={filters.dateRange}
          onDateRangeChange={filters.setDateRange}
          groups={[
            {
              key: 'role',
              label: t('common.fields.role'),
              value: filters.filters.role,
              options: [
                { value: '', label: t('common.dateFilter.all') },
                ...labels.creatableRoles,
              ],
            },
            {
              key: 'isActive',
              label: t('users.accountStatus.column'),
              value: filters.filters.isActive,
              options: [
                { value: '', label: t('common.dateFilter.all') },
                { value: 'true', label: t('users.accountStatus.open') },
                { value: 'false', label: t('users.accountStatus.blocked') },
              ],
            },
          ]}
          onGroupChange={(key, value) =>
            filters.setFilter(key as keyof UserFilters, value)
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
                    { value: 'phone', label: t('common.fields.phone') },
                    { value: 'role', label: t('common.fields.role') },
                    { value: 'isActive', label: t('users.accountStatus.column') },
                  ],
                }
              : undefined
          }
          onClear={filters.clearAll}
          hasActive={filters.hasActiveFilters}
        />
      </View>

      <View className="flex-1 bg-background">
        <InfiniteList<UserItem>
          items={list.items}
          total={list.total}
          isLoading={list.isLoading}
          isRefetching={list.isRefetching}
          isFetchingNextPage={list.isFetchingNextPage}
          error={list.error}
          onEndReached={list.loadMore}
          onRefresh={() => void list.refetch()}
          keyExtractor={(user) => user.id}
          renderItem={(user) => (
            <UserCard
              user={user}
              onOpen={() => router.push(`/users/${user.id}` as Href)}
            />
          )}
          hasFab
          emptyIcon={UserCog}
          emptyTitle={t('users.empty.title')}
          hasActiveFilters={filters.hasActiveFilters}
          onClearFilters={filters.clearAll}
        />
      </View>

      <CreateUserSheet
        visible={createOpen}
        onClose={() => setCreateOpen(false)}
        onCreated={(id) => {
          setCreateOpen(false);
          router.push(`/users/${id}` as Href);
        }}
      />

      <Fab
        accessibilityLabel={t('users.actions.new')}
        onPress={() => setCreateOpen(true)}
      />
    </>
  );
}

function UserCard({
  user,
  onOpen,
}: {
  user: UserItem;
  onOpen: () => void;
}) {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const labels = useLabels();
  const telephonyEnabled = useTelephonyEnabled();

  return (
    <Card onPress={onOpen}>
      <View className="flex-row items-center gap-3">
        <View className="relative">
          <Avatar name={user.fullName} url={user.avatarUrl} size={44} />
          <View
            className={`absolute bottom-0.5 right-0.5 size-2.5 rounded-full border-2 border-card ${
              user.isOnline ? 'bg-success' : 'bg-muted-foreground/40'
            }`}
          />
        </View>
        <View className="flex-1 gap-1">
          <Text variant="subheading" numberOfLines={1}>
            {user.fullName}
          </Text>
          <Text variant="caption" tone="muted">
            {user.phone}
          </Text>
        </View>
        {/* Ishdan ketgani bloklanganidan ALOHIDA (web bilan bir xil). */}
        <Badge
          label={
            user.leftOn
              ? t('users.employment.leftBadge')
              : user.isActive
                ? t('users.accountStatus.open')
                : t('users.accountStatus.blocked')
          }
          tone={user.isActive && !user.leftOn ? 'success' : 'neutral'}
        />
      </View>

      <View className="flex-row flex-wrap items-center gap-2">
        <Badge label={labels.roles[user.role] ?? user.role} tone="primary" />
        <Badge
          label={
            user.isOnline
              ? t('users.presence.online')
              : formatPresenceLabel(user, t, formatDateTime)
          }
          tone={
            user.isOnline
              ? 'success'
              : hasNeverSignedIn(user)
                ? 'warning'
                : 'neutral'
          }
        />
        {telephonyEnabled && user.telephonyExtension ? (
          <Badge
            label={`${t('users.fields.telephonyExtension')}: ${user.telephonyExtension}`}
          />
        ) : null}
      </View>

      {Number(user.monthlySalary) > 0 ? (
        <StatRow
          label={t('users.fields.monthlySalary')}
          value={formatMoney(user.monthlySalary)}
        />
      ) : null}

      <Button
        label={t('common.actions.call')}
        icon={Phone}
        variant="outline"
        size="sm"
        onPress={() => void Linking.openURL(`tel:${user.phone}`)}
      />
    </Card>
  );
}

function CreateUserSheet({
  visible,
  onClose,
  onCreated,
}: {
  visible: boolean;
  onClose: () => void;
  onCreated: (id: string) => void;
}) {
  const { t } = useTranslation();
  const labels = useLabels();
  const create = useCreateUser();

  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState('washer');
  // Ishga kirgan kun — asosiy maosh shu kundan (tizimga kiritilgan kundan emas).
  const [startedOn, setStartedOn] = useState(new Date());

  useEffect(() => {
    if (!visible) return;
    setFullName('');
    setPhone('');
    setPassword('');
    setRole('washer');
    setStartedOn(new Date());
  }, [visible]);

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={t('users.actions.new')}
      subtitle={t('users.createDialog.description')}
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
        value={phone}
        onChangeValue={setPhone}
        required
      />
      <PasswordField
        label={t('common.fields.password')}
        value={password}
        onChangeText={setPassword}
        hint={t('common.validation.passwordMinLength')}
        required
      />
      <Select
        label={t('common.fields.role')}
        value={role}
        onChange={setRole}
        options={CREATABLE_ROLES.map((option) => ({
          value: option.value,
          label: labels.roles[option.value] ?? option.label,
        }))}
      />
      <DateField
        label={t('users.employment.startedOn')}
        hint={t('users.employment.startedOnHint')}
        value={startedOn}
        onChange={setStartedOn}
      />

      <Button
        label={t('common.actions.save')}
        size="lg"
        fullWidth
        haptic="success"
        loading={create.isPending}
        disabled={
          !fullName.trim() || phone.length !== 13 || password.length < 6
        }
        onPress={() => {
          create.mutate(
            {
              fullName: fullName.trim(),
              phone,
              password,
              role: role as (typeof CREATABLE_ROLES)[number]['value'],
              startedOn: pickedDayKey(startedOn),
            },
            {
              onSuccess: (created) => onCreated(created.id),
            },
          );
        }}
      />
    </Sheet>
  );
}
