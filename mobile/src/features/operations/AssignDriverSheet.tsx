import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';
import type { LogisticsOrderCard } from '@/modules/operations';
import { ordersApi } from '@/modules/orders/api/orders.api';
import { useOrderFormData } from '@/modules/orders';
import { queryKeys } from '~/api';
import { Button, Select, Sheet, appToast } from '~/components/ui';
import { useTranslation } from '~/i18n';
import { useMutation } from '@tanstack/react-query';

/**
 * Logistika doskasidan haydovchi tayinlash — web `AssignDriverDialog` bilan
 * bir xil API (`assignPickupDriver` / `assignDeliveryDriver`).
 */
export function AssignDriverSheet({
  target,
  onClose,
}: {
  target: LogisticsOrderCard | null;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const { data: formData } = useOrderFormData();
  const [driverId, setDriverId] = useState('');

  useEffect(() => {
    setDriverId('');
  }, [target?.id]);

  const assign = useMutation({
    mutationFn: async () => {
      if (!target || !driverId) return;
      if (target.phase === 'pickup') {
        return ordersApi.assignPickupDriver(target.id, driverId);
      }
      return ordersApi.assignDeliveryDriver(target.id, {
        deliveryDriverId: driverId,
      });
    },
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['operations'] });
      void queryClient.invalidateQueries({ queryKey: queryKeys.orders.all });
      appToast.success(
        target?.phase === 'pickup'
          ? 'toast.orders.pickupDriverAssigned'
          : 'toast.orders.deliveryDriverAssigned',
      );
      onClose();
    },
    onError: appToast.fromError,
  });

  const isReassign =
    !!target &&
    (target.stage === 'assigned' ||
      target.stage === 'en_route' ||
      target.orphan === true);

  const title = useMemo(() => {
    if (!target) return '';
    if (isReassign) return t('operations.logistics.reassignTitle');
    return target.phase === 'pickup'
      ? t('operations.logistics.assignPickup')
      : t('operations.logistics.assignDelivery');
  }, [isReassign, target, t]);

  return (
    <Sheet
      visible={target !== null}
      onClose={onClose}
      title={title}
      subtitle={
        target
          ? `#${target.orderNumber} · ${target.customerName}`
          : undefined
      }
    >
      {target ? (
        <>
          <Select
            label={t('operations.logistics.assignDriverLabel')}
            value={driverId}
            onChange={setDriverId}
            options={[
              { value: '', label: t('common.options.unselected') },
              ...(formData?.drivers ?? []).map((driver) => ({
                value: driver.id,
                label: driver.fullName,
              })),
            ]}
          />

          <Button
            label={
              isReassign
                ? t('operations.logistics.reassignSubmit')
                : t('operations.logistics.assignSubmit')
            }
            size="lg"
            fullWidth
            haptic="success"
            loading={assign.isPending}
            disabled={!driverId || assign.isPending}
            onPress={() => assign.mutate()}
          />
        </>
      ) : null}
    </Sheet>
  );
}
