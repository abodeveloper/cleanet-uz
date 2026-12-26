import { useCompanyAllowedActions } from '@/modules/companies/hooks/useCompanyBranding';
import { CustomerRequestsCard } from '@/components/customers/CustomerRequestsCard';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import {
  ArrowLeft,
  Eye,
  Pencil,
  Phone,
  ShoppingBag,
  Banknote,
  Coins,
  Ban,
  CircleCheck,
  Trash2,
  ShieldAlert,
  MoreHorizontal,
  Megaphone,
  MessageSquareOff,
  Wallet,
  Info,
  MessagesSquare,
  PackageCheck,
  type LucideIcon,
} from 'lucide-react';
import { queryKeys } from '@/api';
import {
  updateCustomerSchema,
  useCustomer,
  useCustomerDuplicates,
  useMergeCustomer,
  useUpdateCustomer,
  useDeleteCustomer,
  useToggleCustomerActive,
  useToggleCustomerBlacklist,
  useToggleCustomerSmsOptOut,
  useToggleCustomerPromoSms,
  customerToFormValues,
  DEFAULT_CUSTOMER_FORM_VALUES,
  type UpdateCustomerFormData,
} from '@/modules/customers';
import {
  type Order,
} from '@/modules/orders';
import { CustomerFormFields } from '@/components/customers/CustomerFormFields';
import { CustomerSegmentBadge } from '@/components/customers/CustomerSegmentBadge';
import { CustomerBlacklistBadge } from '@/components/customers/CustomerBlacklistBadge';
import { OrderPaymentBalanceCell } from '@/components/orders/OrderPaymentBalanceCell';
import { DetailHeader, DetailSection,
  LoadingState,
  ErrorAlert,
  PaginatedListView,
  ListToolbar,
  listSort,
  IconActionButton,
  SortableTableHead,
  TableIndexHead,
  TableIndexCell,
  segmentTabsShell,
  segmentTabsList,
  segmentTabsTrigger,
  ConfirmDialog,
  RatingStars,
} from '@/components/common';
import { useListFilters } from '@/hooks/useListFilters';
import { useUrlTabs } from '@/hooks/useUrlTabs';
import { Form } from '@/components/ui/form';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Badge, StatusBadge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { formatMoney } from '@/lib/utils';
import { formatPhoneOrDash } from '@/lib/phone';
import { getErrorMessage } from '@/lib/app-toast';
import type { CustomerCallLog } from '@/modules/follow-ups';
import { CallLogsTable } from '@/components/follow-ups/CallLogsTable';
import { useTranslation, useFormatDate } from '@/i18n';
import { InfoCallout } from '@/components/common';
import { appToast } from '@/lib/app-toast';
import { useCustomerOrderRequests } from '@/modules/order-requests';
import { useLabels } from '@/i18n/useLabels';
import { useAuthStore } from '@/stores/auth-store';
import { canManageCustomers, canCreateOrder, canDeleteCustomer,
  canAccessOrderRequests, canGiveCustomerGift,
} from '@/lib/role-access';
import { CustomerDebtDialog } from '@/components/customers/CustomerDebtDialog';
import { CustomerAddressesCard } from '@/components/customers/CustomerAddressesCard';
import { CustomerContactCard } from '@/components/customers/CustomerContactCard';
import { CustomerInfoDialog } from '@/components/customers/CustomerInfoDialog';
import { useCustomerBonus } from '@/modules/bonus';
import type { CustomerRatingSummary } from '@/modules/customers/types/customer.types';
import { CustomerGiftsCard } from '@/components/customers/CustomerGiftsCard';
import { CustomerFamilyCard } from '@/components/customers/CustomerFamilyCard';
import { CUSTOMER_FAMILY_ENABLED } from '@/modules/customer-app';
import { useCustomerPayments, type CustomerPayment } from '@/modules/payments';
import { cn } from '@/lib/utils';

const TABS = ['profile', 'orders', 'payments', 'talks'] as const;
const TAB_ALIASES = { requests: 'talks', calls: 'talks' } as const;

/**
 * Mijoz sahifasi (egasi tasdiqlagan maket, 2026-12-25): tepada amallar va to'rt
 * raqam, «Umumiy» da manzillari, bonusi va bog'lanish — mijoz ilovasidagining
 * o'zi. Kam kerakligi «⋯ → Boshqa ma'lumotlar» da.
 */
export function CustomerDetailPage() {
  const { t } = useTranslation();
  const { formatDate, formatDateTime } = useFormatDate();
  const role = useAuthStore((s) => s.user?.role);
  // Murojaatlar — operator, menejer, rahbar (kassir ko'rmaydi).
  const canSeeRequests = canAccessOrderRequests(role);
  // Qarz to'lash / va'da sanasini belgilash — admin va kassir (moliya).
  const canManageDebt = role === 'company_admin' || role === 'cashier';
  // Mijozni tahrirlash — admin/operator; kassir faqat ko'radi.
  const allowedActions = useCompanyAllowedActions();
  const canEditCustomer = canManageCustomers(role, allowedActions);
  // Yangi buyurtma yaratish — admin/operator; kassir yarata olmaydi.
  const canCreate = canCreateOrder(role, allowedActions);
  const canDelete = canDeleteCustomer(role);
  // «Kabinetdan kuzatadiganlar» — operator, menejer, rahbar (server ham shu rollar).
  const canSeeFamily =
    role === 'operator' || role === 'manager' || role === 'company_admin';
  const [debtDialogOpen, setDebtDialogOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [blockOpen, setBlockOpen] = useState(false);
  const [blacklistOpen, setBlacklistOpen] = useState(false);
  const { orderStatus, orderStatusOptions, customerCallLogTypeOptions, paymentMethods } =
    useLabels();
  const paymentMethodLabel = (code: string) =>
    paymentMethods.find((m) => m.value === code)?.label ?? code;
  const navigate = useNavigate();
  const { id } = useParams<{ id: string }>();
  // To'lovlarni server ham shu uchta rolga beradi. Ilgari operatorga so'ralmas,
  // sahifa esa «Jami to'langan 0 so'm» deb yozardi (2026-12-25).
  const canSeePayments = canManageDebt || role === 'operator';
  const { data: payments } = useCustomerPayments(id ?? '', canSeePayments && !!id);
  const { data: customer, isLoading, error } = useCustomer(id);
  const updateCustomer = useUpdateCustomer(id ?? '');
  const deleteCustomer = useDeleteCustomer();
  const toggleActive = useToggleCustomerActive();
  const toggleBlacklist = useToggleCustomerBlacklist();
  const toggleSmsOptOut = useToggleCustomerSmsOptOut();
  const togglePromoSms = useToggleCustomerPromoSms();
  const orderFilters = useListFilters({ status: '' }, 300, {
    defaultSortBy: 'createdAt',
    defaultSortOrder: 'desc',
  });
  const orderSort = listSort(orderFilters, [
    { value: 'createdAt:desc', label: t('common.sort.newest') },
    { value: 'createdAt:asc', label: t('common.sort.oldest') },
    { value: 'totalAmount:desc', label: t('common.sort.amountHigh') },
    { value: 'totalAmount:asc', label: t('common.sort.amountLow') },
    { value: 'status:asc', label: t('common.sort.status') },
  ]);

  const callFilters = useListFilters({ type: '' }, 300, undefined, {
    persistSearchInUrl: false,
  });
  const [tab, setTab] = useUrlTabs(
    'tab',
    TABS,
    'profile',
    // Bo'lingan tablar birlashdi — eski havolalar shu yerga keladi.
    TAB_ALIASES,
  );
  const [infoOpen, setInfoOpen] = useState(false);
  const { data: bonus } = useCustomerBonus(id ?? '');
  const [editing, setEditing] = useState(false);

  const form = useForm<UpdateCustomerFormData>({
    resolver: zodResolver(updateCustomerSchema),
    defaultValues: DEFAULT_CUSTOMER_FORM_VALUES,
  });

  useEffect(() => {
    if (customer) {
      form.reset(customerToFormValues(customer));
    }
  }, [customer, form]);

  const handleSave = async (data: UpdateCustomerFormData) => {
    // Manzil bu formada yo'q — ochiq turgan formadagi eskisi qaytib yozilmasin.
    await updateCustomer.mutateAsync({
      ...data,
      address: '',
      addressDetails: '',
      locationLat: undefined,
      locationLng: undefined,
    });
    setEditing(false);
  };

  const handleDelete = async () => {
    if (!id) return;
    await deleteCustomer.mutateAsync(id);
    navigate('/customers');
  };

  const handleToggleActive = async () => {
    if (!customer) return;
    await toggleActive.mutateAsync({
      id: customer.id,
      isActive: !customer.isActive,
    });
    setBlockOpen(false);
  };

  const handleToggleBlacklist = async () => {
    if (!customer) return;
    await toggleBlacklist.mutateAsync({
      id: customer.id,
      isBlacklisted: !customer.isBlacklisted,
    });
    setBlacklistOpen(false);
  };

  if (isLoading) return <LoadingState />;

  if (error || !customer) {
    return (
      <div className="space-y-4">
        <ErrorAlert message={getErrorMessage(error) ?? t('customers.empty.title')} />
        <Button variant="outline" asChild>
          <Link to="/customers">
            <ArrowLeft size={16} />
            {t('common.actions.back')}
          </Link>
        </Button>
      </div>
    );
  }

  const debt = Number(customer.debtBalance);
  const totalPaid = payments
    ?.filter((p) => p.status === 'completed')
    .reduce((sum, p) => sum + Number(p.amount), 0);

  const menu = (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="outline"
          size="icon"
          className="size-11"
          aria-label={t('common.fields.actions')}
        >
          <MoreHorizontal className="size-5" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60">
        <DropdownMenuItem onClick={() => setInfoOpen(true)}>
          <Info className="size-4" />
          {t('customers.info.title')}
        </DropdownMenuItem>
                {canEditCustomer ? (
                  <DropdownMenuItem
                    onClick={() => {
                      setTab('profile');
                      setEditing(true);
                    }}
                  >
                    <Pencil className="size-4" />
                    {t('common.actions.edit')}
                  </DropdownMenuItem>
                ) : null}
                {canEditCustomer ? (
                  <DropdownMenuItem onClick={() => setBlacklistOpen(true)}>
                    <ShieldAlert className="size-4" />
                    {customer.isBlacklisted
                      ? t('customers.blacklist.remove')
                      : t('customers.blacklist.add')}
                  </DropdownMenuItem>
                ) : null}
                {canEditCustomer ? (
                  <DropdownMenuItem
                    disabled={toggleSmsOptOut.isPending}
                    onClick={() =>
                      toggleSmsOptOut.mutate({
                        id: customer.id,
                        smsOptOut: !customer.smsOptOut,
                      })
                    }
                  >
                    <MessageSquareOff className="size-4" />
                    {customer.smsOptOut
                      ? t('customers.smsOptOut.remove')
                      : t('customers.smsOptOut.add')}
                  </DropdownMenuItem>
                ) : null}
                {/* Aksiya SMS'iga rozilik — mijoz AYTGANINI yozish (voz kechganga yo'q). */}
                {canEditCustomer && !customer.smsOptOut ? (
                  <DropdownMenuItem
                    disabled={togglePromoSms.isPending}
                    onClick={() =>
                      togglePromoSms.mutate({
                        id: customer.id,
                        consent: !customer.promoSmsConsentAt,
                      })
                    }
                  >
                    <Megaphone className="size-4" />
                    {customer.promoSmsConsentAt
                      ? t('customers.promoSms.remove')
                      : t('customers.promoSms.add')}
                  </DropdownMenuItem>
                ) : null}
                {canEditCustomer ? (
                  <DropdownMenuItem onClick={() => setBlockOpen(true)}>
                    {customer.isActive ? (
                      <Ban className="size-4" />
                    ) : (
                      <CircleCheck className="size-4" />
                    )}
                    {customer.isActive
                      ? t('customers.block.deactivate')
                      : t('customers.block.activate')}
                  </DropdownMenuItem>
                ) : null}
                {canDelete ? (
                  <>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem
                      className="text-destructive focus:text-destructive"
                      onClick={() => setDeleteOpen(true)}
                    >
                      <Trash2 className="size-4" />
                      {t('common.actions.delete')}
                    </DropdownMenuItem>
                  </>
                ) : null}
      </DropdownMenuContent>
    </DropdownMenu>
  );
  const callLink = (
    <a href={`tel:${customer.phoneNumber}`} aria-label={t('common.actions.call')}>
      <Phone className="size-[18px]" />
      <span className="max-sm:sr-only">{t('customers.page.call')}</span>
    </a>
  );
  const orderHref = `/orders/new?customerId=${customer.id}&phone=${encodeURIComponent(customer.phoneNumber)}`;
  const mayOrder = canCreate && customer.isActive;
  const running = customer.openOrders ?? [];

  return (
    <div className="mx-auto space-y-4 sm:space-y-5">
      <DetailHeader
        back={{ to: '/customers', label: t('nav.customers') }}
        title={customer.nameUnknown ? t('customers.unknownName') : customer.fullName}
        badges={
          <>
            {customer.stage && customer.stage !== 'customer' ? (
              <Badge
                variant={
                  customer.stage === 'lapsed'
                    ? 'warning'
                    : customer.stage === 'lead'
                      ? 'info'
                      : 'success'
                }
              >
                {t(`customers.stageBadge.${customer.stage}`)}
              </Badge>
            ) : null}
            {customer.segment ? <CustomerSegmentBadge segment={customer.segment} /> : null}
            {customer.isBlacklisted ? <CustomerBlacklistBadge /> : null}
            {!customer.isActive ? (
              <Badge variant="danger">{t('common.status.inactive')}</Badge>
            ) : null}
          </>
        }
        actions={
          <div className="flex shrink-0 items-center gap-2">
            <div className="flex gap-2 max-sm:hidden">
              <Button variant="outline" className="h-11" asChild>
                {callLink}
              </Button>
              {canSeeRequests ? <WriteButton customerId={customer.id} /> : null}
              {mayOrder ? (
                <Button className="h-11" asChild>
                  <Link to={orderHref}>
                    <ShoppingBag className="size-[18px]" />
                    {t('orderRequests.inbox.action.order')}
                  </Link>
                </Button>
              ) : null}
            </div>
            {menu}
          </div>
        }
      />

      {/* Telefonda qarz va bonus doim; qolgan ikkitasi ochiq buyurtma bo'lsa. */}
      <div className="grid grid-cols-2 gap-2.5 sm:gap-4 lg:grid-cols-4">
        <Metric
          icon={Wallet}
          tone={debt > 0 ? 'red' : 'default'}
          label={t('common.fields.debt')}
          value={debt > 0 ? formatMoney(debt) : t('customers.page.none')}
          sub={debt > 0 && customer.debtDueAt ? t('orderRequests.inbox.who.debtDue', { date: formatDate(customer.debtDueAt) }) : null}
          action={
            debt > 0 && canManageDebt ? (
              <Button size="sm" variant="outline" onClick={() => setDebtDialogOpen(true)}>
                {t('customers.debt.repay')}
              </Button>
            ) : null
          }
        />
        <Metric
          icon={Coins}
          tone={bonus?.available ? 'green' : 'default'}
          label={t('customers.perks.bonusLabel')}
          value={bonus?.available ? formatMoney(bonus.available) : t('customers.page.none')}
        />
        <Metric
          icon={PackageCheck}
          tone={running.length ? 'blue' : 'default'}
          className={running.length ? undefined : 'max-sm:hidden'}
          label={t('orderRequests.inbox.who.openOrder')}
          value={
            running.length ? (
              <Link to={`/orders/${running[0].id}`} className="underline-offset-2 hover:underline">
                №{'\u00a0'}
                {running[0].orderNumber}
              </Link>
            ) : (
              t('customers.page.none')
            )
          }
          sub={
            running.length > 1
              ? t('customers.page.andMore', { count: running.length - 1 })
              : running.length
                ? (orderStatus[running[0].status as keyof typeof orderStatus] ?? null)
                : null
          }
        />
        <Metric
          icon={ShoppingBag}
          className={running.length ? undefined : 'max-sm:hidden'}
          label={t('customers.page.total')}
          value={t('orderRequests.inbox.who.orders', { count: customer.ordersCount ?? 0 })}
          sub={
            canSeePayments && totalPaid
              ? t('customers.page.paid', { amount: formatMoney(totalPaid) })
              : null
          }
        />
      </div>

      <div className="flex gap-2 sm:hidden">
        {mayOrder ? (
          <Button className="h-11 min-w-0 flex-1" asChild>
            <Link to={orderHref}>
              <ShoppingBag className="size-[18px]" />
              {t('orderRequests.inbox.action.order')}
            </Link>
          </Button>
        ) : null}
        {canSeeRequests ? <WriteButton customerId={customer.id} /> : null}
        <Button variant="outline" size="icon" className="size-11 shrink-0" asChild>
          {callLink}
        </Button>
      </div>

      {canSeeRequests ? (
        <DuplicateCards customerId={customer.id} canMerge={role === 'company_admin'} />
      ) : null}
      {infoOpen ? (
        <CustomerInfoDialog customer={customer} onClose={() => setInfoOpen(false)} />
      ) : null}

      {canManageDebt && id && (
        <CustomerDebtDialog
          open={debtDialogOpen}
          onOpenChange={setDebtDialogOpen}
          customerId={id}
          debt={debt}
          debtDueAt={customer.debtDueAt}
        />
      )}

      {customer.isBlacklisted && (
        <Alert variant="destructive">
          <AlertDescription>{t('customers.blacklistWarning')}</AlertDescription>
        </Alert>
      )}

      {!customer.isActive && (
        <Alert variant="destructive">
          <AlertDescription>{t('customers.inactiveBanner')}</AlertDescription>
        </Alert>
      )}

      <Tabs value={tab} onValueChange={(v) => setTab(v as typeof tab)}>
        <div className={segmentTabsShell}>
          <TabsList className={segmentTabsList}>
            {(
              [
                ['profile', true],
                ['orders', true],
                ['payments', canSeePayments],
                ['talks', true],
              ] as const
            ).map(([key, shown]) =>
              shown ? (
                <TabsTrigger key={key} value={key} className={segmentTabsTrigger}>
                  <span className="sm:hidden">{t(`customers.tabs.short.${key}`)}</span>
                  <span className="max-sm:hidden">{t(`customers.tabs.${key}`)}</span>
                </TabsTrigger>
              ) : null,
            )}
          </TabsList>
        </div>

        <TabsContent value="profile" className="mt-4 space-y-4">
          {editing ? (
            <DetailSection
              icon={Pencil}
              tone="primary"
              title={t('customers.edit.title')}
              description={t('customers.edit.description')}
            >
              <div>
                <Form {...form}>
                  <form
                    onSubmit={form.handleSubmit(handleSave)}
                    className="space-y-4"
                  >
                    <CustomerFormFields excludeCustomerId={customer.id} hideAddress />
                    <div className="flex gap-3 pt-2">
                      <Button type="submit" disabled={updateCustomer.isPending}>
                        {updateCustomer.isPending
                          ? t('common.actions.saving')
                          : t('common.actions.save')}
                      </Button>
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => {
                          setEditing(false);
                          form.reset(customerToFormValues(customer));
                        }}
                      >
                        {t('common.actions.cancel')}
                      </Button>
                    </div>
                  </form>
                </Form>
              </div>
            </DetailSection>
          ) : null}
          <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
            <div className="grid min-w-0 gap-4">
              {canSeeRequests ? (
                <CustomerAddressesCard customerId={customer.id} canEdit={canEditCustomer} />
              ) : null}
              <CustomerGiftsCard
                customerId={customer.id}
                customerName={customer.fullName}
                customerPhone={customer.phoneNumber}
                canGive={canGiveCustomerGift(role, allowedActions)}
                isOwner={role === 'company_admin'}
              />
            </div>
            <div className="grid min-w-0 gap-4">
              <CustomerContactCard customer={customer} withLinks={canSeeRequests} />
              {customer.ratings ? <RatingsCard ratings={customer.ratings} /> : null}
              {canSeeFamily && CUSTOMER_FAMILY_ENABLED ? (
                <CustomerFamilyCard customerId={customer.id} canEdit={canEditCustomer} />
              ) : null}
            </div>
          </div>
        </TabsContent>

        <TabsContent value="orders" className="mt-4 space-y-4">
          <PaginatedListView<Order>
            toolbar={
              <ListToolbar
                search={orderFilters.search}
                onSearchChange={orderFilters.setSearch}
                searchPlaceholder={t('customers.orders.searchPlaceholder')}
                filters={[
                  {
                    key: 'status',
                    label: t('customers.orders.filters.status'),
                    value: orderFilters.filters.status,
                    options: orderStatusOptions,
                    onChange: (value) => orderFilters.setFilter('status', value),
                  },
                ]}
                sort={orderSort}
                onClear={orderFilters.clearAll}
                showClear={orderFilters.hasActiveFilters}
              />
            }
            queryKey={queryKeys.orders.byCustomer(customer.id)}
            url="/orders"
            params={{ customerId: customer.id, ...orderFilters.params }}
            emptyTitle={t('customers.orders.empty')}
            hasActiveFilters={orderFilters.hasActiveFilters}
            onClearFilters={orderFilters.clearAll}
            emptyAction={
              canCreate ? (
                <Button asChild>
                  <Link to="/orders/new">{t('nav.newOrder')}</Link>
                </Button>
              ) : undefined
            }
          >
            {(orders, { rowOffset }) => (
              <Table phone="cards">
                <TableHeader>
                  <TableRow>
                    <TableIndexHead />
                    <SortableTableHead
                      label={t('orders.table.orderNumber')}
                      column="orderNumber"
                      sortBy={orderFilters.sortBy!}
                      sortOrder={orderFilters.sortOrder!}
                      onSort={orderFilters.toggleSort!}
                    />
                    <SortableTableHead
                      label={t('common.fields.status')}
                      column="status"
                      sortBy={orderFilters.sortBy!}
                      sortOrder={orderFilters.sortOrder!}
                      onSort={orderFilters.toggleSort!}
                    />
                    <SortableTableHead
                      label={t('common.fields.total')}
                      column="totalAmount"
                      sortBy={orderFilters.sortBy!}
                      sortOrder={orderFilters.sortOrder!}
                      onSort={orderFilters.toggleSort!}
                    />
                    <TableHead className="whitespace-nowrap">
                      {t('common.fields.remaining')}
                    </TableHead>
                    <SortableTableHead
                      label={t('common.fields.createdAt')}
                      column="createdAt"
                      sortBy={orderFilters.sortBy!}
                      sortOrder={orderFilters.sortOrder!}
                      onSort={orderFilters.toggleSort!}
                    />
                    <TableHead className="text-right">
                      {t('common.fields.actions')}
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {orders.map((order, index) => {
                    return (
                      <TableRow
                        key={order.id}
                        className="cursor-pointer"
                        onClick={() => navigate(`/orders/${order.id}`)}
                      >
                        <TableIndexCell index={index} rowOffset={rowOffset} />
                        <TableCell className="font-semibold text-primary">
                          № {order.orderNumber}
                        </TableCell>
                        <TableCell>
                          <StatusBadge
                            status={order.status}
                            labels={orderStatus}
                          />
                        </TableCell>
                        <TableCell>{formatMoney(order.totalAmount)}</TableCell>
                        <TableCell>
                          <OrderPaymentBalanceCell order={order} />
                        </TableCell>
                        <TableCell className="whitespace-nowrap text-sm text-muted-foreground">
                          {formatDateTime(order.createdAt)}
                        </TableCell>
                        <TableCell className="text-right">
                          <IconActionButton
                            label={t('common.actions.view')}
                            onClick={(e) => {
                              e.stopPropagation();
                              navigate(`/orders/${order.id}`);
                            }}
                          >
                            <Eye className="size-4" />
                          </IconActionButton>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            )}
          </PaginatedListView>
        </TabsContent>

        <TabsContent value="payments" className="mt-4">
          <DetailSection
            icon={Wallet}
            title={t('customers.payments.title')}
            description={t('customers.payments.description')}
          >
            <div>
              {!payments?.length ? (
                <p className="py-6 text-center text-sm text-muted-foreground">
                  {t('customers.payments.empty')}
                </p>
              ) : (
                <ul className="divide-y divide-border/60">
                  {payments.map((p) => (
                    <PaymentRow
                      key={p.id}
                      payment={p}
                      onOpenOrder={() => navigate(`/orders/${p.orderId}`)}
                      t={t}
                      formatDateTime={formatDateTime}
                      methodLabel={paymentMethodLabel}
                    />
                  ))}
                </ul>
              )}
            </div>
          </DetailSection>
        </TabsContent>

        <TabsContent value="talks" className="mt-4 space-y-4">
          {canSeeRequests ? <CustomerRequestsCard customerId={customer.id} /> : null}
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <h2 className="font-semibold">{t('customers.calls.title')}</h2>
            <Button size="sm" asChild>
              <Link
                to={`/orders/new?customerId=${customer.id}&phone=${encodeURIComponent(customer.phoneNumber)}`}
              >
                <Phone className="size-4" />
                {t('customers.calls.logCall')}
              </Link>
            </Button>
          </div>
          <PaginatedListView<CustomerCallLog>
            toolbar={
              <ListToolbar
                search={callFilters.search}
                onSearchChange={callFilters.setSearch}
                searchPlaceholder={t('customers.calls.searchPlaceholder')}
                filters={[
                  {
                    key: 'type',
                    label: t('customers.calls.filters.type'),
                    value: callFilters.filters.type,
                    options: customerCallLogTypeOptions,
                    onChange: (value) => callFilters.setFilter('type', value),
                  },
                ]}
                onClear={callFilters.clearAll}
                showClear={callFilters.hasActiveFilters}
              />
            }
            queryKey={[
              ...queryKeys.followUps.customerLogs(customer.id, callFilters.params),
            ]}
            url={`/follow-ups/customer/${customer.id}/logs`}
            params={callFilters.params}
            emptyTitle={t('customers.calls.empty')}
            hasActiveFilters={callFilters.hasActiveFilters}
            onClearFilters={callFilters.clearAll}
            emptyAction={
              <Button size="sm" asChild>
                <Link
                  to={`/orders/new?customerId=${customer.id}&phone=${encodeURIComponent(customer.phoneNumber)}`}
                >
                  <Phone className="size-4" />
                  {t('customers.calls.logCall')}
                </Link>
              </Button>
            }
          >
            {(logs, { rowOffset }) => (
              <CallLogsTable logs={logs} rowOffset={rowOffset} />
            )}
          </PaginatedListView>
        </TabsContent>
      </Tabs>

      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        title={t('customers.delete.title')}
        description={t('customers.delete.description', { name: customer.fullName })}
        onConfirm={handleDelete}
        isLoading={deleteCustomer.isPending}
      />

      <ConfirmDialog
        open={blockOpen}
        onOpenChange={setBlockOpen}
        title={
          customer.isActive
            ? t('customers.block.deactivateTitle')
            : t('customers.block.activateTitle')
        }
        description={
          customer.isActive
            ? t('customers.block.deactivateDescription', { name: customer.fullName })
            : t('customers.block.activateDescription', { name: customer.fullName })
        }
        confirmLabel={
          customer.isActive
            ? t('customers.block.deactivate')
            : t('customers.block.activate')
        }
        confirmVariant={customer.isActive ? 'destructive' : 'default'}
        onConfirm={handleToggleActive}
        isLoading={toggleActive.isPending}
      />

      <ConfirmDialog
        open={blacklistOpen}
        onOpenChange={setBlacklistOpen}
        title={
          customer.isBlacklisted
            ? t('customers.blacklist.removeTitle')
            : t('customers.blacklist.addTitle')
        }
        description={
          customer.isBlacklisted
            ? t('customers.blacklist.removeDescription', { name: customer.fullName })
            : t('customers.blacklist.addDescription', { name: customer.fullName })
        }
        confirmLabel={
          customer.isBlacklisted
            ? t('customers.blacklist.remove')
            : t('customers.blacklist.add')
        }
        confirmVariant={customer.isBlacklisted ? 'default' : 'destructive'}
        onConfirm={handleToggleBlacklist}
        isLoading={toggleBlacklist.isPending}
      />
    </div>
  );
}

function PaymentRow({
  payment: p,
  onOpenOrder,
  t,
  formatDateTime,
  methodLabel,
}: {
  payment: CustomerPayment;
  onOpenOrder: () => void;
  t: (key: string, params?: Record<string, string | number>) => string;
  formatDateTime: (value: string | Date) => string;
  methodLabel: (code: string) => string;
}) {
  const isDebt = p.type === 'debt_repayment';
  const isPending = p.status === 'pending';
  return (
    <li className="flex items-center gap-3 py-3">
      <div
        className={cn(
          'flex size-9 shrink-0 items-center justify-center rounded-lg',
          isDebt
            ? 'bg-violet-100 text-violet-600 dark:bg-violet-400/12 dark:text-violet-400'
            : 'bg-emerald-100 text-emerald-600 dark:bg-emerald-400/12 dark:text-emerald-400',
        )}
      >
        {isDebt ? <Coins className="size-4" /> : <Banknote className="size-4" />}
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onOpenOrder}
            className="text-sm font-medium text-primary hover:underline"
          >
            {isDebt ? t('customers.payments.debtLabel') : `№ ${p.orderNumber ?? '—'}`}
          </button>
          <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] font-medium text-muted-foreground">
            {methodLabel(p.paymentMethod)}
          </span>
          {isPending && (
            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-medium text-amber-700 dark:bg-amber-400/12 dark:text-amber-400">
              {t('customers.payments.pending')}
            </span>
          )}
        </div>
        <p className="mt-0.5 text-xs text-muted-foreground">
          {formatDateTime(p.createdAt)}
          {p.collectedByName ? ` (${p.collectedByName})` : ''}
        </p>
      </div>
      <span className="shrink-0 font-semibold tabular-nums text-emerald-600">
        +{formatMoney(p.amount)}
      </span>
    </li>
  );
}

/**
 * «Yozish» — shu odamning ochiq suhbati. Ochiq murojaati yo'q bo'lsa tugma ham
 * yo'q: yoziladigan joy bo'lmaydi.
 */
function WriteButton({ customerId }: { customerId: string }) {
  const { t } = useTranslation();
  const { data } = useCustomerOrderRequests(customerId);
  const open = data?.find((r) => r.status === 'pending');
  if (!open) return null;
  return (
    <Button variant="outline" className="h-11 shrink-0 max-sm:size-11 max-sm:p-0" asChild>
      <Link to={`/order-requests?id=${open.id}`}>
        <MessagesSquare className="size-[18px]" />
        <span className="max-sm:sr-only">{t('customers.page.write')}</span>
      </Link>
    </Button>
  );
}

const METRIC_TONE = {
  default: 'bg-muted text-muted-foreground',
  red: 'bg-red-100 text-red-700 dark:bg-red-500/15 dark:text-red-300',
  green: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300',
  blue: 'bg-sky-100 text-sky-700 dark:bg-sky-500/15 dark:text-sky-300',
} as const;

function Metric({
  icon: Icon,
  tone = 'default',
  label,
  value,
  sub,
  action,
  className,
}: {
  icon: LucideIcon;
  tone?: keyof typeof METRIC_TONE;
  label: string;
  value: React.ReactNode;
  sub?: string | null;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    // Telefonda summa belgi ostida, butun enda: yonida turganda kartadan chiqardi.
    <Card
      className={cn(
        'grid grid-cols-[auto_minmax(0,1fr)] content-start items-center gap-x-2.5 p-3 sm:gap-x-3 sm:p-4',
        className,
      )}
    >
      <span
        className={cn(
          'flex size-8 items-center justify-center rounded-lg sm:row-span-2 sm:size-10',
          METRIC_TONE[tone],
        )}
      >
        <Icon className="size-[18px]" />
      </span>
      <p className="text-xs text-muted-foreground sm:self-end">{label}</p>
      <div className="max-sm:col-span-2 max-sm:mt-1.5 sm:self-start">
        <p
          className={cn(
            'text-base font-semibold leading-snug tabular-nums sm:text-lg',
            tone === 'red' && 'text-destructive',
          )}
        >
          {value}
        </p>
        {sub ? <p className="text-xs text-muted-foreground">{sub}</p> : null}
        {action ? <div className="mt-2">{action}</div> : null}
      </div>
    </Card>
  );
}

/** Baholari — o'rtachasi va oxirgilari (mijoz botda nima degani). */
function RatingsCard({ ratings }: { ratings: CustomerRatingSummary }) {
  const { t } = useTranslation();
  const { formatDate } = useFormatDate();
  return (
    <Card className="p-4 sm:p-5">
      <div className="flex min-h-9 flex-wrap items-center gap-x-3">
        <h2 className="flex-1 font-semibold">{t('customerRating.title')}</h2>
        <p className="text-sm text-muted-foreground">
          <span className="font-semibold text-foreground">
            {ratings.average.toFixed(1).replace('.', ',')} / 5
          </span>
          {', '}
          {t('customerRating.count', { count: ratings.count })}
        </p>
      </div>
      <ul className="divide-y divide-border/60">
        {ratings.recent.map((r) => (
          <li key={r.orderId} className="py-2.5 last:pb-0">
            <div className="flex flex-wrap items-center gap-2">
              <RatingStars rating={r.rating} />
              <Link
                to={`/orders/${r.orderId}`}
                className="text-sm font-medium underline-offset-2 hover:underline"
              >
                №{'\u00a0'}
                {r.orderNumber}
              </Link>
              {r.ratedAt ? (
                <span className="ml-auto text-xs text-muted-foreground">
                  {formatDate(r.ratedAt)}
                </span>
              ) : null}
            </div>
            {r.comment ? (
              <p className="mt-1 text-sm text-muted-foreground">«{r.comment}»</p>
            ) : null}
          </li>
        ))}
      </ul>
    </Card>
  );
}

/**
 * Takror karta bo'lishi mumkin (aniq mos kelish: raqam yoki Instagram). Rahbar
 * «Shu kartaga qo'shish» bilan birlashtiradi — buyurtmalar, murojaatlar,
 * qo'ng'iroqlar shu kartaga o'tadi, ikkinchisi o'chadi (tasdiq bilan).
 */
function DuplicateCards({ customerId, canMerge }: { customerId: string; canMerge: boolean }) {
  const { t } = useTranslation();
  const { data } = useCustomerDuplicates(customerId);
  const merge = useMergeCustomer();
  const [confirm, setConfirm] = useState<string | null>(null);
  if (!data?.length) return null;
  const run = async (otherId: string) => {
    try {
      await merge.mutateAsync({ id: customerId, otherId });
      setConfirm(null);
      appToast.success(t('customers.duplicates.merged'));
    } catch (err) {
      appToast.error(err instanceof Error ? err.message : String(err));
    }
  };
  return (
    <InfoCallout tone="warning" title={t('customers.duplicates.title')}>
      <ul className="mt-1 grid gap-1.5">
        {data.map((d) => (
          <li key={d.id} className="flex flex-wrap items-center gap-2">
            <Link to={`/customers/${d.id}`} className="font-medium underline underline-offset-2">
              {d.fullName ?? t('customers.duplicates.noName')}
            </Link>
            <span className="tabular-nums text-muted-foreground">{formatPhoneOrDash(d.phoneNumber)}</span>
            <span className="text-muted-foreground">
              {t(`customers.duplicates.reason.${d.reason}`)},{' '}
              {t('customers.duplicates.orders', { count: d.ordersCount })}
            </span>
            {canMerge ? (
              <Button size="sm" variant="outline" className="h-7" onClick={() => setConfirm(d.id)}>
                {t('customers.duplicates.merge')}
              </Button>
            ) : null}
          </li>
        ))}
      </ul>
      {!canMerge ? (
        <p className="mt-1.5 text-xs">{t('customers.duplicates.ownerOnly')}</p>
      ) : null}
      <ConfirmDialog
        open={!!confirm}
        onOpenChange={(o) => (!o ? setConfirm(null) : undefined)}
        title={t('customers.duplicates.confirmTitle')}
        description={t('customers.duplicates.confirmText')}
        confirmLabel={t('customers.duplicates.merge')}
        isLoading={merge.isPending}
        confirmVariant="default"
        onConfirm={() => (confirm ? void run(confirm) : undefined)}
      />
    </InfoCallout>
  );
}
