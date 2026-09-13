import { Phone, Trash2, UserCog } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Linking, View } from 'react-native';
import type { UserItem } from '@/modules/users';
import {
  CREATABLE_ROLES,
  formatPresenceLabel,
  useCreateUser,
  useDeleteUser,
  useToggleUserActive,
  useUpdateUser,
} from '@/modules/users';
import { queryKeys } from '~/api';
import {
  Avatar,
  Badge,
  Button,
  Card,
  ConfirmSheet,
  Fab,
  FilterBar,
  InfiniteList,
  NumberField,
  PasswordField,
  PhoneField,
  ScreenHeader,
  SearchField,
  Select,
  Sheet,
  StatRow,
  Switch,
  Text,
  TextField,
} from '~/components/ui';
import { useLabels, useFormatDate, useTranslation } from '~/i18n';
import { formatMoney } from '~/lib/format';
import { useInfiniteList } from '~/lib/use-infinite-list';
import { useListFilters } from '~/lib/use-list-filters';

interface UserFilters extends Record<string, string> {
  role: string;
  isActive: string;
}

const USER_DEFAULTS: UserFilters = { role: '', isActive: '' };

/** Xodimlar — rol, oylik va faollik (faqat rahbar). */
export default function UsersScreen() {
  const { t } = useTranslation();
  const labels = useLabels();
  const [editing, setEditing] = useState<UserItem | null>(null);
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
            <UserCard user={user} onEdit={() => setEditing(user)} />
          )}
          hasFab
          emptyIcon={UserCog}
          emptyTitle={t('users.empty.title')}
          hasActiveFilters={filters.hasActiveFilters}
          onClearFilters={filters.clearAll}
        />
      </View>

      <UserSheet
        user={editing}
        visible={createOpen || editing !== null}
        onClose={() => {
          setCreateOpen(false);
          setEditing(null);
        }}
      />

      <Fab
        accessibilityLabel={t('users.actions.new')}
        onPress={() => setCreateOpen(true)}
      />
    </>
  );
}

function UserCard({ user, onEdit }: { user: UserItem; onEdit: () => void }) {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const labels = useLabels();
  const toggle = useToggleUserActive();
  const [confirm, setConfirm] = useState(false);

  return (
    <>
      <Card onPress={onEdit}>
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
          <Badge
            label={
              user.isActive
                ? t('users.accountStatus.open')
                : t('users.accountStatus.blocked')
            }
            tone={user.isActive ? 'success' : 'neutral'}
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
            tone={user.isOnline ? 'success' : 'neutral'}
          />
          {user.telephonyExtension ? (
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

        <View className="flex-row items-center justify-between">
          <Button
            label={t('common.actions.call')}
            icon={Phone}
            variant="outline"
            size="sm"
            onPress={() => void Linking.openURL(`tel:${user.phone}`)}
          />
          <Switch
            value={user.isActive}
            onValueChange={() => setConfirm(true)}
          />
        </View>
      </Card>

      <ConfirmSheet
        visible={confirm}
        onClose={() => setConfirm(false)}
        title={
          user.isActive
            ? t('users.block.blockTitle')
            : t('users.block.activateTitle')
        }
        description={
          user.isActive
            ? t('users.block.blockDescription', { name: user.fullName })
            : t('users.block.activateDescription', { name: user.fullName })
        }
        destructive={user.isActive}
        loading={toggle.isPending}
        onConfirm={() =>
          toggle.mutate(
            { id: user.id, isActive: !user.isActive },
            { onSuccess: () => setConfirm(false) },
          )
        }
      />
    </>
  );
}

function UserSheet({
  user,
  visible,
  onClose,
}: {
  user: UserItem | null;
  visible: boolean;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const labels = useLabels();
  const create = useCreateUser();
  const update = useUpdateUser(user?.id ?? '');
  const remove = useDeleteUser();

  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState('washer');
  const [monthlySalary, setMonthlySalary] = useState('');
  const [extension, setExtension] = useState('');
  const [isActive, setIsActive] = useState(true);
  const [confirmDelete, setConfirmDelete] = useState(false);

  // Varaq ekrandan o'chmaydi — bir xil komponent qayta ishlatiladi.
  // Shuning uchun maydonlar har ochilishda qaytadan to'ldiriladi, aks
  // holda ikkinchi xodimni ochganda birinchisining ma'lumoti turib qoladi.
  useEffect(() => {
    if (!visible) return;
    setFullName(user?.fullName ?? '');
    setPhone(user?.phone ?? '');
    setPassword('');
    setRole(user?.role ?? 'washer');
    setMonthlySalary(user?.monthlySalary ?? '');
    setExtension(user?.telephonyExtension ?? '');
    setIsActive(user?.isActive ?? true);
  }, [visible, user]);

  return (
    <>
      <Sheet
        visible={visible}
        onClose={onClose}
        title={user ? t('users.edit.title') : t('users.actions.new')}
        subtitle={
          user ? t('users.edit.description') : t('users.createDialog.description')
        }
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
        {/* Tahrirlashda ham parol maydoni bor: xodim parolini unutsa, uni
            faqat rahbar tiklaydi. Bo'sh qoldirilsa parol o'zgarmaydi. */}
        <PasswordField
          label={t('common.fields.password')}
          value={password}
          onChangeText={setPassword}
          hint={
            user
              ? t('users.edit.passwordHint')
              : t('common.validation.passwordMinLength')
          }
          required={!user}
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
        {user ? (
          <Select
            label={t('users.accountStatus.column')}
            value={isActive ? 'true' : 'false'}
            onChange={(value) => setIsActive(value === 'true')}
            options={[
              { value: 'true', label: t('users.accountStatus.open') },
              { value: 'false', label: t('users.accountStatus.blocked') },
            ]}
          />
        ) : null}
        <NumberField
          label={t('users.fields.monthlySalary')}
          value={monthlySalary}
          onChangeValue={setMonthlySalary}
          hint={t('users.fields.monthlySalaryHint')}
        />
        {/* Ichki raqam faqat tahrirlashda — yaratish shakli web'da ham
            uni so'ramaydi (telefoniya keyin sozlanadi). */}
        {user ? (
          <TextField
            label={t('users.fields.telephonyExtension')}
            placeholder="101"
            value={extension}
            onChangeText={setExtension}
            hint={t('users.fields.telephonyExtensionHint')}
            keyboardType="number-pad"
          />
        ) : null}

        <Button
          label={t('common.actions.save')}
          size="lg"
          fullWidth
          haptic="success"
          loading={create.isPending || update.isPending}
          disabled={
            !fullName.trim() ||
            phone.length !== 13 ||
            (!user && password.length < 6) ||
            (Boolean(user) && password.length > 0 && password.length < 6)
          }
          onPress={() => {
            const base = {
              fullName: fullName.trim(),
              phone,
              role: role as (typeof CREATABLE_ROLES)[number]['value'],
              monthlySalary: monthlySalary || '0',
            };
            if (user) {
              update.mutate(
                {
                  ...base,
                  password,
                  isActive: isActive ? 'true' : 'false',
                  telephonyExtension: extension.trim(),
                },
                { onSuccess: onClose },
              );
            } else {
              create.mutate({ ...base, password }, { onSuccess: onClose });
            }
          }}
        />

        {user ? (
          <Button
            label={t('users.delete.title')}
            icon={Trash2}
            variant="ghost"
            fullWidth
            onPress={() => setConfirmDelete(true)}
          />
        ) : null}
      </Sheet>

      <ConfirmSheet
        visible={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        title={t('users.delete.title')}
        description={t('users.delete.description', {
          name: user?.fullName ?? '',
        })}
        destructive
        loading={remove.isPending}
        onConfirm={() =>
          user &&
          remove.mutate(user.id, {
            onSuccess: () => {
              setConfirmDelete(false);
              onClose();
            },
          })
        }
      />
    </>
  );
}
