import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { Plus, UserCog } from 'lucide-react';
import { queryKeys } from '@/api';
import { useAuthStore } from '@/stores/auth-store';
import {
  createUserSchema,
  useCreateUser,
  type CreateUserFormData,
  type UserItem,
} from '@/modules/users';
import { FormDialog, FormInput, FormSelect } from '@/components/forms';
import {
  PageHeader,
  PaginatedListView,
  ListToolbar,
  SortableTableHead,
  UserAvatar,
  PresenceDot,
  TableIndexHead,
  TableIndexCell,
  DateRangeFilter,
  TelegramLinkCell,
} from '@/components/common';
import { useListFilters } from '@/hooks/useListFilters';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { useTranslation, useFormatDate } from '@/i18n';
import { useLabels } from '@/i18n/useLabels';
import { formatPhoneOrDash } from '@/lib/phone';
import { roleToneClass } from '@/lib/role-tone';
import { cn } from '@/lib/utils';
import { formatPresenceLabel } from '@/modules/users';

export function UsersPage() {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const { roles, creatableRoleOptions, roleFilterOptions } = useLabels();
  const navigate = useNavigate();
  const currentUser = useAuthStore((s) => s.user);
  const isAdmin = currentUser?.role === 'company_admin';
  const [modalOpen, setModalOpen] = useState(false);
  const { search, setSearch, filters, setFilter, setFilters, clearAll, hasActiveFilters, params, sortBy, sortOrder, toggleSort } =
    useListFilters(
      { role: '', isActive: '', period: '', dateFrom: '', dateTo: '' },
      300,
      { defaultSortBy: 'createdAt', defaultSortOrder: 'desc' },
    );

  const dateRangeValue = { period: filters.period, dateFrom: filters.dateFrom, dateTo: filters.dateTo };

  const createUser = useCreateUser();

  const form = useForm<CreateUserFormData>({
    resolver: zodResolver(createUserSchema),
    defaultValues: {
      fullName: '',
      phone: '',
      password: '',
      role: 'operator',
    },
  });

  const statusOptions = [
    { value: 'true', label: t('users.accountStatus.open') },
    { value: 'false', label: t('users.accountStatus.blocked') },
  ];

  const handleCreate = async (data: CreateUserFormData) => {
    const created = await createUser.mutateAsync(data);
    setModalOpen(false);
    form.reset();
    navigate(`/users/${created.id}`);
  };

  return (
    <div className="space-y-6">
      <PageHeader
        title={t('users.title')}
        description={t('users.description')}
        icon={UserCog}
        action={
          isAdmin ? (
            <Button onClick={() => setModalOpen(true)}>
              <Plus size={16} />
              {t('users.actions.new')}
            </Button>
          ) : undefined
        }
      />

      <ListToolbar
        search={search}
        onSearchChange={setSearch}
        searchPlaceholder={t('users.searchPlaceholder')}
        dateFilter={<DateRangeFilter value={dateRangeValue} onChange={setFilters} label={t('common.dateFilter.byRegistered')} />}
        filters={[
          {
            key: 'role',
            label: t('users.filters.role'),
            value: filters.role,
            options: roleFilterOptions,
            onChange: (value) => setFilter('role', value),
          },
          {
            key: 'isActive',
            label: t('users.filters.status'),
            value: filters.isActive,
            options: statusOptions,
            onChange: (value) => setFilter('isActive', value),
          },
        ]}
        onClear={clearAll}
        showClear={hasActiveFilters}
      />

      <PaginatedListView<UserItem>
        queryKey={queryKeys.users.all}
        url="/users"
        params={params}
        emptyTitle={t('users.empty.title')}
        hasActiveFilters={hasActiveFilters}
        onClearFilters={clearAll}
        refetchInterval={30_000}
      >
        {(users, { rowOffset }) => (
          <Table>
            <TableHeader>
              <TableRow>
                <TableIndexHead />
                <SortableTableHead
                  label={t('common.fields.fullName')}
                  column="fullName"
                  sortBy={sortBy!}
                  sortOrder={sortOrder!}
                  onSort={toggleSort!}
                />
                <SortableTableHead
                  label={t('common.fields.phone')}
                  column="phone"
                  sortBy={sortBy!}
                  sortOrder={sortOrder!}
                  onSort={toggleSort!}
                />
                <SortableTableHead
                  label={t('common.fields.role')}
                  column="role"
                  sortBy={sortBy!}
                  sortOrder={sortOrder!}
                  onSort={toggleSort!}
                />
                <TableHead>{t('users.presence.column')}</TableHead>
                <SortableTableHead
                  label={t('users.accountStatus.column')}
                  column="isActive"
                  sortBy={sortBy!}
                  sortOrder={sortOrder!}
                  onSort={toggleSort!}
                />
                <TableHead>{t('common.fields.telegram')}</TableHead>
                <SortableTableHead
                  label={t('common.fields.createdAt')}
                  column="createdAt"
                  sortBy={sortBy!}
                  sortOrder={sortOrder!}
                  onSort={toggleSort!}
                />
              </TableRow>
            </TableHeader>
            <TableBody>
              {users.map((u, index) => (
                <TableRow
                  key={u.id}
                  className="cursor-pointer"
                  onClick={() => navigate(`/users/${u.id}`)}
                >
                  <TableIndexCell index={index} rowOffset={rowOffset} />
                  <TableCell>
                    <div className="flex items-center gap-3">
                      <div className="relative shrink-0">
                        <UserAvatar
                          avatarUrl={u.avatarUrl}
                          fullName={u.fullName}
                          className="size-10"
                          fallbackClassName="bg-primary/10 text-sm font-semibold text-primary"
                          previewable
                          previewLabel={t('common.actions.viewImage')}
                        />
                        <PresenceDot online={u.isOnline} />
                      </div>
                      <Link
                        to={`/users/${u.id}`}
                        className="font-medium hover:underline"
                        onClick={(e) => e.stopPropagation()}
                      >
                        {u.fullName}
                      </Link>
                    </div>
                  </TableCell>
                  <TableCell className="whitespace-nowrap tabular-nums">
                    {formatPhoneOrDash(u.phone)}
                  </TableCell>
                  <TableCell className="whitespace-nowrap">
                    <span
                      className={cn(
                        'inline-flex w-max shrink-0 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium',
                        roleToneClass(u.role),
                      )}
                    >
                      {roles[u.role] ?? u.role}
                    </span>
                  </TableCell>
                  <TableCell className="whitespace-nowrap">
                    <div className="flex flex-col items-start gap-0.5">
                      <Badge
                        variant={u.isOnline ? 'success' : 'muted'}
                        className="shrink-0"
                      >
                        {u.isOnline
                          ? t('users.presence.online')
                          : t('users.presence.offline')}
                      </Badge>
                      {!u.isOnline && (
                        <span className="text-xs text-muted-foreground">
                          {formatPresenceLabel(u, t, formatDateTime)}
                        </span>
                      )}
                    </div>
                  </TableCell>
                  <TableCell>
                    <Badge variant={u.isActive ? 'success' : 'danger'}>
                      {u.isActive
                        ? t('users.accountStatus.open')
                        : t('users.accountStatus.blocked')}
                    </Badge>
                  </TableCell>
                  <TableCell className="whitespace-nowrap">
                    <TelegramLinkCell
                      linked={Boolean(u.telegramChatId)}
                      username={u.telegramUsername}
                    />
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-sm text-muted-foreground">
                    {formatDateTime(u.createdAt)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </PaginatedListView>

      <FormDialog
        open={modalOpen}
        onOpenChange={setModalOpen}
        title={t('users.actions.new')}
        description={t('users.createDialog.description')}
        form={form}
        onSubmit={handleCreate}
        isSubmitting={createUser.isPending}
      >
        <FormInput<CreateUserFormData>
          name="fullName"
          label={t('common.fields.fullNameLong')}
        />
        <FormInput<CreateUserFormData>
          name="phone"
          label={t('common.fields.phone')}
          phone
        />
        <FormInput<CreateUserFormData>
          name="password"
          label={t('common.fields.password')}
          type="password"
          hint={t('common.validation.passwordMinLength')}
        />
        <FormSelect<CreateUserFormData>
          name="role"
          label={t('common.fields.role')}
          options={creatableRoleOptions}
        />
      </FormDialog>
    </div>
  );
}
