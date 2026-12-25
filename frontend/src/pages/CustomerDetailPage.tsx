import { useCompanyAllowedActions } from '@/modules/companies/hooks/useCompanyBranding';
import { CustomerRequestsCard } from '@/components/customers/CustomerRequestsCard';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import {
  Inbox,
  ArrowLeft,
  Eye,
  MapPin,
  Pencil,
  Phone,
  ShoppingBag,
  Handshake,
  User,
  Banknote,
  Calendar,
  CreditCard,
  Coins,
  Ban,
  CircleCheck,
  Trash2,
  ShieldAlert,
  MoreHorizontal,
  Star,
  Megaphone,
  MessageSquareOff,
  IdCard,
  Wallet,
} from 'lucide-react';
import { queryKeys } from '@/api';
import {
  updateCustomerSchema,
  useCustomer,
  useCustomerDuplicates,
  useMergeCustomer,
  useCustomerLocationHistory,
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
  TelegramLinkCell,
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
import { Card, CardContent } from '@/components/ui/card';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Separator } from '@/components/ui/separator';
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
import { formatCustomerSource } from '@/lib/customer-display';
import { buildMapLink } from '@/lib/map-utils';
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
import { CustomerGiftsCard } from '@/components/customers/CustomerGiftsCard';
import { CustomerFamilyCard } from '@/components/customers/CustomerFamilyCard';
import { CUSTOMER_FAMILY_ENABLED } from '@/modules/customer-app';
import { FinanceSummaryCard } from './finance/FinanceSummaryCard';
import { useCustomerPayments, type CustomerPayment } from '@/modules/payments';
import { cn } from '@/lib/utils';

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
  const { data: locationHistory = [] } = useCustomerLocationHistory(id);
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
    ['profile', 'orders', 'payments', 'requests', 'calls'] as const,
    'profile',
  );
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
    await updateCustomer.mutateAsync(data);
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

  return (
    <div className="mx-auto space-y-6">
      <DetailHeader
        back={{ to: '/customers', label: t('nav.customers') }}
        title={customer.nameUnknown ? t('customers.unknownName') : customer.fullName}
        description={t('customers.detail.headerHint')}
        icon={User}
        actions={
          <div className="contents sm:flex sm:flex-wrap sm:items-center sm:gap-2">
            {canEditCustomer || canDelete ? (
              <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" className="phone-icon gap-2">
                  <MoreHorizontal className="size-4" />
                  <span>{t('common.fields.actions')}</span>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-56">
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
            ) : null}
          </div>
        }
      />

      {/* Belgilar va aloqa — ism sarlavhada, takrorlanmaydi. */}
      <Card className="overflow-hidden shadow-(--shadow-card)">
        <CardContent className="p-5">
          <div className="flex flex-wrap items-start gap-4">
            <div className="flex size-14 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary ring-1 ring-primary/10">
              <User className="size-7" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                {customer.stage && customer.stage !== 'customer' ? (
                  <Badge variant={customer.stage === 'lapsed' ? 'warning' : customer.stage === 'lead' ? 'info' : 'muted'}>
                    {t(`customers.stageBadge.${customer.stage}`)}
                  </Badge>
                ) : null}
                <CustomerSegmentBadge segment={customer.segment} />
                {customer.isBlacklisted && <CustomerBlacklistBadge />}
                {customer.smsOptOut && (
                  <Badge variant="muted">{t('customers.smsOptOut.label')}</Badge>
                )}
                {!customer.smsOptOut && customer.promoSmsConsentAt ? (
                  <Badge variant="muted">{t('customers.promoSms.label')}</Badge>
                ) : null}
                {/* Faqat ko'rsatiladi — rozilikni xodim yozolmaydi (mijozning o'zi, Kabinetda). */}
                {customer.pdConsentAt ? (
                  <Badge variant="muted" title={t('customers.pdConsent.title')}>
                    {t('customers.pdConsent.label')}
                  </Badge>
                ) : null}
                {!customer.isActive && (
                  <Badge variant="danger">{t('common.status.inactive')}</Badge>
                )}
              </div>
              <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-sm text-muted-foreground">
                <a
                  href={`tel:${customer.phoneNumber}`}
                  className="inline-flex items-center gap-1.5 transition-colors hover:text-foreground"
                >
                  <Phone className="size-3.5 text-primary" />
                  {formatPhoneOrDash(customer.phoneNumber)}
                </a>
                {customer.phoneNumber2 && (
                  <a
                    href={`tel:${customer.phoneNumber2}`}
                    className="inline-flex items-center gap-1.5 transition-colors hover:text-foreground"
                  >
                    <Phone className="size-3.5 text-primary" />
                    {formatPhoneOrDash(customer.phoneNumber2)}
                  </a>
                )}
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                {t('operatorCall.sourceLabel')}: {formatCustomerSource(customer, t)}
              </p>
              {canSeeRequests ? <LinkedChannels customer={customer} /> : null}
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" asChild>
                <a href={`tel:${customer.phoneNumber}`}>
                  <Phone className="size-4" />
                  {t('common.actions.call')}
                </a>
              </Button>
              {canCreate && customer.isActive && (
                <Button size="sm" asChild>
                  <Link
                    to={`/orders/new?customerId=${customer.id}&phone=${encodeURIComponent(customer.phoneNumber)}`}
                  >
                    <Handshake className="size-4" />
                    {t('nav.customerContact')}
                  </Link>
                </Button>
              )}
            </div>
          </div>
        </CardContent>
      </Card>

      {canSeeRequests ? <OpenRequestLine customerId={customer.id} /> : null}
      {canSeeRequests ? (
        <DuplicateCards customerId={customer.id} canMerge={role === 'company_admin'} />
      ) : null}

      {/* Statistika kartalari */}
      <div
        className={cn(
          'grid gap-3',
          (canSeePayments ? 1 : 0) + (customer.ratings ? 1 : 0) === 2
            ? 'sm:grid-cols-2 lg:grid-cols-4'
            : canSeePayments || customer.ratings
              ? 'sm:grid-cols-3'
              : 'sm:grid-cols-2',
        )}
      >
        <FinanceSummaryCard
          icon={Coins}
          label={t('common.fields.debt')}
          value={formatMoney(customer.debtBalance)}
          tone={debt > 0 ? 'amber' : 'green'}
          footer={
            debt > 0 ? (
              <div className="space-y-2">
                {customer.debtDueAt && (
                  <p className="flex items-center gap-1 text-xs text-muted-foreground">
                    <Calendar className="size-3" />
                    {formatDate(customer.debtDueAt)}
                  </p>
                )}
                {canManageDebt && (
                  <Button
                    size="sm"
                    className="h-7 w-full text-xs"
                    onClick={() => setDebtDialogOpen(true)}
                  >
                    {t('customers.debt.repay')}
                  </Button>
                )}
              </div>
            ) : undefined
          }
        />
        {canSeePayments ? (
          <FinanceSummaryCard
            icon={Banknote}
            label={t('customers.detail.totalPaid')}
            value={totalPaid == null ? '…' : formatMoney(totalPaid)}
            tone="green"
          />
        ) : null}
        <FinanceSummaryCard
          icon={Calendar}
          label={t('customers.detail.registeredAt')}
          value={formatDate(customer.createdAt)}
          tone="blue"
        />
        {customer.ratings ? (
          <FinanceSummaryCard
            icon={Star}
            label={t('customerRating.title')}
            value={`${customer.ratings.average.toFixed(1)} / 5`}
            tone={customer.ratings.average < 4 ? 'red' : 'amber'}
            footer={
              <p className="text-xs text-muted-foreground">
                {t('customerRating.count', { count: customer.ratings.count })}
              </p>
            }
          />
        ) : null}
      </div>

      <CustomerGiftsCard
        customerId={customer.id}
        customerName={customer.fullName}
        customerPhone={customer.phoneNumber}
        canGive={canGiveCustomerGift(role, allowedActions)}
        isOwner={role === 'company_admin'}
      />

      {/* Oxirgi baholar — mijoz botda nima degani (izoh bilan). */}
      {customer.ratings?.recent.length ? (
        <DetailSection icon={Star} title={t('customerRating.recentTitle')}>
          <div className="divide-y divide-border/60">
            {customer.ratings.recent.map((r) => (
              <div
                key={r.orderId}
                className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1 py-2.5"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-2">
                    <RatingStars rating={r.rating} />
                    <Link
                      to={`/orders/${r.orderId}`}
                      className="text-sm font-medium text-primary hover:underline"
                    >
                      № {r.orderNumber}
                    </Link>
                  </div>
                  {r.comment ? (
                    <p className="mt-1 text-sm text-muted-foreground">
                      «{r.comment}»
                    </p>
                  ) : null}
                </div>
                {r.ratedAt ? (
                  <span className="text-xs text-muted-foreground">
                    {formatDate(r.ratedAt)}
                  </span>
                ) : null}
              </div>
            ))}
          </div>
        </DetailSection>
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
            <TabsTrigger value="profile" className={segmentTabsTrigger}>
              <User className="size-4" />
              {t('customers.tabs.profile')}
            </TabsTrigger>
            <TabsTrigger value="orders" className={segmentTabsTrigger}>
              <ShoppingBag className="size-4" />
              {t('customers.tabs.orders')}
            </TabsTrigger>
            {canSeePayments ? (
              <TabsTrigger value="payments" className={segmentTabsTrigger}>
                <CreditCard className="size-4" />
                {t('customers.tabs.payments')}
              </TabsTrigger>
            ) : null}
            {canSeeRequests ? (
              <TabsTrigger value="requests" className={segmentTabsTrigger}>
                <Inbox className="size-4" />
                {t('customers.tabs.requests')}
              </TabsTrigger>
            ) : null}
            <TabsTrigger value="calls" className={segmentTabsTrigger}>
              <Phone className="size-4" />
              {t('customers.tabs.calls')}
            </TabsTrigger>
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
                    <CustomerFormFields excludeCustomerId={customer.id} />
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
          ) : (
            <DetailSection
              icon={IdCard}
              tone="primary"
              title={t('customers.detail.title')}
              action={
                canEditCustomer ? (
                  <Button variant="outline" size="sm" onClick={() => setEditing(true)}>
                    <Pencil className="size-4" />
                    {t('common.actions.edit')}
                  </Button>
                ) : undefined
              }
            >
              <div className="space-y-3">
                {[
                  [t('common.fields.fullName'), customer.fullName],
                  [t('customers.fields.segment'), null],
                  [t('common.fields.phone'), formatPhoneOrDash(customer.phoneNumber)],
                  [
                    t('customers.fields.phone2'),
                    customer.phoneNumber2
                      ? formatPhoneOrDash(customer.phoneNumber2)
                      : t('common.empty.notProvided'),
                  ],
                  [
                    t('common.fields.address'),
                    customer.address ?? t('common.empty.notProvided'),
                  ],
                  [t('customers.fields.source'), formatCustomerSource(customer, t)],
                  [
                    t('customers.fields.telegram'),
                    customer.telegramChatId
                      ? t('customers.telegram.linked')
                      : t('customers.telegram.notLinked'),
                  ],
                  ...(customer.lastLocationSource
                    ? ([
                        [
                          t('customers.fields.lastLocationSource'),
                          t(
                            `customers.locationSource.${customer.lastLocationSource}`,
                          ),
                        ],
                      ] as [string, string][])
                    : []),
                ].map(([label, value]) => (
                  <div
                    key={String(label)}
                    className="flex items-center justify-between gap-4 rounded-md bg-muted/50 px-4 py-3 text-sm"
                  >
                    <span className="text-muted-foreground">{label}</span>
                    {label === t('customers.fields.segment') && !customer.segment ? (
                      <span className="text-right text-muted-foreground">{t('customerSegment.none')}</span>
                    ) : label === t('customers.fields.segment') ? (
                      <CustomerSegmentBadge segment={customer.segment} />
                    ) : label === t('customers.fields.telegram') ? (
                      <TelegramLinkCell
                        linked={Boolean(customer.telegramChatId)}
                        username={customer.telegramUsername}
                        linkedPhone={customer.telegramLinkedPhone}
                      />
                    ) : (
                      <span className="text-right font-medium">{value}</span>
                    )}
                  </div>
                ))}
                {customer.locationLat && customer.locationLng ? (
                  <div className="flex items-center justify-between gap-4 rounded-md bg-muted/50 px-4 py-3 text-sm">
                    <span className="text-muted-foreground">{t('customers.location.title')}</span>
                    <Button variant="link" size="sm" className="h-auto px-0" asChild>
                      <a
                        href={buildMapLink(
                          Number(customer.locationLat),
                          Number(customer.locationLng),
                        )}
                        target="_blank"
                        rel="noreferrer"
                      >
                        {t('customers.location.openInMaps')}
                      </a>
                    </Button>
                  </div>
                ) : null}
                <Separator />
                <div className="space-y-3">
                  <div className="flex items-center gap-2">
                    <MapPin className="size-4 text-primary" />
                    <h3 className="text-sm font-semibold">
                      {t('customers.locationHistory.title')}
                    </h3>
                  </div>
                  {locationHistory.length === 0 ? (
                    <p className="text-sm text-muted-foreground">
                      {t('customers.locationHistory.empty')}
                    </p>
                  ) : (
                    <ul className="space-y-2">
                      {locationHistory.map((row) => (
                        <li
                          key={row.id}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-md bg-muted/50 px-4 py-3 text-sm"
                        >
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <p className="font-medium">
                                {row.actorName ??
                                  (row.source === 'erp'
                                    ? t('customers.locationHistory.unknownStaff')
                                    : t('customers.locationHistory.customerSelf'))}
                              </p>
                              {row.actorRole ? (
                                <Badge variant="muted" className="font-normal">
                                  {t(
                                    `roles.${row.actorRole}` as 'roles.driver',
                                  )}
                                </Badge>
                              ) : null}
                            </div>
                            <p className="text-xs text-muted-foreground">
                              {t(`customers.locationSource.${row.source}`)}
                              {', '}
                              {formatDateTime(row.createdAt)}
                            </p>
                          </div>
                          <Button variant="link" size="sm" className="h-auto px-0" asChild>
                            <a
                              href={buildMapLink(
                                Number(row.locationLat),
                                Number(row.locationLng),
                              )}
                              target="_blank"
                              rel="noreferrer"
                            >
                              {t('customers.location.openInMaps')}
                            </a>
                          </Button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
                <Separator />
                <div className="flex items-center justify-between gap-4 text-sm">
                  <span className="text-muted-foreground">
                    {t('customers.detail.updatedAt')}
                  </span>
                  <span className="font-medium">{formatDateTime(customer.updatedAt)}</span>
                </div>
              </div>
            </DetailSection>
          )}
          {canSeeFamily && CUSTOMER_FAMILY_ENABLED ? (
            <CustomerFamilyCard customerId={customer.id} canEdit={canEditCustomer} />
          ) : null}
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

        <TabsContent value="requests" className="mt-4">
          {canSeeRequests ? <CustomerRequestsCard customerId={customer.id} /> : null}
        </TabsContent>

        <TabsContent value="calls" className="mt-4 space-y-4">
          <div className="flex flex-wrap items-center justify-end gap-2">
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
 * Ochiq murojaat kartaning TEPASIDA (2026-11-20): kartani ochgan odam shu
 * mijoz bilan hozir ish borligini bilsin — ilgari u oxirgi tablardan birida
 * yashirin edi.
 */
function OpenRequestLine({ customerId }: { customerId: string }) {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const { data } = useCustomerOrderRequests(customerId);
  const open = data?.find((r) => r.status === 'pending');
  if (!open) return null;
  return (
    <InfoCallout
      tone="primary"
      title={t('operatorCall.openRequest.title', {
        source: t(`orderRequests.sources.${open.source}`),
        date: formatDateTime(open.createdAt),
      })}
    >
      <Link
        to={`/order-requests?id=${open.id}`}
        className="font-medium underline underline-offset-2"
      >
        {t('operatorCall.openRequest.open')}
      </Link>
    </InfoCallout>
  );
}

/**
 * «Bog'langan» — odam qaysi kanallardan bizga yozgan (2026-11-20, 3-bosqich):
 * telefonlar, Telegram, murojaatlaridagi Instagram akkauntlari. «Qayerdan
 * bildi» (manba) bilan aralashmaydi — u yuqoridagi qatorda.
 */
function LinkedChannels({
  customer,
}: {
  customer: { id: string; telegramChatId?: string | null; telegramUsername?: string | null };
}) {
  const { t } = useTranslation();
  const { data } = useCustomerOrderRequests(customer.id);
  const instagram = [
    ...new Set(
      (data ?? [])
        .map((r) => r.instagram?.username)
        .filter((u): u is string => !!u),
    ),
  ];
  const chips = [
    customer.telegramChatId
      ? `Telegram${customer.telegramUsername ? ` @${customer.telegramUsername}` : ''}`
      : null,
    ...instagram.map((u) => `Instagram @${u}`),
  ].filter((c): c is string => !!c);
  if (!chips.length) return null;
  return (
    <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-xs">
      <span className="text-muted-foreground">{t('customers.linkedChannels')}:</span>
      {chips.map((c) => (
        <span key={c} className="rounded-full border border-border bg-muted/40 px-2 py-0.5">
          {c}
        </span>
      ))}
    </div>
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
