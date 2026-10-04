import { useCallback, useMemo } from 'react';
import {
  formatDateValue,
  formatMonthYear,
  formatTimeValue,
  relativeTime,
} from '~/lib/format-date';
import { useTranslation } from './index';
import { useLocaleStore } from './locale-store';

export function useFormatDate() {
  const locale = useLocaleStore((s) => s.locale);
  const { t } = useTranslation();

  const formatDate = useCallback(
    (value: string | number | Date) => formatDateValue(value, locale),
    [locale],
  );

  const formatDateTime = useCallback(
    (value: string | number | Date) =>
      formatDateValue(value, locale, { withTime: true }),
    [locale],
  );

  /** Aniq sana (ulashilgan renderer uchun ham — `render-notification.ts`). */
  const formatDateAbsolute = useCallback(
    (value: string | number | Date) =>
      formatDateValue(value, locale, { absolute: true }),
    [locale],
  );

  const formatMonth = useCallback(
    (year: number, monthIndex: number) => formatMonthYear(year, monthIndex, locale),
    [locale],
  );

  const formatTime = useCallback(
    (value: string | number | Date) => formatTimeValue(value, locale),
    [locale],
  );

  const formatRelative = useCallback(
    (value: string | number | Date) => relativeTime(value, t, locale),
    [t, locale],
  );

  return {
    formatDate,
    formatDateAbsolute,
    formatDateTime,
    formatMonth,
    formatTime,
    formatRelative,
    locale,
  };
}

/**
 * Kod → o'zbekcha yorliq lug'ati. Web `i18n/useLabels.ts` ning mobil ko'zgusi:
 * yangi enum qo'shilsa ikkalasini ham yangilang.
 */
export function useLabels() {
  const { t } = useTranslation();

  return useMemo(
    () => ({
      roles: {
        super_admin: t('roles.super_admin'),
        company_admin: t('roles.company_admin'),
        manager: t('roles.manager'),
        operator: t('roles.operator'),
        cashier: t('roles.cashier'),
        driver: t('roles.driver'),
        on_site_washer: t('roles.on_site_washer'),
        washer: t('roles.washer'),
        packager: t('roles.packager'),
      } as Record<string, string>,
      orderStatus: {
        pending: t('orderStatus.pending'),
        in_transit: t('orderStatus.in_transit'),
        queued: t('orderStatus.queued'),
        washing: t('orderStatus.washing'),
        washed: t('orderStatus.washed'),
        packaging: t('orderStatus.packaging'),
        packaged: t('orderStatus.packaged'),
        pending_intake: t('orderStatus.pending_intake'),
        pending_storage: t('orderStatus.pending_storage'),
        in_storage: t('orderStatus.in_storage'),
        ready_for_delivery: t('orderStatus.ready_for_delivery'),
        out_for_delivery: t('orderStatus.out_for_delivery'),
        completed: t('orderStatus.completed'),
        cancelled: t('orderStatus.cancelled'),
      } as Record<string, string>,
      orderStatusOnSite: {
        pending: t('orderStatusOnSite.pending'),
        in_transit: t('orderStatusOnSite.in_transit'),
        washing: t('orderStatusOnSite.washing'),
        completed: t('orderStatusOnSite.completed'),
      } as Record<string, string>,
      payment: {
        cash: t('payment.cash'),
        click: t('payment.click'),
      } as Record<string, string>,
      subscriptionStatuses: (
        ['trial', 'active', 'suspended', 'cancelled'] as const
      ).map((value) => ({
        value: value as string,
        label: t(`subscriptionStatus.${value}`),
      })),
      creatableRoles: (
        [
          'operator',
          'manager',
          'cashier',
          'driver',
          'on_site_washer',
          'washer',
          'packager',
          'company_admin',
        ] as const
      ).map((value) => ({
        value: value as string,
        label: t(`roles.${value}`),
      })),
      customerCallLogTypes: (
        [
          'order_created',
          'follow_up_scheduled',
          'declined',
          'follow_up_completed',
          'follow_up_cancelled',
          'follow_up_rescheduled',
          'follow_up_no_order',
          'follow_up_declined_after_call',
          'follow_up_unreachable',
          'quality_satisfied',
          'quality_neutral',
          'quality_complaint',
          'quality_unreachable',
        ] as const
      ).map((value) => ({
        value: value as string,
        label: t(`customers.calls.types.${value}`),
      })),
      paymentMethods: [
        { value: 'cash', label: t('payment.cash') },
        { value: 'click', label: t('payment.click') },
      ],
      expenseStatus: {
        pending: t('expenses.status.pending'),
        approved: t('expenses.status.approved'),
        rejected: t('expenses.status.rejected'),
      } as Record<string, string>,
      expenseCategories: (
        [
          'water',
          'electricity',
          'gas',
          'rent',
          'salary',
          'chemicals',
          'fuel',
          'transport',
          'equipment',
          'tax',
          'food',
          // Web `useLabels` bilan bir xil ro'yxat — aks holda bu turlar
          // mobilda xom kod bo'lib ko'rinardi.
          'compensation',
          'bank_fee',
          'other',
        ] as const
      ).map((value) => ({ value, label: t(`expenses.categories.${value}`) })),
      serviceUnits: {
        sq_meter: t('services.units.sqMeter'),
        piece: t('services.units.piece'),
        kg: t('services.units.kg'),
      } as Record<string, string>,
      rewashCategories: {
        stain: t('rewashCategories.stain'),
        dust: t('rewashCategories.dust'),
        odor: t('rewashCategories.odor'),
        residue: t('rewashCategories.residue'),
        incomplete: t('rewashCategories.incomplete'),
        color: t('rewashCategories.color'),
        damage: t('rewashCategories.damage'),
        measure: t('rewashCategories.measure'),
        packaging: t('rewashCategories.packaging'),
        other: t('rewashCategories.other'),
      } as Record<string, string>,
      cancelReasonCategories: {
        customer_refused: t('cancelReasonCategories.customer_refused'),
        price: t('cancelReasonCategories.price'),
        schedule: t('cancelReasonCategories.schedule'),
        no_contact: t('cancelReasonCategories.no_contact'),
        entry_error: t('cancelReasonCategories.entry_error'),
        logistics: t('cancelReasonCategories.logistics'),
        quality: t('cancelReasonCategories.quality'),
        other: t('cancelReasonCategories.other'),
      } as Record<string, string>,
      subscriptionState: {
        trial: t('subscription.states.trial'),
        active: t('subscription.states.active'),
        expiring_soon: t('subscription.states.expiring_soon'),
        grace: t('subscription.states.grace'),
        expired: t('subscription.states.expired'),
        suspended: t('subscription.states.suspended'),
        cancelled: t('subscription.states.cancelled'),
        archived: t('subscription.states.archived'),
      } as Record<string, string>,
      orderType: {
        standard: t('orderType.standard'),
        express: t('orderType.express'),
      } as Record<string, string>,
      followUpDeferReasonOptions: (
        [
          'comparing_prices',
          'thinking',
          'busy_later',
          'quantity_pending',
          'needed_later',
          'other',
        ] as const
      ).map((value) => ({
        value,
        label: t(`followUpDeferReasons.${value}`),
      })),
      operatorDeclineReasonOptions: (
        ['price', 'schedule', 'not_needed', 'went_elsewhere', 'other'] as const
      ).map((value) => ({
        value,
        label: t(`operatorDeclineReasons.${value}`),
      })),
    }),
    [t],
  );
}

/**
 * Buyurtma holati yorlig'i — joyida yuvishda ba'zi kodlar boshqacha ataladi
 * (web `lib/order-status-labels.ts` bilan bir xil mantiq).
 */
export function useOrderStatusLabel() {
  const labels = useLabels();

  return useCallback(
    (status: string, fulfillmentMode?: string | null) => {
      if (fulfillmentMode === 'on_site') {
        return (
          labels.orderStatusOnSite[status] ?? labels.orderStatus[status] ?? status
        );
      }
      return labels.orderStatus[status] ?? status;
    },
    [labels],
  );
}
