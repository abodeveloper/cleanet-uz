import { useMemo } from 'react';
import { useTranslation } from './useTranslation';
import type { SubscriptionStatus } from '@/modules/companies/schemas/company.schema';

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
      /**
       * LAVOZIM nomi (ro'yxat, profil, menyu): yuvuvchi va qadoqlovchi —
       * «Tsex xodimi» (`modules/users/position.ts`). Ish tarixida `roles`.
       */
      positions: {
        super_admin: t('roles.super_admin'),
        company_admin: t('roles.company_admin'),
        manager: t('roles.manager'),
        operator: t('roles.operator'),
        cashier: t('roles.cashier'),
        driver: t('roles.driver'),
        on_site_washer: t('roles.on_site_washer'),
        washer: t('roles.workshop'),
        packager: t('roles.workshop'),
        workshop: t('roles.workshop'),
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
        lost: t('orderStatus.lost'),
      } as Record<string, string>,
      orderStatusOnSite: {
        pending: t('orderStatusOnSite.pending'),
        in_transit: t('orderStatusOnSite.in_transit'),
        washing: t('orderStatusOnSite.washing'),
        completed: t('orderStatusOnSite.completed'),
      } as Record<string, string>,
      subscriptionStatus: {
        trial: t('subscriptionStatus.trial'),
        active: t('subscriptionStatus.active'),
        suspended: t('subscriptionStatus.suspended'),
        cancelled: t('subscriptionStatus.cancelled'),
      } as Record<SubscriptionStatus, string>,
      /** Hisoblangan obuna holati (ro'yxat va karta bir xil nom ishlatsin). */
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
      subscriptionStatusOptions: (
        ['trial', 'active', 'suspended', 'cancelled'] as SubscriptionStatus[]
      ).map((value) => ({
        value,
        label: t(`subscriptionStatus.${value}`),
      })),
      paymentMethods: [
        { value: 'cash', label: t('payment.cash') },
        { value: 'click', label: t('payment.click') },
      ] as const,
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
          // Mijozga tovon — yo'qolgan buyum oqimidan keladi. Ro'yxatda
          // bo'lmasa jadvalda xom `compensation` ko'rinardi.
          'compensation',
          'bank_fee',
          'other',
        ] as const
      ).map((value) => ({ value, label: t(`expenses.categories.${value}`) })),
      expenseStatus: {
        pending: t('expenses.status.pending'),
        approved: t('expenses.status.approved'),
        rejected: t('expenses.status.rejected'),
      } as Record<string, string>,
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
      serviceUnitOptions: [
        { value: 'sq_meter', label: t('services.units.sqMeter') },
        { value: 'piece', label: t('services.units.piece') },
        { value: 'kg', label: t('services.units.kg') },
      ],
      orderStatusOptions: (
        [
          'pending',
          'in_transit',
          'queued',
          'washing',
          'washed',
          'packaging',
          'packaged',
          'ready_for_delivery',
          'out_for_delivery',
          'completed',
        ] as const
      ).map((value) => ({
        value,
        label: t(`orderStatus.${value}`),
      })),
      orderTypeOptions: (['standard', 'express'] as const).map((value) => ({
        value,
        label: t(`orderType.${value}`),
      })),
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
      followUpUrgencyFilterOptions: (
        ['overdue', 'today', 'upcoming'] as const
      ).map((value) => ({
        value,
        label: t(`followUps.filters.${value}`),
      })),
      followUpHistoryStatusOptions: (
        ['completed', 'cancelled', 'converted'] as const
      ).map((value) => ({
        value,
        label: t(`followUps.status.${value}`),
      })),
      customerCallLogTypeOptions: (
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
        value,
        label: t(`customers.calls.types.${value}`),
      })),
      creatableRoleOptions: (
        ['operator', 'manager', 'cashier', 'driver', 'on_site_washer', 'washer', 'packager', 'company_admin'] as const
      ).map((value) => ({
        value,
        label: t(`roles.${value}`),
      })),
      roleFilterOptions: (
        ['operator', 'manager', 'cashier', 'driver', 'on_site_washer', 'washer', 'packager', 'company_admin'] as const
      ).map((value) => ({
        value,
        label: t(`roles.${value}`),
      })),
      activeFilterOptions: [
        { value: 'true', label: t('common.status.active') },
        { value: 'false', label: t('common.status.inactive') },
      ],
    }),
    [t],
  );
}
