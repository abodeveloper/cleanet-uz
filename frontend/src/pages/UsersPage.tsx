import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { useStaffFace } from '@/components/face-auth/useStaffFace';
import { Plus, UserCog, Eye, Trash2, Ban, CircleCheck, ScanFace } from 'lucide-react';
import { queryKeys } from '@/api';
import { todayIso } from '@/modules/payroll/open-period';
import { useAuthStore } from '@/stores/auth-store';
import {
  createUserSchema,
  useCreateUser,
  useDeleteUser,
  useToggleUserActive,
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
  ConfirmDialog,
  IconActionButton,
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
import { canManageUsers } from '@/lib/role-access';
import { cn } from '@/lib/utils';
import { formatPresenceLabel, hasNeverSignedIn } from '@/modules/users';
import { PayStructureBadge } from '@/components/payroll/PayStructureBadge';

export function UsersPage() {
  const { t } = useTranslation();
  const { formatDate, formatDateTime, formatDateAbsolute } = useFormatDate();
  const { roles, creatableRoleOptions, roleFilterOptions } = useLabels();
  const navigate = useNavigate();
  const currentUser = useAuthStore((s) => s.user);
  const isAdmin = canManageUsers(currentUser?.role);
  const [modalOpen, setModalOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<UserItem | null>(null);
  const [blockTarget, setBlockTarget] = useState<UserItem | null>(null);
  const { search, setSearch, filters, setFilter, setFilters, clearAll, hasActiveFilters, params, sortBy, sortOrder, toggleSort } =
    useListFilters(
      {
        role: '',
        isActive: '',
        payStructure: '',
        period: '',
        dateFrom: '',
        dateTo: '',
      },
      300,
      { defaultSortBy: 'createdAt', defaultSortOrder: 'desc' },
    );

  const dateRangeValue = { period: filters.period, dateFrom: filters.dateFrom, dateTo: filters.dateTo };

  const createUser = useCreateUser();
  const deleteUser = useDeleteUser();
  const toggleActive = useToggleUserActive();

  const form = useForm<CreateUserFormData>({
    resolver: zodResolver(createUserSchema),
    defaultValues: {
      fullName: '',
      phone: '',
      password: '',
      role: 'operator',
      startedOn: todayIso(),
    },
  });

  // «Yuz orqali kirish» yoqilgan bo'lsa yuzi yo'q xodim KIRA OLMAYDI — bu
  // hisob holati, shuning uchun «Hisob» ustunida va filtrida turadi.
  const face = useStaffFace();
  const statusOptions = [
    { value: 'true', label: t('users.accountStatus.open') },
    { value: 'false', label: t('users.accountStatus.blocked') },
    ...(face.required ? [{ value: 'no_face', label: t('users.accountStatus.noFace') }] : []),
  ];

  const payStructureOptions = [
    { value: 'work_only', label: t('compensationPlan.payModeWorkOnly') },
    { value: 'base_only', label: t('compensationPlan.payModeBaseOnly') },
    {
      value: 'base_and_work',
      label: t('compensationPlan.payModeBaseAndWork'),
    },
    { value: 'unset', label: t('users.detail.payUnsetSub') },
  ];

  const handleCreate = async (data: CreateUserFormData) => {
    const created = await createUser.mutateAsync(data);
    setModalOpen(false);
    form.reset();
    navigate(`/users/${created.id}`);
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    await deleteUser.mutateAsync(deleteTarget.id);
    setDeleteTarget(null);
  };

  const handleToggleActive = async () => {
    if (!blockTarget) return;
    await toggleActive.mutateAsync({
      id: blockTarget.id,
      isActive: !blockTarget.isActive,
    });
    setBlockTarget(null);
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
            key: 'payStructure',
            label: t('users.filters.payStructure'),
            value: filters.payStructure,
            options: payStructureOptions,
            onChange: (value) => setFilter('payStructure', value),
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
                <TableHead>{t('users.detail.payTypeLabel')}</TableHead>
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
                <TableHead className="text-right">{t('common.fields.actions')}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {users.map((u, index) => {
                const isSelf = u.id === currentUser?.id;
                return (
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
                          // Ism qisilmaydi: «Jahongir Tursunov» ikki qatorga
                          // bo'linib, qator balandligini oshirardi.
                          className="whitespace-nowrap font-medium text-foreground"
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
                      <PayStructureBadge
                        structure={u.payStructure}
                        missing={u.payPlanMissing}
                        size="sm"
                      />
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      <div className="flex flex-col items-start gap-0.5">
                        {/* «Hali kirmagan» — «uzoq vaqt kirmagan» dan boshqa holat:
                            rahbar uchun «parol berildimi, ilova o'rnatildimi?». */}
                        {hasNeverSignedIn(u) ? (
                          <>
                            <Badge variant="warning" className="shrink-0">
                              {t('users.presence.never')}
                            </Badge>
                            <span className="text-xs text-muted-foreground">
                              {t('users.presence.accountOpened', {
                                date: formatDate(u.createdAt),
                              })}
                            </span>
                          </>
                        ) : (
                          <>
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
                          </>
                        )}
                      </div>
                    </TableCell>
                    <TableCell>
                      {/* Ishdan ketgani bloklanganidan ALOHIDA: bloklash
                          faqat kirishni yopadi, oylik to'xtamaydi. */}
                      {u.leftOn ? (
                        // «Faollik» ustuni kabi: qisqa belgi + ostida sana.
                        // Sana belgining ichida bo'lsa tor ustunda 5 qatorga
                        // bo'linib ketardi.
                        <div className="flex flex-col items-start gap-0.5">
                          <Badge variant="muted" className="whitespace-nowrap">
                            {t('users.employment.leftBadge')}
                          </Badge>
                          <span className="whitespace-nowrap text-xs text-muted-foreground">
                            {formatDateAbsolute(u.leftOn)}
                          </span>
                        </div>
                      ) : (
                        u.isActive && u.faceMissing ? (
                          // Bosilsa — shu yerning o'zida yuz kiritish oynasi.
                          <button
                            type="button"
                            title={t('users.accountStatus.noFaceHint')}
                            disabled={!face.engineReady}
                            onClick={() => face.openEnroll({ id: u.id, fullName: u.fullName })}
                            className="inline-flex items-center gap-1.5 rounded-full bg-destructive/10 px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap text-destructive transition hover:bg-destructive/15"
                          >
                            <ScanFace className="size-3.5" />
                            {t('users.accountStatus.noFaceBadge')}
                          </button>
                        ) : (
                        <Badge
                          variant={u.isActive ? 'success' : 'danger'}
                          className="whitespace-nowrap"
                        >
                          {u.isActive
                            ? t('users.accountStatus.open')
                            : t('users.accountStatus.blocked')}
                        </Badge>
                        )
                      )}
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
                    <TableCell className="text-right">
                      <div className="flex justify-end gap-1">
                        <IconActionButton
                          label={t('common.actions.details')}
                          onClick={(e) => {
                            e.stopPropagation();
                            navigate(`/users/${u.id}`);
                          }}
                        >
                          <Eye className="size-4" />
                        </IconActionButton>
                        {isAdmin && !isSelf ? (
                          <>
                            <IconActionButton
                              label={
                                u.isActive
                                  ? t('users.block.block')
                                  : t('users.block.activate')
                              }
                              className={
                                u.isActive
                                  ? 'text-amber-600 hover:bg-amber-500/10 hover:text-amber-600'
                                  : 'text-emerald-600 hover:bg-emerald-500/10 hover:text-emerald-600'
                              }
                              onClick={(e) => {
                                e.stopPropagation();
                                setBlockTarget(u);
                              }}
                            >
                              {u.isActive ? (
                                <Ban className="size-4" />
                              ) : (
                                <CircleCheck className="size-4" />
                              )}
                            </IconActionButton>
                            <IconActionButton
                              label={t('common.actions.delete')}
                              className="text-destructive hover:bg-destructive/10 hover:text-destructive"
                              onClick={(e) => {
                                e.stopPropagation();
                                setDeleteTarget(u);
                              }}
                            >
                              <Trash2 className="size-4" />
                            </IconActionButton>
                          </>
                        ) : null}
                      </div>
                    </TableCell>
                  </TableRow>
                );
              })}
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
        {/* Asosiy maosh SHU kundan hisoblanadi — tizimga kiritilgan kundan
            emas (xodim ko'pincha ishga kirgandan keyin kiritiladi). */}
        <FormInput<CreateUserFormData>
          name="startedOn"
          label={t('users.employment.startedOn')}
          type="date"
          hint={t('users.employment.startedOnHint')}
        />
      </FormDialog>

      <ConfirmDialog
        open={!!deleteTarget}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title={t('users.delete.title')}
        description={t('users.delete.description', {
          name: deleteTarget?.fullName ?? '',
        })}
        onConfirm={handleDelete}
        isLoading={deleteUser.isPending}
      />

      <ConfirmDialog
        open={!!blockTarget}
        onOpenChange={(open) => !open && setBlockTarget(null)}
        title={
          blockTarget?.isActive
            ? t('users.block.blockTitle')
            : t('users.block.activateTitle')
        }
        description={
          blockTarget?.isActive
            ? t('users.block.blockDescription', {
                name: blockTarget?.fullName ?? '',
              })
            : t('users.block.activateDescription', {
                name: blockTarget?.fullName ?? '',
              })
        }
        confirmLabel={
          blockTarget?.isActive
            ? t('users.block.block')
            : t('users.block.activate')
        }
        confirmVariant={blockTarget?.isActive ? 'destructive' : 'default'}
        onConfirm={handleToggleActive}
        isLoading={toggleActive.isPending}
      />
      {face.dialogs}
    </div>
  );
}
