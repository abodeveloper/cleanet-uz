import { useLabelGate } from '@/components/item-labels/useLabelGate';
import { useState, type ReactNode } from 'react';
import { MapPinCheck, Package, Undo2 } from 'lucide-react';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { Button } from '@/components/ui/button';
import { useTranslation } from '@/i18n';
import { getDriverLocation } from '@/components/vehicles/driver-location';
import { isDutyActive, useMyDuty } from '@/modules/dispatch';
import { useMarkArrived } from '@/modules/driver-tracking';
import {
  useClaimDelivery,
  useClaimPickup,
  useConfirmEnRoute,
  useReleaseWorkshop,
  useStartDelivery,
  useTasksSummary,
  useUndoWorkshopDispatch,
  type DriverTask,
} from '@/modules/orders';
import { sameSpot } from '@/modules/orders/utils/same-spot';
import {
  resolveCompactDriverAction,
  resolveCompactDriverUndo,
} from '@/modules/orders/utils/driver-compact-action';
import { DriverReturnDialog } from './DriverReturnDialog';
import { TaskCardFooter, type TaskCardSecondaryAction } from './TaskCardFooter';

/**
 * Yig'ilgan kartadagi pastki amallar — ochilgan kartadagi TaskCardFooter
 * bilan bir xil: chiziq + kulrang fon, yordamchi yuqorida, asosiy to'liq eni.
 */
export function DriverStopCompactPrimary({
  task,
  phase,
  stage,
}: {
  task: DriverTask;
  phase: 'pickup' | 'delivery';
  stage?: string;
}) {
  const { t } = useTranslation();
  const dutyActive = isDutyActive(useMyDuty().data);
  const resolved = resolveCompactDriverAction({ task, phase, stage });
  // Bir vaqtda bitta mijozga yo'lga chiqiladi — ochiq kartadagi qoida bilan
  // bir xil: boshqa manzil yo'lda bo'lsa yo'lga chiqish tugmasi yo'q (bir
  // joydagi ikkinchi ish bundan mustasno). Ilgari yig'ilgan kartada tugma
  // turar va server uni rad etardi.
  const activeStop = useTasksSummary().data?.activeStop ?? null;
  const blocked =
    (resolved?.kind === 'en_route_pickup' || resolved?.kind === 'start_delivery') &&
    !!activeStop &&
    activeStop.orderId !== task.id &&
    !sameSpot(activeStop, {
      lat: task.customer?.locationLat ?? null,
      lng: task.customer?.locationLng ?? null,
    });
  const action = blocked ? null : resolved;
  const undo = resolveCompactDriverUndo({ task, phase, stage });
  const claimPickup = useClaimPickup();
  const claimDelivery = useClaimDelivery();
  const claim = phase === 'delivery' ? claimDelivery : claimPickup;
  const enRoute = useConfirmEnRoute();
  const markArrived = useMarkArrived();
  const releaseWorkshop = useReleaseWorkshop();
  const labelGate = useLabelGate();
  const startDelivery = useStartDelivery();
  const undoWorkshopDispatch = useUndoWorkshopDispatch();

  const [confirm, setConfirm] = useState<
    null | 'claim' | 'en_route' | 'workshop' | 'start' | 'reject_staff' | 'undo_driver'
  >(null);
  const [returnOpen, setReturnOpen] = useState(false);

  if (!dutyActive) return null;
  if (!action && !undo) return null;

  const staffAlreadyHanded =
    action?.kind === 'claim_workshop' && action.staffAlreadyHanded;

  let primary: ReactNode = null;
  if (action?.kind === 'claim') {
    primary = (
      <Button disabled={claim.isPending} onClick={() => setConfirm('claim')}>
        {t('tasks.actions.claim')}
      </Button>
    );
  } else if (action?.kind === 'en_route_pickup') {
    primary = (
      <Button disabled={enRoute.isPending} onClick={() => setConfirm('en_route')}>
        {t('tasks.actions.markEnRoutePickup')}
      </Button>
    );
  } else if (action?.kind === 'arrived') {
    primary = (
      <Button
        disabled={markArrived.isPending}
        onClick={() => {
          void getDriverLocation(5_000).then((position) =>
            markArrived.mutate({ orderId: task.id, position }),
          );
        }}
      >
        <MapPinCheck className="size-4" />
        {t('tasks.actions.markArrived')}
      </Button>
    );
  } else if (action?.kind === 'claim_workshop') {
    primary = (
      <Button
        disabled={releaseWorkshop.isPending}
        onClick={() =>
          void labelGate.guard({ orderId: task.id, step: 'load' }, () =>
            setConfirm('workshop'),
          )
        }
      >
        <Package className="size-4" />
        {t(
          staffAlreadyHanded
            ? 'tasks.actions.claimWorkshopRelease'
            : 'tasks.actions.claimWorkshopReady',
        )}
      </Button>
    );
  } else if (action?.kind === 'start_delivery') {
    primary = (
      <Button
        disabled={startDelivery.isPending}
        onClick={() => setConfirm('start')}
      >
        {t('tasks.actions.markEnRouteDelivery')}
      </Button>
    );
  }

  const secondary: TaskCardSecondaryAction[] = [];
  if (undo?.kind === 'release_claim') {
    secondary.push({
      key: 'release',
      label: t(
        undo.pinned
          ? 'dispatch.return.actionRequest'
          : 'dispatch.return.action',
      ),
      icon: Undo2,
      onClick: () => setReturnOpen(true),
    });
  } else if (undo?.kind === 'undo_driver_dispatch') {
    secondary.push({
      key: 'undo-driver',
      label: t('tasks.actions.undoDriverDispatch'),
      icon: Undo2,
      destructive: true,
      disabled: undoWorkshopDispatch.isPending,
      onClick: () => setConfirm('undo_driver'),
    });
  } else if (undo?.kind === 'reject_staff') {
    secondary.push({
      key: 'reject-staff',
      label: t('tasks.actions.rejectStaffDispatch'),
      icon: Undo2,
      destructive: true,
      disabled: undoWorkshopDispatch.isPending,
      onClick: () => setConfirm('reject_staff'),
    });
  }

  // Faqat bekor (kutish) — asosiy o'rnida to'liq eni outline.
  if (!primary && secondary.length === 1) {
    const only = secondary[0];
    const Icon = only.icon;
    primary = (
      <Button
        variant="outline"
        disabled={only.disabled}
        onClick={only.onClick}
      >
        <Icon className="size-4" />
        {only.label}
      </Button>
    );
    secondary.length = 0;
  }

  return (
    <>
      <TaskCardFooter secondary={secondary} primary={primary} />
      {labelGate.gate}
      <ConfirmDialog
        open={confirm === 'claim'}
        onOpenChange={(open) => !open && setConfirm(null)}
        title={t('tasks.confirm.claimTitle')}
        description={t('tasks.confirm.claimDesc')}
        onConfirm={() => {
          claim.mutate(task.id, { onSuccess: () => setConfirm(null) });
        }}
        isLoading={claim.isPending}
        confirmLabel={t('tasks.actions.claim')}
        confirmVariant="default"
      />
      <ConfirmDialog
        open={confirm === 'en_route'}
        onOpenChange={(open) => !open && setConfirm(null)}
        title={t('tasks.confirm.enRouteTitle')}
        description={t('tasks.confirm.enRouteDesc')}
        onConfirm={() => {
          enRoute.mutate(task.id, { onSuccess: () => setConfirm(null) });
        }}
        isLoading={enRoute.isPending}
        confirmLabel={t('tasks.actions.markEnRoutePickup')}
        confirmVariant="default"
      />
      <ConfirmDialog
        open={confirm === 'workshop'}
        onOpenChange={(open) => !open && setConfirm(null)}
        title={t(
          staffAlreadyHanded
            ? 'tasks.confirm.claimWorkshopReleaseTitle'
            : 'tasks.confirm.claimWorkshopReadyTitle',
        )}
        description={
          staffAlreadyHanded
            ? t('tasks.confirm.claimWorkshopReleaseDesc')
            : t('tasks.confirm.claimWorkshopReadyDesc')
        }
        onConfirm={() => {
          releaseWorkshop.mutate(task.id, {
            onSuccess: () => setConfirm(null),
          });
        }}
        isLoading={releaseWorkshop.isPending}
        confirmLabel={t(
          staffAlreadyHanded
            ? 'tasks.actions.claimWorkshopRelease'
            : 'tasks.actions.claimWorkshopReady',
        )}
        confirmVariant="default"
      />
      <ConfirmDialog
        open={confirm === 'start'}
        onOpenChange={(open) => !open && setConfirm(null)}
        title={t('tasks.confirm.startDeliveryTitle')}
        description={t('tasks.confirm.startDeliveryDesc')}
        onConfirm={() => {
          startDelivery.mutate(task.id, { onSuccess: () => setConfirm(null) });
        }}
        isLoading={startDelivery.isPending}
        confirmLabel={t('tasks.actions.markEnRouteDelivery')}
        confirmVariant="default"
      />
      <ConfirmDialog
        open={confirm === 'reject_staff'}
        onOpenChange={(open) => !open && setConfirm(null)}
        title={t('tasks.confirm.rejectStaffDispatchTitle')}
        description={t('tasks.confirm.rejectStaffDispatchDesc')}
        onConfirm={() => {
          undoWorkshopDispatch.mutate(task.id, {
            onSuccess: () => setConfirm(null),
          });
        }}
        isLoading={undoWorkshopDispatch.isPending}
        confirmLabel={t('tasks.actions.rejectStaffDispatch')}
        confirmVariant="destructive"
      />
      <ConfirmDialog
        open={confirm === 'undo_driver'}
        onOpenChange={(open) => !open && setConfirm(null)}
        title={t('tasks.confirm.undoDriverDispatchTitle')}
        description={t('tasks.confirm.undoDriverDispatchDesc')}
        onConfirm={() => {
          undoWorkshopDispatch.mutate(task.id, {
            onSuccess: () => setConfirm(null),
          });
        }}
        isLoading={undoWorkshopDispatch.isPending}
        confirmLabel={t('tasks.actions.undoDriverDispatch')}
        confirmVariant="destructive"
      />
      <DriverReturnDialog
        open={returnOpen}
        onOpenChange={setReturnOpen}
        orderId={task.id}
        leg={phase === 'delivery' ? 'delivery' : 'pickup'}
        pinned={undo?.kind === 'release_claim' ? undo.pinned : false}
      />
    </>
  );
}
