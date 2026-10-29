import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';
import type { LogisticsDriver, LogisticsOrderCard } from '@/modules/operations';
import { ordersApi } from '@/modules/orders/api/orders.api';
import { queryKeys } from '~/api';
import { Button, Select, Sheet, appToast } from '~/components/ui';
import { useTranslation } from '~/i18n';
import { useMutation } from '@tanstack/react-query';
import {
  suggestionLine,
  useDispatchSettings,
  useDriverSuggestions,
} from '@/modules/dispatch';

/**
 * Logistika doskasidan haydovchi tayinlash — web `AssignDriverDialog` bilan
 * bir xil API (`assignPickupDriver` / `assignDeliveryDriver`). Ro'yxat
 * taxtaning o'zidan: avval BUGUN ishdagilar (yuklamasi bilan), keyin
 * ishda bo'lmaganlar — ular yashirilmaydi, lekin belgilanadi.
 */
export function AssignDriverSheet({
  target,
  drivers,
  onClose,
}: {
  target: LogisticsOrderCard | null;
  drivers: LogisticsDriver[];
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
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

  const isReassign = !!target && target.step !== 'pool';
  // Tizim tavsiyasi — web oynasi bilan bir xil (`suggestions`): tartib,
  // har qatorda NEGA, eng mosi oldindan tanlanadi.
  const settings = useDispatchSettings(target !== null);
  const suggestOn = !!target && !!settings.data && settings.data.mode !== 'manual';
  const suggestions = useDriverSuggestions(
    target?.id ?? null,
    target?.phase ?? 'pickup',
    suggestOn,
  );
  const ranked = suggestOn ? (suggestions.data?.options ?? null) : null;
  const best = ranked?.find((o) => o.best && !o.current) ?? null;
  useEffect(() => {
    if (best && !driverId) setDriverId(best.driverId);
  }, [best, driverId]);

  const options = useMemo(() => {
    if (ranked) {
      const has = (suggestions.data?.hasLocation ?? false) && !suggestions.data?.laterDay;
      const overdue = suggestions.data?.overdue ?? false;
      return ranked
        .filter((o) => !o.current)
        .map((o) => ({
          value: o.driverId,
          label: [
            o.best ? `★ ${o.name}` : o.name,
            suggestionLine(t, o, has, overdue),
          ].join(' · '),
        }));
    }
    const label = (d: LogisticsDriver) =>
      [
        d.workerName,
        d.presence !== 'working'
          ? t('operations.logistics.presence.off')
          : d.totalActive > 0
            ? t('operations.logistics.activeOrdersShort', { count: d.totalActive })
            : t('operations.logistics.presence.idle'),
      ].join(' · ');
    return [...drivers]
      .filter((d) => d.workerId !== target?.driverId)
      .sort(
        (a, b) =>
          Number(a.presence !== 'working') - Number(b.presence !== 'working'),
      )
      .map((d) => ({ value: d.workerId, label: label(d) }));
  }, [drivers, target?.driverId, t, ranked, suggestions.data]);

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
              ...options,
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
