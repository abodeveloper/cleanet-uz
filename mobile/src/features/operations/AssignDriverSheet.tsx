import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';
import {
  driverDutyPending,
  type LogisticsDriver,
  type LogisticsOrderCard,
} from '@/modules/operations';
import { ordersApi } from '@/modules/orders/api/orders.api';
import { queryKeys } from '~/api';
import { Button, Callout, Select, Sheet, appToast } from '~/components/ui';
import { useTranslation } from '~/i18n';
import { useMutation } from '@tanstack/react-query';
import {
  pinAtLimitKeys,
  suggestionLine,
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
  // Yo‘l ta’siri — usuldan qat’i nazar (web bilan bir xil).
  const suggestOn = !!target;
  const suggestions = useDriverSuggestions(
    target?.id ?? null,
    target?.phase ?? 'pickup',
    suggestOn,
  );
  const ranked = suggestOn ? (suggestions.data?.options ?? null) : null;
  const best = ranked?.find((o) => o.best && !o.current) ?? null;
  const selectedOpt = ranked?.find((o) => o.driverId === driverId) ?? null;
  useEffect(() => {
    if (best && !driverId) setDriverId(best.driverId);
  }, [best, driverId]);

  const phase = target?.phase ?? 'pickup';
  const atLimitKeys = pinAtLimitKeys(phase);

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
            o.onRoute ? t('dispatch.suggest.onRoute') : null,
            o.atLimit ? t(atLimitKeys.title) : null,
            suggestionLine(t, o, has, overdue),
          ]
            .filter(Boolean)
            .join(' · '),
        }));
    }
    const label = (d: LogisticsDriver) =>
      [
        d.workerName,
        driverDutyPending(d)
          ? t('operations.logistics.dutyPendingBadge')
          : d.presence !== 'working'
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
  }, [drivers, target?.driverId, t, ranked, suggestions.data, atLimitKeys.title]);

  const picked = drivers.find((d) => d.workerId === driverId);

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

          {picked && driverDutyPending(picked) ? (
            <Callout
              tone="warning"
              title={t('operations.logistics.assignDutyPendingTitle')}
              description={t('operations.logistics.assignDutyPendingHint')}
            />
          ) : null}

          {selectedOpt?.atLimit && !selectedOpt.current ? (
            <Callout
              tone="warning"
              title={t(atLimitKeys.title)}
              description={t(atLimitKeys.hint)}
            />
          ) : driverId ? (
            <Callout tone="info" title={t('dispatch.pin.hint')} />
          ) : null}

          <Button
            label={
              isReassign
                ? t('operations.logistics.reassignSubmit')
                : t('dispatch.pin.submit')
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
