import { useLocalSearchParams, useRouter } from 'expo-router';
import { TimeWindowField } from '~/features/orders/TimeWindowField';
import { User, UserPlus } from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { View } from 'react-native';
import { useQuery } from '@tanstack/react-query';
import { customersApi } from '@/modules/customers/api/customers.api';
import {
  buildCustomerSegmentOptions,
  CUSTOMER_SOURCES,
} from '@/modules/customers';
import {
  DEFAULT_OPERATOR_CALL_VALUES,
  useHandleOperatorCall,
  usePendingSalesFollowUp,
  resolvePendingFollowUpBanner,
  type OperatorCallFormData,
} from '@/modules/follow-ups';
import { operatorCallSchema } from '@/modules/follow-ups/schemas/operator-call.schema';
import { useOrderFormData } from '@/modules/orders';
import { catalogForFulfillment } from '@/modules/services';
import { useSubscriptionWriteBlocked } from '@/modules/subscription';
import { phoneSchema } from '@/schemas/common';
import { queryKeys } from '~/api';
import {
  Badge,
  Button,
  Callout,
  Card,
  CardHeader,
  DatetimeField,
  Field,
  OptionList,
  PhoneField,
  Screen,
  ScreenHeader,
  SegmentedControl,
  Select,
  SkeletonList,
  Switch,
  Text,
  TextField,
  ToggleRow,
  appToast,
} from '~/components/ui';
import { CustomerLocationField } from '~/features/customers/CustomerLocationField';
import { OperatorCallDiscountSection } from '~/features/orders/OperatorCallDiscountSection';
import { SubscriptionLockedNotice } from '~/features/subscription/SubscriptionLockedNotice';
import { useTranslation, useLabels, useFormatDate } from '~/i18n';
import { formatPhoneDisplay } from '~/lib/phone';
import { useDebouncedValue } from '~/lib/use-debounced-value';
import { useThemeColors } from '~/theme/ThemeProvider';

type Mode = 'workshop' | 'on_site';
type Party = 'driver' | 'customer';
type Outcome = OperatorCallFormData['outcome'];

function defaultFollowUpDatetime(): string {
  const date = new Date();
  date.setDate(date.getDate() + 1);
  date.setHours(10, 0, 0, 0);
  const pad = (v: number) => String(v).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/**
 * Yangi buyurtma — web `CreateOrderPage` bilan bir xil operator qo'ng'iroq oqimi:
 * telefon → natija (buyurtma / qayta qo'ng'iroq / rad) → tegishli forma.
 */
export default function CreateOrderScreen() {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const { followUpDeferReasonOptions, operatorDeclineReasonOptions } =
    useLabels();
  const router = useRouter();
  const writeBlocked = useSubscriptionWriteBlocked();
  const params = useLocalSearchParams<{
    followUpId?: string;
    customerId?: string;
    phone?: string;
  }>();
  const urlFollowUpId = params.followUpId ?? '';

  const colors = useThemeColors();
  const { data: formData, isLoading } = useOrderFormData();
  const handleCall = useHandleOperatorCall();

  /**
   * Maydon xatolari — zod `path` bo'yicha. Web'da buni react-hook-form
   * qiladi; mobilda faqat toast chiqardi va xato qaysi maydonda ekani
   * ko'rinmasdi (uzun formada topib bo'lmasdi).
   */
  const [errors, setErrors] = useState<Record<string, string>>({});

  const [form, setForm] = useState<OperatorCallFormData>(() => ({
    ...DEFAULT_OPERATOR_CALL_VALUES,
    followUpId: urlFollowUpId,
    customerId: params.customerId ?? '',
    lookupPhone: params.phone ?? '',
    followUpScheduledAt: defaultFollowUpDatetime(),
  }));

  const patch = useCallback((partial: Partial<OperatorCallFormData>) => {
    setForm((prev) => ({ ...prev, ...partial }));
    setErrors((prev) => {
      const next = { ...prev };
      for (const key of Object.keys(partial)) delete next[key];
      return next;
    });
  }, []);

  const debouncedPhone = useDebouncedValue(form.lookupPhone, 400);
  const isValidPhone = phoneSchema.safeParse(debouncedPhone).success;

  const { data: phoneCheck, isFetching: phoneChecking } = useQuery({
    queryKey: queryKeys.customers.phoneCheck(debouncedPhone),
    queryFn: () => customersApi.checkPhone(debouncedPhone),
    enabled: isValidPhone,
    staleTime: 0,
  });

  const { data: pendingFollowUp } = usePendingSalesFollowUp(
    form.customerId || undefined,
  );

  const clearCustomerFields = useCallback(() => {
    setForm((prev) => ({
      ...prev,
      customerId: '',
      ...(urlFollowUpId ? {} : { followUpId: '' }),
      fullName: '',
      phoneNumber2: '',
      address: '',
      locationLat: undefined,
      locationLng: undefined,
      segment: DEFAULT_OPERATOR_CALL_VALUES.segment,
      source: DEFAULT_OPERATOR_CALL_VALUES.source,
      sourceNote: '',
    }));
  }, [urlFollowUpId]);

  useEffect(() => {
    if (!isValidPhone) {
      clearCustomerFields();
      return;
    }
    if (phoneChecking) return;

    if (phoneCheck && !phoneCheck.available && phoneCheck.customer) {
      const customer = phoneCheck.customer;
      setForm((prev) => ({
        ...prev,
        customerId: customer.id,
        fullName: customer.fullName,
        phoneNumber2: customer.phoneNumber2 ?? '',
        address: customer.address ?? '',
        segment: (customer.segment ?? '') as OperatorCallFormData['segment'],
        source: customer.source as OperatorCallFormData['source'],
        sourceNote: customer.sourceNote ?? '',
      }));
      return;
    }

    clearCustomerFields();
  }, [phoneCheck, phoneChecking, debouncedPhone, isValidPhone, clearCustomerFields]);

  useEffect(() => {
    if (urlFollowUpId || !pendingFollowUp?.id) return;
    patch({ followUpId: pendingFollowUp.id });
  }, [pendingFollowUp?.id, urlFollowUpId, patch]);

  useEffect(() => {
    if (!form.sameAsPickupDriver) return;
    patch({ deliveryDriverId: form.driverId });
  }, [form.driverId, form.sameAsPickupDriver, patch]);

  const lookupReady = isValidPhone && !phoneChecking;
  const hasExistingCustomer = Boolean(form.customerId);
  const showNewCustomerFields = lookupReady && isValidPhone && !hasExistingCustomer;
  const pendingFollowUpBanner = resolvePendingFollowUpBanner({
    hasExistingCustomer,
    urlFollowUpId,
    pendingFollowUp,
  });

  const driverOptions = useMemo(
    () => [
      { value: '', label: t('createOrder.fields.driverPool') },
      ...(formData?.drivers ?? []).map((driver) => ({
        value: driver.id,
        label: driver.fullName,
      })),
    ],
    [formData?.drivers, t],
  );

  const onSiteWasherOptions = useMemo(
    () => [
      { value: '', label: t('createOrder.fields.onSiteWasherPool') },
      ...(formData?.onSiteWashers ?? []).map((worker) => ({
        value: worker.id,
        label: worker.fullName,
      })),
    ],
    [formData?.onSiteWashers, t],
  );

  const catalogServices = useMemo(
    () =>
      catalogForFulfillment(
        formData?.services ?? [],
        form.fulfillmentMode === 'on_site' ? 'on_site' : 'workshop',
      ),
    [formData?.services, form.fulfillmentMode],
  );

  const submit = () => {
    const parsed = operatorCallSchema.safeParse(form);
    if (!parsed.success) {
      const fieldErrors: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? '');
        if (key && !fieldErrors[key]) fieldErrors[key] = issue.message;
      }
      setErrors(fieldErrors);
      appToast.error(
        parsed.error.issues[0]?.message ?? t('toast.error.generic'),
      );
      return;
    }

    setErrors({});

    handleCall.mutate(parsed.data, {
      onSuccess: (result) => {
        if (result.outcome === 'order' && result.order) {
          router.replace(`/orders/${result.order.id}`);
          return;
        }
        if (result.outcome === 'follow_up') {
          router.replace('/follow-ups');
          return;
        }
        router.replace('/orders');
      },
    });
  };

  if (writeBlocked) {
    return <SubscriptionLockedNotice title={t('operatorCall.title')} />;
  }

  if (isLoading) {
    return (
      <>
        <ScreenHeader title={t('operatorCall.title')} />
        <View className="p-4">
          <SkeletonList count={4} />
        </View>
      </>
    );
  }

  return (
    <>
      <ScreenHeader
        title={t('operatorCall.title')}
        subtitle={t('operatorCall.description')}
      />

      <Screen
        footer={
          lookupReady && isValidPhone ? (
            <Button
              label={
                handleCall.isPending
                  ? t('common.actions.saving')
                  : t('operatorCall.actions.submit')
              }
              size="lg"
              fullWidth
              haptic="success"
              loading={handleCall.isPending}
              onPress={submit}
            />
          ) : undefined
        }
      >
        <Card>
          <CardHeader
            title={t('operatorCall.sections.phone')}
            subtitle={t('operatorCall.sections.phoneHint')}
          />
          <PhoneField
            label={t('common.fields.phone')}
            value={form.lookupPhone}
            onChangeValue={(lookupPhone) => patch({ lookupPhone })}
            error={errors.lookupPhone}
            required
            checking={phoneChecking && isValidPhone}
          />

          {hasExistingCustomer && phoneCheck?.customer ? (
            <View className="mt-3 flex-row items-start gap-3 rounded-xl border border-success/30 bg-success/10 p-4">
              <View className="h-11 w-11 items-center justify-center rounded-lg bg-success/15">
                <User size={22} color={colors.success} />
              </View>
              <View className="flex-1 gap-1">
                <View className="flex-row flex-wrap items-center gap-2">
                  <Text variant="subheading">
                    {phoneCheck.customer.fullName}
                  </Text>
                  {phoneCheck.customer.segment ? (
                    <Badge
                      label={t(`customerSegment.${phoneCheck.customer.segment}`)}
                    />
                  ) : null}
                </View>
                <Text variant="caption" tone="muted">
                  {formatPhoneDisplay(phoneCheck.customer.phoneNumber)}
                </Text>
                {phoneCheck.customer.address ? (
                  <Text variant="body" tone="muted">
                    {phoneCheck.customer.address}
                  </Text>
                ) : null}
              </View>
            </View>
          ) : null}

          {pendingFollowUpBanner === 'discovered' ? (
            <View className="mt-3">
              <Callout
                tone="warning"
                title={t('operatorCall.pendingFollowUp.title')}
                description={t('operatorCall.pendingFollowUp.description', {
                  date: formatDateTime(pendingFollowUp!.scheduledAt),
                })}
              />
            </View>
          ) : null}

          {pendingFollowUpBanner === 'fromScheduled' ? (
            <View className="mt-3">
              <Callout
                tone="info"
                title={t('operatorCall.pendingFollowUp.fromScheduled.title')}
                description={t('operatorCall.pendingFollowUp.fromScheduled.description')}
              />
            </View>
          ) : null}

          {showNewCustomerFields ? (
            <View className="mt-3 gap-3 rounded-xl border border-dashed border-border p-4">
              <View className="flex-row items-center gap-2">
                <UserPlus size={16} color={colors.mutedForeground} />
                <Text variant="bodyStrong" tone="muted">
                  {t('operatorCall.newCustomer')}
                </Text>
              </View>
              <TextField
                label={t('common.fields.fullName')}
                value={form.fullName}
                onChangeText={(fullName) => patch({ fullName })}
                error={errors.fullName}
                required
              />
              <PhoneField
                label={t('customers.fields.phone2')}
                value={form.phoneNumber2}
                onChangeValue={(phoneNumber2) => patch({ phoneNumber2 })}
                error={errors.phoneNumber2}
                hint={t('customers.fields.phone2Hint')}
              />
              <TextField
                label={t('common.fields.address')}
                value={form.address}
                onChangeText={(address) => patch({ address })}
                placeholder={t('customers.fields.addressPlaceholder')}
                multiline
              />
              {/* Haydovchi navigatsiyasi uchun — manzil bo'yicha qidiriladi. */}
              <CustomerLocationField
                collapsible
                address={form.address}
                lat={form.locationLat}
                lng={form.locationLng}
                onChange={({ lat, lng }) =>
                  patch({ locationLat: lat, locationLng: lng })
                }
              />
              <Select
                label={t('customers.fields.segment')}
                value={form.segment}
                onChange={(segment) =>
                  patch({ segment: segment as OperatorCallFormData['segment'] })
                }
                hint={t(`customerSegment.${form.segment || 'none'}Hint`)}
                options={buildCustomerSegmentOptions(t, { withNone: true })}
              />
              <Select
                label={t('customers.fields.source')}
                value={form.source}
                onChange={(source) =>
                  patch({ source: source as OperatorCallFormData['source'] })
                }
                options={CUSTOMER_SOURCES.map((value) => ({
                  value,
                  label: t(`customerSource.${value}`),
                }))}
              />
              {form.source === 'manual' ? (
                <TextField
                  label={t('customers.fields.sourceNote')}
                  value={form.sourceNote}
                  onChangeText={(sourceNote) => patch({ sourceNote })}
                  error={errors.sourceNote}
                  placeholder={t('customers.fields.sourceNoteManualPlaceholder')}
                  required
                />
              ) : form.source === 'referral' ? (
                <TextField
                  label={t('customers.fields.sourceNoteReferral')}
                  value={form.sourceNote}
                  onChangeText={(sourceNote) => patch({ sourceNote })}
                  placeholder={t(
                    'customers.fields.sourceNoteReferralPlaceholder',
                  )}
                />
              ) : null}
            </View>
          ) : null}
        </Card>

        {lookupReady && isValidPhone ? (
          <>
            <Card>
              <CardHeader
                title={t('operatorCall.sections.outcome')}
                subtitle={t('operatorCall.sections.outcomeHint')}
              />
              <OptionList<Outcome>
                value={form.outcome}
                onChange={(outcome) => patch({ outcome })}
                options={[
                  { value: 'order', label: t('operatorCall.outcomes.order') },
                  {
                    value: 'follow_up',
                    label: t('operatorCall.outcomes.followUp'),
                  },
                  {
                    value: 'declined',
                    label: t('operatorCall.outcomes.declined'),
                  },
                ]}
              />
            </Card>

            {form.outcome === 'order' ? (
              <>
                <Card className="gap-3">
                  <CardHeader
                    title={t('createOrder.sections.basicInfo')}
                    subtitle={
                      form.fulfillmentMode === 'on_site'
                        ? t('createOrder.sections.basicInfoHintOnSite')
                        : t('createOrder.sections.basicInfoHintV3')
                    }
                  />
                  {/* Yorliqsiz ikkita tugma «bu nima?» degan savol tug'dirardi. */}
                  <Field label={t('createOrder.fields.fulfillmentMode')}>
                    <SegmentedControl<Mode>
                      value={form.fulfillmentMode}
                      onChange={(fulfillmentMode) => patch({ fulfillmentMode })}
                      options={[
                        {
                          value: 'workshop',
                          label: t('fulfillmentMode.workshop'),
                        },
                        {
                          value: 'on_site',
                          label: t('fulfillmentMode.on_site'),
                        },
                      ]}
                    />
                  </Field>

                  {/*
                    Tur — SEXGA tegishli: buyum olib ketiladi va necha kunda
                    qaytariladi. Joyida yuvishda buyum hech qayerga ketmaydi,
                    shuning uchun bu tanlov umuman ko'rsatilmaydi.
                  */}
                  {form.fulfillmentMode === 'on_site' ? null : (
                    <Select
                      label={t('createOrder.fields.orderType')}
                      value={form.orderType}
                      onChange={(orderType) =>
                        patch({
                          orderType: orderType as OperatorCallFormData['orderType'],
                        })
                      }
                      hint={t(
                        form.orderType === 'express'
                          ? 'createOrder.fields.orderTypeExpressDescription'
                          : 'createOrder.fields.orderTypeStandardDescription',
                      )}
                      options={[
                        { value: 'standard', label: t('orderType.standard') },
                        { value: 'express', label: t('orderType.express') },
                      ]}
                    />
                  )}
                  {/* Shoshilinch turdan MUSTAQIL: standart buyurtma ham
                      shoshilinch bo'lishi mumkin — ro'yxatning uchinchi
                      qiymati emas, alohida tugma.
                      Joyida yuvishda esa umuman yo'q: u yerda navbat emas,
                      tashrif jadvali — «tezroq» degani vaqtni oldinga
                      surish. */}
                  {form.fulfillmentMode === 'on_site' ? null : (
                    <>
                      <ToggleRow
                        label={t('createOrder.fields.isUrgent')}
                        description={t('createOrder.fields.isUrgentHint')}
                        value={form.isUrgent}
                        onChange={(isUrgent) => patch({ isUrgent })}
                      />
                      {form.isUrgent ? (
                        <TextField
                          label={t('createOrder.fields.urgentReason')}
                          value={form.urgentReason}
                          onChangeText={(urgentReason) =>
                            patch({ urgentReason })
                          }
                          placeholder={t(
                            'createOrder.fields.urgentReasonPlaceholder',
                          )}
                          hint={t('createOrder.fields.urgentReasonHint')}
                          multiline
                        />
                      ) : null}
                    </>
                  )}
                  {form.fulfillmentMode === 'on_site' ? (
                    <>
                      <Select
                        label={t('createOrder.fields.onSiteWasher')}
                        value={form.onSiteWasherId}
                        onChange={(onSiteWasherId) =>
                          patch({ onSiteWasherId })
                        }
                        options={onSiteWasherOptions}
                        searchable
                      />
                      {/* Mijozga aytiladigan YAGONA vaqt shu — alohida
                          «Va'da muddati» maydoni yo'q. */}
                      <DatetimeField
                        label={t('createOrder.fields.onSiteScheduledAt')}
                        value={form.onSiteScheduledAt}
                        onChange={(onSiteScheduledAt) =>
                          patch({ onSiteScheduledAt })
                        }
                        hint={t('createOrder.fields.onSiteScheduledAtHint')}
                      />
                      <TextField
                        label={t('createOrder.fields.onSiteNote')}
                        value={form.onSiteNote}
                        onChangeText={(onSiteNote) => patch({ onSiteNote })}
                        placeholder={t(
                          'createOrder.fields.onSiteNotePlaceholder',
                        )}
                        multiline
                      />
                    </>
                  ) : (
                    <>
                      <Select
                        label={t('createOrder.fields.pickupMode')}
                        value={form.pickupMode}
                        onChange={(pickupMode) =>
                          patch({
                            pickupMode: pickupMode as Party,
                          })
                        }
                        options={[
                          {
                            value: 'driver',
                            label: t('createOrder.logisticsMode.driver'),
                          },
                          {
                            value: 'customer',
                            label: t(
                              'createOrder.logisticsMode.customerPickup',
                            ),
                          },
                        ]}
                      />
                      <Select
                        label={t('createOrder.fields.deliveryMode')}
                        value={form.deliveryMode}
                        onChange={(deliveryMode) =>
                          patch({
                            deliveryMode: deliveryMode as Party,
                          })
                        }
                        options={[
                          {
                            value: 'driver',
                            label: t('createOrder.logisticsMode.driver'),
                          },
                          {
                            value: 'customer',
                            label: t(
                              'createOrder.logisticsMode.customerDelivery',
                            ),
                          },
                        ]}
                      />

                      {form.pickupMode === 'driver' ? (
                        <>
                          <Select
                            label={t('createOrder.fields.pickupDriver')}
                            value={form.driverId}
                            onChange={(driverId) => patch({ driverId })}
                            options={driverOptions}
                            searchable
                          />
                          <TimeWindowField
                            label={t('createOrder.fields.pickupScheduledAt')}
                            value={form.pickupWindow ?? null}
                            onChange={(pickupWindow) => patch({ pickupWindow })}
                          />
                          <TextField
                            label={t('createOrder.fields.driverNote')}
                            value={form.driverNote}
                            onChangeText={(driverNote) =>
                              patch({ driverNote })
                            }
                            placeholder={t(
                              'createOrder.fields.driverNotePlaceholder',
                            )}
                            multiline
                          />
                        </>
                      ) : (
                        <Callout
                          title={t('createOrder.fields.customerPickupHint')}
                          tone="info"
                        />
                      )}

                      {form.deliveryMode === 'driver' ? (
                        <>
                          {form.pickupMode === 'driver' ? (
                            <View className="flex-row items-center justify-between py-1">
                              <Text variant="body" className="flex-1 pr-3">
                                {t('createOrder.fields.sameAsPickupDriver')}
                              </Text>
                              <Switch
                                value={form.sameAsPickupDriver}
                                onValueChange={(sameAsPickupDriver) =>
                                  patch({ sameAsPickupDriver })
                                }
                              />
                            </View>
                          ) : null}
                          {form.pickupMode !== 'driver' ||
                          !form.sameAsPickupDriver ? (
                            <Select
                              label={t('createOrder.fields.deliveryDriver')}
                              value={form.deliveryDriverId}
                              onChange={(deliveryDriverId) =>
                                patch({ deliveryDriverId })
                              }
                              options={driverOptions}
                              searchable
                            />
                          ) : null}
                        </>
                      ) : (
                        <Callout
                          title={t('createOrder.fields.customerDeliveryHint')}
                          tone="info"
                        />
                      )}
                    </>
                  )}

                  <TextField
                    label={t('common.fields.notes')}
                    value={form.notes}
                    onChangeText={(notes) => patch({ notes })}
                    placeholder={t('createOrder.fields.notesPlaceholder')}
                    multiline
                  />
                </Card>

                {catalogServices.length ? (
                  <Card>
                    <OperatorCallDiscountSection
                      servicePriceEnabled={form.servicePriceEnabled}
                      onServicePriceEnabledChange={(servicePriceEnabled) =>
                        patch({ servicePriceEnabled })
                      }
                      discountEnabled={form.discountEnabled}
                      onDiscountEnabledChange={(discountEnabled) =>
                        patch({ discountEnabled })
                      }
                      discountPercent={form.discountPercent}
                      onDiscountPercentChange={(discountPercent) =>
                        patch({ discountPercent })
                      }
                      discountAmount={form.discountAmount}
                      onDiscountAmountChange={(discountAmount) =>
                        patch({ discountAmount })
                      }
                      servicePriceOverrides={form.servicePriceOverrides}
                      onServicePriceOverridesChange={(servicePriceOverrides) =>
                        patch({ servicePriceOverrides })
                      }
                      services={catalogServices}
                      percentError={errors.discountPercent}
                      amountError={errors.discountAmount}
                    />
                  </Card>
                ) : null}
              </>
            ) : null}

            {form.outcome === 'follow_up' ? (
              <Card className="gap-3">
                <CardHeader
                  title={t('operatorCall.sections.followUp')}
                  subtitle={t('operatorCall.sections.followUpHint')}
                />
                <DatetimeField
                  label={t('operatorCall.fields.scheduledAt')}
                  value={form.followUpScheduledAt}
                  error={errors.followUpScheduledAt}
                  onChange={(followUpScheduledAt) =>
                    patch({ followUpScheduledAt })
                  }
                />
                <Select
                  label={t('operatorCall.fields.followUpReasonCategory')}
                  value={form.followUpReasonCategory || null}
                  onChange={(followUpReasonCategory) =>
                    patch({
                      followUpReasonCategory:
                        followUpReasonCategory as OperatorCallFormData['followUpReasonCategory'],
                      followUpNotes: '',
                    })
                  }
                  error={errors.followUpReasonCategory}
                  hint={
                    form.followUpReasonCategory &&
                    form.followUpReasonCategory !== 'other'
                      ? t(
                          `followUpDeferReasonHints.${form.followUpReasonCategory}`,
                        )
                      : undefined
                  }
                  options={followUpDeferReasonOptions}
                />
                {form.followUpReasonCategory === 'other' ? (
                  <TextField
                    label={t('common.fields.notes')}
                    value={form.followUpNotes}
                    onChangeText={(followUpNotes) => patch({ followUpNotes })}
                    error={errors.followUpNotes}
                    placeholder={t(
                      'operatorCall.fields.followUpNotesPlaceholder',
                    )}
                    multiline
                  />
                ) : null}
              </Card>
            ) : null}

            {form.outcome === 'declined' ? (
              <Card>
                <CardHeader
                  title={t('operatorCall.sections.declined')}
                  subtitle={t('operatorCall.sections.declinedHint')}
                />
                <Select
                  label={t('operatorCall.fields.declinedReasonCategory')}
                  value={form.declinedReasonCategory || null}
                  onChange={(declinedReasonCategory) =>
                    patch({
                      declinedReasonCategory:
                        declinedReasonCategory as OperatorCallFormData['declinedReasonCategory'],
                      declinedNote: '',
                    })
                  }
                  error={errors.declinedReasonCategory}
                  hint={
                    form.declinedReasonCategory &&
                    form.declinedReasonCategory !== 'other'
                      ? t(
                          `operatorDeclineReasonHints.${form.declinedReasonCategory}`,
                        )
                      : undefined
                  }
                  options={operatorDeclineReasonOptions}
                />
                {form.declinedReasonCategory === 'other' ? (
                  <TextField
                    label={t('operatorCall.fields.declinedNote')}
                    value={form.declinedNote}
                    onChangeText={(declinedNote) => patch({ declinedNote })}
                    error={errors.declinedNote}
                    placeholder={t(
                      'operatorCall.fields.declinedNotePlaceholder',
                    )}
                    multiline
                  />
                ) : null}
              </Card>
            ) : null}
          </>
        ) : null}
      </Screen>
    </>
  );
}
