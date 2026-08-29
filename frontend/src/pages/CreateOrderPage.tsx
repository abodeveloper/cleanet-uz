import { useCallback, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm, useWatch } from 'react-hook-form';
import { useQuery } from '@tanstack/react-query';
import {
  ArrowLeft,
  CalendarClock,
  Phone,
  PhoneOff,
  ShoppingBag,
  User,
  UserPlus,
} from 'lucide-react';
import { queryKeys } from '@/api';
import { CustomerSegmentBadge } from '@/components/customers/CustomerSegmentBadge';
import { OperatorCallNewCustomerFields } from '@/components/follow-ups/OperatorCallNewCustomerFields';
import { FormInput, FormSearchableSelect, FormSelect, FormTextarea } from '@/components/forms';
import { Form } from '@/components/ui/form';
import { PageHeader, LoadingState } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { formatPhoneOrDash } from '@/lib/phone';
import { useDebouncedValue } from '@/hooks/useDebouncedValue';
import { customersApi } from '@/modules/customers/api/customers.api';
import {
  DEFAULT_OPERATOR_CALL_VALUES,
  operatorCallSchema,
  useHandleOperatorCall,
  type OperatorCallFormData,
} from '@/modules/follow-ups';
import { useOrderFormData } from '@/modules/orders';
import { useSubscriptionWriteBlocked } from '@/modules/subscription';
import { SubscriptionLockedNotice } from '@/components/subscription/SubscriptionLockedNotice';
import { phoneSchema } from '@/schemas/common';
import { OrderDiscountSection } from '@/pages/orders/OrderDiscountSection';
import { useTranslation } from '@/i18n';

type OutcomeTone = 'primary' | 'amber' | 'red';

const OUTCOME_OPTIONS = [
  { value: 'order' as const, icon: ShoppingBag, labelKey: 'operatorCall.outcomes.order', tone: 'primary' as OutcomeTone },
  { value: 'follow_up' as const, icon: CalendarClock, labelKey: 'operatorCall.outcomes.followUp', tone: 'amber' as OutcomeTone },
  { value: 'declined' as const, icon: PhoneOff, labelKey: 'operatorCall.outcomes.declined', tone: 'red' as OutcomeTone },
];

const outcomeSelectedCard: Record<OutcomeTone, string> = {
  primary: 'border-primary/50 bg-primary/5 ring-1 ring-primary/20',
  amber: 'border-amber-300 bg-amber-50 ring-1 ring-amber-200 dark:border-amber-700/50 dark:bg-amber-950/20 dark:ring-amber-800/40',
  red: 'border-red-300 bg-red-50 ring-1 ring-red-200 dark:border-red-800/50 dark:bg-red-950/20 dark:ring-red-800/40',
};

const outcomeSelectedChip: Record<OutcomeTone, string> = {
  primary: 'bg-primary text-primary-foreground',
  amber: 'bg-amber-100 text-amber-600 dark:bg-amber-950/40 dark:text-amber-400',
  red: 'bg-red-100 text-red-600 dark:bg-red-950/40 dark:text-red-400',
};

const outcomeSelectedText: Record<OutcomeTone, string> = {
  primary: 'text-primary',
  amber: 'text-amber-700 dark:text-amber-400',
  red: 'text-red-700 dark:text-red-400',
};

function defaultFollowUpDatetime() {
  const date = new Date();
  date.setDate(date.getDate() + 1);
  date.setHours(10, 0, 0, 0);
  const pad = (v: number) => String(v).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function CreateOrderPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const { data: formData, isLoading } = useOrderFormData();
  const writeBlocked = useSubscriptionWriteBlocked();
  const handleCall = useHandleOperatorCall();

  const form = useForm<OperatorCallFormData>({
    resolver: zodResolver(operatorCallSchema),
    defaultValues: {
      ...DEFAULT_OPERATOR_CALL_VALUES,
      followUpId: searchParams.get('followUpId') ?? '',
      customerId: searchParams.get('customerId') ?? '',
      lookupPhone: searchParams.get('phone') ?? '',
      followUpScheduledAt: defaultFollowUpDatetime(),
    },
  });

  const lookupPhone = useWatch({ control: form.control, name: 'lookupPhone' });
  const customerId = useWatch({ control: form.control, name: 'customerId' });
  const outcome = useWatch({ control: form.control, name: 'outcome' });
  const fulfillmentMode = useWatch({ control: form.control, name: 'fulfillmentMode' });
  const driverId = useWatch({ control: form.control, name: 'driverId' });
  const sameAsPickupDriver = useWatch({
    control: form.control,
    name: 'sameAsPickupDriver',
  });
  const onSiteScheduledAt = useWatch({
    control: form.control,
    name: 'onSiteScheduledAt',
  });
  const pickupScheduledAt = useWatch({
    control: form.control,
    name: 'pickupScheduledAt',
  });
  const followUpScheduledAt = useWatch({
    control: form.control,
    name: 'followUpScheduledAt',
  });
  const pickupMode = useWatch({ control: form.control, name: 'pickupMode' });
  const deliveryMode = useWatch({ control: form.control, name: 'deliveryMode' });
  const priority = useWatch({ control: form.control, name: 'priority' });
  const debouncedPhone = useDebouncedValue(lookupPhone ?? '', 400);
  const isValidPhone = phoneSchema.safeParse(debouncedPhone).success;

  const { data: phoneCheck, isFetching: phoneChecking } = useQuery({
    queryKey: queryKeys.customers.phoneCheck(debouncedPhone),
    queryFn: () => customersApi.checkPhone(debouncedPhone),
    enabled: isValidPhone,
    staleTime: 0,
  });

  const clearCustomerFields = useCallback(() => {
    form.setValue('customerId', '');
    form.setValue('fullName', '');
    form.setValue('phoneNumber2', '');
    form.setValue('address', '');
    form.setValue('segment', DEFAULT_OPERATOR_CALL_VALUES.segment);
    form.setValue('source', DEFAULT_OPERATOR_CALL_VALUES.source);
    form.setValue('sourceNote', '');
  }, [form]);

  // Telefon bo'yicha qidiruv tugagach mijoz maydonlari to'ldiriladi (yoki
  // tozalanadi). Bu — formani tashqi ma'lumot bilan sinxronlash, shuning uchun
  // effekt. «Tayyor» belgisi esa holat emas, hisoblanadi (pastda).
  useEffect(() => {
    if (!isValidPhone) {
      clearCustomerFields();
      return;
    }
    if (phoneChecking) return;

    if (phoneCheck && !phoneCheck.available && phoneCheck.customer) {
      const customer = phoneCheck.customer;
      form.setValue('customerId', customer.id);
      form.setValue('fullName', customer.fullName);
      form.setValue('phoneNumber2', customer.phoneNumber2 ?? '');
      form.setValue('address', customer.address ?? '');
      form.setValue('segment', customer.segment as OperatorCallFormData['segment']);
      form.setValue('source', customer.source as OperatorCallFormData['source']);
      form.setValue('sourceNote', customer.sourceNote ?? '');
      return;
    }

    clearCustomerFields();
  }, [phoneCheck, phoneChecking, debouncedPhone, isValidPhone, form, clearCustomerFields]);

  /** Qidiruv tugadi — mijoz maydonlarini ko'rsatish mumkin. */
  const lookupReady = isValidPhone && !phoneChecking;

  useEffect(() => {
    if (!sameAsPickupDriver) return;
    form.setValue('deliveryDriverId', driverId ?? '');
  }, [driverId, sameAsPickupDriver, form]);

  const onSubmit = async (data: OperatorCallFormData) => {
    const result = await handleCall.mutateAsync(data);
    if (result.outcome === 'order' && result.order) {
      navigate(`/orders/${result.order.id}`);
      return;
    }
    if (result.outcome === 'follow_up') {
      navigate('/follow-ups');
      return;
    }
    navigate('/orders');
  };

  // Obuna tugagan bo'lsa formani ochish ma'nosiz — server baribir 402 beradi.
  // Foydalanuvchi butun formani to'ldirib bo'lgach xato ko'rmasin.
  if (writeBlocked) return <SubscriptionLockedNotice />;

  if (isLoading) return <LoadingState />;

  const drivers = [
    { value: '', label: t('createOrder.fields.driverPool') },
    ...(formData?.drivers.map((d) => ({ value: d.id, label: d.fullName })) ?? []),
  ];
  const onSiteWashers = [
    { value: '', label: t('createOrder.fields.onSiteWasherPool') },
    ...(formData?.onSiteWashers.map((worker) => ({
      value: worker.id,
      label: worker.fullName,
    })) ?? []),
  ];

  const hasExistingCustomer = Boolean(customerId);
  const showNewCustomerFields = lookupReady && isValidPhone && !hasExistingCustomer;

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <PageHeader
        title={t('operatorCall.title')}
        description={t('operatorCall.description')}
        icon={Phone}
        action={
          <Button variant="outline" onClick={() => navigate('/orders')}>
            <ArrowLeft size={16} />
            {t('common.actions.back')}
          </Button>
        }
      />

      <Form {...form}>
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>{t('operatorCall.sections.phone')}</CardTitle>
              <CardDescription>{t('operatorCall.sections.phoneHint')}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <FormInput<OperatorCallFormData>
                name="lookupPhone"
                label={t('common.fields.phone')}
                phone
                hint={
                  phoneChecking && isValidPhone
                    ? t('customers.validation.phoneChecking')
                    : undefined
                }
              />

              {hasExistingCustomer && phoneCheck?.customer ? (
                <div className="flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50/50 p-4 dark:border-emerald-900/40 dark:bg-emerald-950/20">
                  <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-600 dark:bg-emerald-950/40 dark:text-emerald-400">
                    <User className="size-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-semibold">{phoneCheck.customer.fullName}</p>
                      <CustomerSegmentBadge segment={phoneCheck.customer.segment} />
                    </div>
                    <p className="mt-0.5 text-sm text-muted-foreground">
                      {formatPhoneOrDash(phoneCheck.customer.phoneNumber)}
                    </p>
                    {phoneCheck.customer.address ? (
                      <p className="mt-1.5 text-sm text-foreground/80">
                        {phoneCheck.customer.address}
                      </p>
                    ) : null}
                  </div>
                </div>
              ) : null}

              {showNewCustomerFields ? (
                <div className="space-y-3 rounded-lg border border-dashed p-4">
                  <div className="flex items-center gap-2 text-sm font-medium text-muted-foreground">
                    <UserPlus size={16} />
                    {t('operatorCall.newCustomer')}
                  </div>
                  <OperatorCallNewCustomerFields />
                </div>
              ) : null}
            </CardContent>
          </Card>

          {lookupReady && isValidPhone ? (
            <>
              <Card>
                <CardHeader>
                  <CardTitle>{t('operatorCall.sections.outcome')}</CardTitle>
                  <CardDescription>{t('operatorCall.sections.outcomeHint')}</CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="grid gap-3 sm:grid-cols-3">
                    {OUTCOME_OPTIONS.map((option) => {
                      const Icon = option.icon;
                      const selected = outcome === option.value;
                      return (
                        <button
                          key={option.value}
                          type="button"
                          onClick={() => form.setValue('outcome', option.value)}
                          className={cn(
                            'group flex flex-col items-center gap-2.5 rounded-xl border p-4 text-center text-sm transition-all',
                            selected
                              ? outcomeSelectedCard[option.tone]
                              : 'border-border hover:border-muted-foreground/30 hover:bg-muted/40',
                          )}
                        >
                          <span
                            className={cn(
                              'flex size-11 items-center justify-center rounded-full transition-colors',
                              selected
                                ? outcomeSelectedChip[option.tone]
                                : 'bg-muted text-muted-foreground group-hover:bg-muted/70',
                            )}
                          >
                            <Icon size={20} />
                          </span>
                          <span
                            className={cn(
                              'font-medium',
                              selected ? outcomeSelectedText[option.tone] : 'text-foreground',
                            )}
                          >
                            {t(option.labelKey)}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </CardContent>
              </Card>

              {outcome === 'order' ? (
                <Card>
                  <CardHeader>
                    <CardTitle>{t('createOrder.sections.basicInfo')}</CardTitle>
                    <CardDescription>
                      {fulfillmentMode === 'on_site'
                        ? t('createOrder.sections.basicInfoHintOnSite')
                        : t('createOrder.sections.basicInfoHintV3')}
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="grid gap-4">
                    <FormSelect<OperatorCallFormData>
                      name="priority"
                      label={t('createOrder.fields.priority')}
                      options={[
                        { value: 'normal', label: t('orderPriority.normal') },
                        { value: 'express', label: t('orderPriority.express') },
                      ]}
                    />
                    {priority === 'express' ? (
                      <FormTextarea<OperatorCallFormData>
                        name="priorityReason"
                        label={t('createOrder.fields.priorityReason')}
                        placeholder={t('createOrder.fields.priorityReasonPlaceholder')}
                        hint={t('createOrder.fields.priorityReasonHint')}
                      />
                    ) : null}
                    <FormInput<OperatorCallFormData>
                      name="promisedAt"
                      type="datetime-local"
                      label={t('createOrder.fields.promisedAt')}
                      hint={t('createOrder.fields.promisedAtHint')}
                    />
                    <div className="space-y-2">
                      <label className="text-sm font-medium">
                        {t('createOrder.fields.fulfillmentMode')}
                      </label>
                      <div className="grid grid-cols-2 gap-2 rounded-lg bg-muted p-1">
                        {(['workshop', 'on_site'] as const).map((mode) => (
                          <Button
                            key={mode}
                            type="button"
                            variant={fulfillmentMode === mode ? 'default' : 'ghost'}
                            onClick={() => form.setValue('fulfillmentMode', mode)}
                          >
                            {t(`fulfillmentMode.${mode}`)}
                          </Button>
                        ))}
                      </div>
                    </div>
                    {fulfillmentMode === 'on_site' ? (
                      <>
                        <FormSearchableSelect<OperatorCallFormData>
                          name="onSiteWasherId"
                          label={t('createOrder.fields.onSiteWasher')}
                          options={onSiteWashers}
                        />
                        <div>
                          <label className="mb-1 block text-sm font-medium">
                            {t('createOrder.fields.onSiteScheduledAt')}
                          </label>
                          <Input
                            type="datetime-local"
                            value={onSiteScheduledAt}
                            onChange={(e) =>
                              form.setValue('onSiteScheduledAt', e.target.value)
                            }
                          />
                        </div>
                        <FormTextarea<OperatorCallFormData>
                          name="onSiteNote"
                          label={t('createOrder.fields.onSiteNote')}
                          placeholder={t(
                            'createOrder.fields.onSiteNotePlaceholder',
                          )}
                        />
                      </>
                    ) : (
                      <>
                        <FormSelect<OperatorCallFormData>
                          name="pickupMode"
                          label={t('createOrder.fields.pickupMode')}
                          options={[
                            { value: 'driver', label: t('createOrder.logisticsMode.driver') },
                            { value: 'customer', label: t('createOrder.logisticsMode.customerPickup') },
                          ]}
                        />
                        <FormSelect<OperatorCallFormData>
                          name="deliveryMode"
                          label={t('createOrder.fields.deliveryMode')}
                          options={[
                            { value: 'driver', label: t('createOrder.logisticsMode.driver') },
                            { value: 'customer', label: t('createOrder.logisticsMode.customerDelivery') },
                          ]}
                        />
                        {pickupMode === 'driver' ? (
                          <>
                            <FormSearchableSelect<OperatorCallFormData>
                              name="driverId"
                              label={t('createOrder.fields.pickupDriver')}
                              options={drivers}
                            />
                            <div>
                              <label className="mb-1 block text-sm font-medium">
                                {t('createOrder.fields.pickupScheduledAt')}
                              </label>
                              <Input
                                type="datetime-local"
                                value={pickupScheduledAt}
                                onChange={(e) =>
                                  form.setValue('pickupScheduledAt', e.target.value)
                                }
                              />
                            </div>
                            <FormTextarea<OperatorCallFormData>
                              name="driverNote"
                              label={t('createOrder.fields.driverNote')}
                              placeholder={t('createOrder.fields.driverNotePlaceholder')}
                            />
                          </>
                        ) : (
                          <p className="text-sm text-muted-foreground">
                            {t('createOrder.fields.customerPickupHint')}
                          </p>
                        )}
                        {deliveryMode === 'driver' ? (
                          <>
                            {pickupMode === 'driver' ? (
                              <label className="flex cursor-pointer items-center gap-3">
                                <input
                                  type="checkbox"
                                  className="size-4 rounded accent-primary"
                                  checked={sameAsPickupDriver}
                                  onChange={(e) => {
                                    const checked = e.target.checked;
                                    form.setValue('sameAsPickupDriver', checked);
                                    if (checked) {
                                      form.setValue('deliveryDriverId', driverId ?? '');
                                    }
                                  }}
                                />
                                <span className="text-sm font-medium">
                                  {t('createOrder.fields.sameAsPickupDriver')}
                                </span>
                              </label>
                            ) : null}
                            {pickupMode !== 'driver' || !sameAsPickupDriver ? (
                              <FormSearchableSelect<OperatorCallFormData>
                                name="deliveryDriverId"
                                label={t('createOrder.fields.deliveryDriver')}
                                options={drivers}
                              />
                            ) : null}
                          </>
                        ) : (
                          <p className="text-sm text-muted-foreground">
                            {t('createOrder.fields.customerDeliveryHint')}
                          </p>
                        )}
                      </>
                    )}
                    <FormTextarea<OperatorCallFormData>
                      name="notes"
                      label={t('common.fields.notes')}
                      placeholder={t('createOrder.fields.notesPlaceholder')}
                    />
                  </CardContent>
                </Card>
              ) : null}

              {outcome === 'order' && formData?.services?.length ? (
                <Card>
                  <CardHeader>
                    <CardTitle>{t('createOrder.sections.discount')}</CardTitle>
                    <CardDescription>{t('createOrder.sections.discountHint')}</CardDescription>
                  </CardHeader>
                  <CardContent>
                    <OrderDiscountSection services={formData.services} />
                  </CardContent>
                </Card>
              ) : null}

              {outcome === 'follow_up' ? (
                <Card>
                  <CardHeader>
                    <CardTitle>{t('operatorCall.sections.followUp')}</CardTitle>
                    <CardDescription>{t('operatorCall.sections.followUpHint')}</CardDescription>
                  </CardHeader>
                  <CardContent className="grid gap-4">
                    <div>
                      <label className="mb-1 block text-sm font-medium">
                        {t('operatorCall.fields.scheduledAt')}
                      </label>
                      <Input
                        type="datetime-local"
                        value={followUpScheduledAt}
                        onChange={(e) => form.setValue('followUpScheduledAt', e.target.value)}
                      />
                    </div>
                    <FormTextarea<OperatorCallFormData>
                      name="followUpNotes"
                      label={t('common.fields.notes')}
                      placeholder={t('operatorCall.fields.followUpNotesPlaceholder')}
                    />
                  </CardContent>
                </Card>
              ) : null}

              {outcome === 'declined' ? (
                <Card>
                  <CardHeader>
                    <CardTitle>{t('operatorCall.sections.declined')}</CardTitle>
                    <CardDescription>{t('operatorCall.sections.declinedHint')}</CardDescription>
                  </CardHeader>
                  <CardContent>
                    <FormTextarea<OperatorCallFormData>
                      name="declinedNote"
                      label={t('operatorCall.fields.declinedNote')}
                      placeholder={t('operatorCall.fields.declinedNotePlaceholder')}
                    />
                  </CardContent>
                </Card>
              ) : null}

              <div className="flex flex-col-reverse gap-3 sm:flex-row">
                <Button
                  type="button"
                  variant="outline"
                  className="sm:flex-1"
                  onClick={() => navigate('/orders')}
                >
                  {t('common.actions.cancel')}
                </Button>
                <Button type="submit" disabled={handleCall.isPending} className="sm:flex-1">
                  {handleCall.isPending
                    ? t('common.actions.saving')
                    : t('operatorCall.actions.submit')}
                </Button>
              </div>
            </>
          ) : null}
        </form>
      </Form>
    </div>
  );
}
