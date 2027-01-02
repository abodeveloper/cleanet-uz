import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { StaffGuideButton } from '@/components/guide/StaffGuideButton';
import { useStaffFace } from '@/components/face-auth/useStaffFace';
import { Plus, UserCog, Eye, Trash2, Ban, CircleCheck, ScanFace } from 'lucide-react';
import { queryKeys } from '@/api';
import { isPayrollStaff } from '@/modules/payroll/role-pay';
import { todayIso } from '@/modules/payroll/open-period';
import { useAuthStore } from '@/stores/auth-store';
import {
  createUserSchema,
  useCreateUser,
  useDeleteUser,
  useToggleUserActive,
  useUserRoleCounts,
  roleTabs,
  roleColumns,
  rowProblems,
  type UserRoleColumn,
  type CreateUserFormData,
  type UserItem,
} from '@/modules/users';
import { FormDialog, FormInput } from '@/components/forms';
import { RoleField } from '@/components/users/RoleField';
import {
  PageHeader,
  PaginatedListView,
  ListToolbar,
  listSort,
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
import { positionToneClass } from '@/lib/role-tone';
import { canManageUsers } from '@/lib/role-access';
import { cn } from '@/lib/utils';
import {
  WORKSHOP_POSITION,
  formatPresenceLabel,
  hasNeverSignedIn,
  isWorkshopRole,
  positionKey,
} from '@/modules/users';
import { PayStructureBadge } from '@/components/payroll/PayStructureBadge';
import { PlateNumber } from '@/components/vehicles/PlateNumber';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  segmentTabsCountBadge,
  segmentTabsList,
  segmentTabsShell,
  segmentTabsTrigger,
} from '@/components/common/segment-tabs';
import { formatMinuteOfDay, weekdaysText } from '@/modules/attendance';
import { useUrlAction } from '@/hooks/useUrlAction';

export function UsersPage() {
  const { t } = useTranslation();
  const { formatDate, formatDateTime, formatDateAbsolute } = useFormatDate();
  const { positions } = useLabels();
  const navigate = useNavigate();
  const currentUser = useAuthStore((s) => s.user);
  const isAdmin = canManageUsers(currentUser?.role);
  const [modalOpen, setModalOpen] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<UserItem | null>(null);
  const [blockTarget, setBlockTarget] = useState<UserItem | null>(null);
  const { search, setSearch, filters, setFilter, setFilters, clearAll, hasActiveFilters, params, sortBy, sortOrder, toggleSort, setSort, resetFilters } =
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

  const sort = listSort({ sortBy, sortOrder, setSort }, [
    { value: 'createdAt:desc', label: t('common.sort.newest') },
    { value: 'createdAt:asc', label: t('common.sort.oldest') },
    { value: 'fullName:asc', label: t('common.sort.name') },
    { value: 'phone:asc', label: t('common.sort.phone') },
    { value: 'isActive:desc', label: t('common.sort.account') },
  ]);

  const dateRangeValue = { period: filters.period, dateFrom: filters.dateFrom, dateTo: filters.dateTo };

  // Rol — sahifaning BO'LIMI (chip), filtrlar ichidagi dropdown emas: ustunlar
  // tarkibi shunga bog'liq. Chiplar doim ko'rinadi (xodim soniga qaramaydi).
  const roleCounts = useUserRoleCounts(params);
  // Eski havola (`?role=washer`) ham «Tsex xodimi» chipida turadi.
  const tabs = roleTabs(roleCounts.data, positionKey(filters.role));
  const dayLabel = (d: number) => t(`attendance.weekdays.${d}`);
  // Rol — bo'lim, filtr EMAS: «Filtrlarni tozalash» uni sanamaydi va
  // tozalaganda tanlangan bo'lim saqlanadi.
  const hasToolbarFilters = hasActiveFilters && Boolean(
    search || filters.isActive || filters.payStructure || filters.period || filters.dateFrom || filters.dateTo,
  );
  const clearToolbar = () => {
    setSearch('');
    resetFilters(['role']);
  };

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

  // «Ishga tayyorlik» dan: «Kassir qo'shish» — oyna kerakli rol bilan ochiladi.
  useUrlAction('add', isAdmin, (role) => {
    if (role !== 'cashier' && role !== 'driver') return;
    form.setValue('role', role);
    setModalOpen(true);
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
    <div className="space-y-4">
      <PageHeader
        title={t('users.title')}
        description={t('users.description')}
        icon={UserCog}
        help={(compact) => <StaffGuideButton now={{ owner: 'hire' }} compact={compact} />}
        primary={isAdmin ? { label: t('users.actions.new'), shortLabel: t('common.actions.new'), icon: Plus, onClick: () => setModalOpen(true) } : null}
      />

      <div className={segmentTabsShell}>
        <Tabs value={positionKey(filters.role) || 'all'} onValueChange={(v) => setFilter('role', v === 'all' ? '' : v)}>
          <TabsList className={segmentTabsList}>
            {tabs.map((tab) => (
              <TabsTrigger key={tab.role || 'all'} value={tab.role || 'all'} className={segmentTabsTrigger}>
                {tab.role ? (positions[tab.role] ?? tab.role) : t('users.roleTabs.all')}
                {roleCounts.data ? <span className={segmentTabsCountBadge}>{tab.count}</span> : null}
              </TabsTrigger>
            ))}
          </TabsList>
        </Tabs>
      </div>

      <PaginatedListView<UserItem>
        toolbar={
          <ListToolbar
            search={search}
            onSearchChange={setSearch}
            searchPlaceholder={t('users.searchPlaceholder')}
            dateFilter={<DateRangeFilter value={dateRangeValue} onChange={setFilters} label={t('common.dateFilter.byRegistered')} />}
            filters={[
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
            sort={sort}
            onClear={clearToolbar}
            showClear={hasToolbarFilters}
          />
        }
        queryKey={queryKeys.users.all}
        url="/users"
        params={params}
        emptyTitle={t('users.empty.title')}
        hasActiveFilters={hasActiveFilters}
        onClearFilters={clearAll}
        refetchInterval={30_000}
      >
        {(users, { rowOffset }) => {
          // Davomat o'chiq korxonada `attendance` kelmaydi — ustun ham yo'q.
          const columns = roleColumns(filters.role, {
            attendance: users.some((u) => u.attendance),
            location: users.some((u) => u.attendance?.locationChecked != null),
          });
          return (
          <Table phone="cards">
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
                {columns.map((col) => (
                  <TableHead key={col}>{t(ROLE_COLUMN_LABEL[col])}</TableHead>
                ))}
                <TableHead>{t('users.presence.column')}</TableHead>
                <SortableTableHead
                  label={t('users.accountStatus.column')}
                  column="isActive"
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
                        <div className="min-w-0 space-y-1">
                          <Link
                            to={`/users/${u.id}`}
                            // Ism qisilmaydi: «Jahongir Tursunov» ikki qatorga
                            // bo'linib, qator balandligini oshirardi.
                            className="block whitespace-nowrap font-medium text-foreground"
                            onClick={(e) => e.stopPropagation()}
                          >
                            {u.fullName}
                          </Link>
                          {/* Rol — ism OSTIDA (alohida ustun jadvalni kengaytirardi);
                              rol bo'limida takrorlanmaydi. */}
                          {!filters.role ? (
                            <span
                              className={cn(
                                'inline-flex w-max whitespace-nowrap rounded-full px-2 py-0.5 text-[11px] font-medium',
                                positionToneClass(u.role),
                              )}
                            >
                              {positions[u.role] ?? u.role}
                            </span>
                          ) : positionKey(filters.role) === WORKSHOP_POSITION && isWorkshopRole(u.role) ? (
                            // «Tsex xodimi» chipida ikki asosiy ish aralash —
                            // kim qaysi ishga asosiy ekanini ko'rsatamiz.
                            <span className="inline-flex w-max whitespace-nowrap rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">
                              {t(u.role === 'washer' ? 'users.mainJob.wash' : 'users.mainJob.pack')}
                            </span>
                          ) : null}
                          {rowProblems(u, columns).map((p) => (
                            <p
                              key={p}
                              className="flex items-center gap-1.5 whitespace-nowrap text-xs font-medium text-destructive"
                            >
                              <span className="size-1.5 rounded-full bg-destructive" />
                              {t(`users.roleView.problems.${p}`)}
                            </p>
                          ))}
                        </div>
                      </div>
                    </TableCell>
                    <TableCell className="whitespace-nowrap tabular-nums">
                      {formatPhoneOrDash(u.phone)}
                    </TableCell>
                    {columns.map((col) => (
                      <TableCell key={col} className="whitespace-nowrap">
                        <RoleColumnCell column={col} user={u} dayLabel={dayLabel} />
                      </TableCell>
                    ))}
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
          );
        }}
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
        <RoleField<CreateUserFormData> />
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

const ROLE_COLUMN_LABEL: Record<UserRoleColumn, string> = {
  vehicle: 'users.roleView.columns.vehicle',
  cashDrawer: 'users.roleView.columns.cashDrawer',
  payStructure: 'users.detail.payTypeLabel',
  schedule: 'users.roleView.columns.schedule',
  location: 'users.roleView.columns.location',
  telegram: 'common.fields.telegram',
};

/**
 * Rol bo'limidagi ustun — xodimning SOZLAMASI (holat emas). Bo'sh qiymat
 * «belgilanmagan» deb aytiladi, «—» bilan yashirilmaydi: rahbar aynan shuni
 * qidiradi.
 */
function RoleColumnCell({
  column,
  user,
  dayLabel,
}: {
  column: UserRoleColumn;
  user: UserItem;
  dayLabel: (d: number) => string;
}) {
  const { t } = useTranslation();
  const muted = <span className="text-sm text-muted-foreground">—</span>;
  switch (column) {
    case 'vehicle':
      return user.defaultVehicle ? (
        <div className="flex items-center gap-2">
          <span className="text-sm">{user.defaultVehicle.name}</span>
          <PlateNumber value={user.defaultVehicle.plateNumber} />
        </div>
      ) : (
        <span className="text-sm text-muted-foreground">{t('users.roleView.vehicleNone')}</span>
      );
    case 'cashDrawer':
      return user.cashDrawer ? (
        <span className="text-sm">{user.cashDrawer.name || t('users.roleView.cashDrawerUnnamed')}</span>
      ) : (
        <span className="text-sm text-muted-foreground">{t('users.roleView.cashDrawerShared')}</span>
      );
    case 'payStructure':
      // Rahbarga ish haqi hisoblanmaydi (`isPayrollStaff`).
      return isPayrollStaff(user.role) ? (
        <PayStructureBadge structure={user.payStructure} missing={user.payPlanMissing} size="sm" />
      ) : (
        muted
      );
    case 'schedule': {
      const a = user.attendance;
      if (!a) return muted;
      if (a.exempt) {
        return <span className="text-sm text-muted-foreground">{t('attendance.schedule.exemptShort')}</span>;
      }
      // Davomat sozlamalaridagi xodimlar jadvali bilan BIR shakl: korxona
      // jadvali so'nik, shaxsiy farq to'q va «shaxsiy» belgisi.
      return (
        <div className="flex items-start gap-2 tabular-nums">
          <div>
            <p className={cn('text-sm', a.ownHours ? 'font-semibold' : 'text-muted-foreground')}>
              {formatMinuteOfDay(a.workStart)}–{formatMinuteOfDay(a.workEnd)}
            </p>
            <p className={cn('text-xs', a.ownDays ? 'font-semibold text-foreground' : 'text-muted-foreground')}>
              {weekdaysText(a.workDays, dayLabel)}
            </p>
          </div>
          {a.ownHours || a.ownDays ? (
            <span className="mt-0.5 shrink-0 rounded-full bg-primary/10 px-2 py-0.5 text-[11px] font-medium text-primary">
              {t('attendance.schedule.ownBadge')}
            </span>
          ) : null}
        </div>
      );
    }
    case 'location': {
      const a = user.attendance;
      if (!a || a.locationChecked === null) return muted;
      return (
        <div>
          <p className={cn('text-sm', !a.locationChecked && 'text-muted-foreground')}>
            {t(a.locationChecked ? 'attendance.schedule.locationChecked' : 'attendance.schedule.locationFree')}
          </p>
          {a.locationOwn ? (
            <p className="text-xs text-muted-foreground">{t('attendance.schedule.locationOwn')}</p>
          ) : null}
        </div>
      );
    }
    case 'telegram':
      return <TelegramLinkCell linked={Boolean(user.telegramChatId)} username={user.telegramUsername} />;
    default:
      return muted;
  }
}
