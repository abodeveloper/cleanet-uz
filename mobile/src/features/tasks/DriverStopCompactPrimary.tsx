import { useState } from 'react';
import { MapPinCheck, Package, Undo2 } from 'lucide-react-native';
import { View } from 'react-native';
import { isDutyActive, useMyDuty } from '@/modules/dispatch';
import { useMarkArrived } from '@/modules/driver-tracking';
import {
  useClaimDelivery,
  useClaimPickup,
  useConfirmEnRoute,
  useReleaseWorkshop,
  useStartDelivery,
  useUndoWorkshopDispatch,
  type DriverTask,
} from '@/modules/orders';
import {
  resolveCompactDriverAction,
  resolveCompactDriverUndo,
} from '@/modules/orders/utils/driver-compact-action';
import { Button, ConfirmSheet } from '~/components/ui';
import { getDriverLocation } from '~/features/vehicles/driver-location';
import { useTranslation } from '~/i18n';
import { HandBackSheet } from './HandBackSheet';

/**
 * Yig'ilgan kartadagi pastki amallar — ochilgan kartadagi footer bilan bir xil:
 * chiziq + kulrang fon, yordamchi yuqorida, asosiy to'liq eni pastida.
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
  const action = resolveCompactDriverAction({ task, phase, stage });
  const undo = resolveCompactDriverUndo({ task, phase, stage });
  const claimPickup = useClaimPickup();
  const claimDelivery = useClaimDelivery();
  const claim = phase === 'delivery' ? claimDelivery : claimPickup;
  const enRoute = useConfirmEnRoute();
  const markArrived = useMarkArrived();
  const releaseWorkshop = useReleaseWorkshop();
  const startDelivery = useStartDelivery();
  const undoWorkshopDispatch = useUndoWorkshopDispatch();
  const [confirm, setConfirm] = useState<
    null | 'claim' | 'en_route' | 'workshop' | 'start' | 'reject_staff' | 'undo_driver'
  >(null);
  const [handBackOpen, setHandBackOpen] = useState(false);

  if (!dutyActive) return null;
  if (!action && !undo) return null;

  const staffAlreadyHanded =
    action?.kind === 'claim_workshop' && action.staffAlreadyHanded;
  const busy =
    claim.isPending ||
    enRoute.isPending ||
    markArrived.isPending ||
    releaseWorkshop.isPending ||
    startDelivery.isPending ||
    undoWorkshopDispatch.isPending;

  let primaryLabel = '';
  let primaryIcon = undefined as typeof Package | typeof MapPinCheck | undefined;
  let onPrimary: (() => void) | null = null;

  if (action?.kind === 'claim') {
    primaryLabel = t('tasks.actions.claim');
    onPrimary = () => setConfirm('claim');
  } else if (action?.kind === 'en_route_pickup') {
    primaryLabel = t('tasks.actions.markEnRoutePickup');
    onPrimary = () => setConfirm('en_route');
  } else if (action?.kind === 'arrived') {
    primaryLabel = t('tasks.actions.markArrived');
    primaryIcon = MapPinCheck;
    onPrimary = () => {
      void getDriverLocation(5_000).then((position) =>
        markArrived.mutate({ orderId: task.id, position }),
      );
    };
  } else if (action?.kind === 'claim_workshop') {
    primaryLabel = t(
      staffAlreadyHanded
        ? 'tasks.actions.claimWorkshopRelease'
        : 'tasks.actions.claimWorkshopReady',
    );
    primaryIcon = Package;
    onPrimary = () => setConfirm('workshop');
  } else if (action?.kind === 'start_delivery') {
    primaryLabel = t('tasks.actions.markEnRouteDelivery');
    onPrimary = () => setConfirm('start');
  }

  let undoLabel = '';
  let onUndo: (() => void) | null = null;
  let undoDestructive = false;
  if (undo?.kind === 'release_claim') {
    undoLabel = t(
      undo.pinned
        ? 'dispatch.return.actionRequest'
        : 'dispatch.return.action',
    );
    onUndo = () => setHandBackOpen(true);
  } else if (undo?.kind === 'undo_driver_dispatch') {
    undoLabel = t('tasks.actions.undoDriverDispatch');
    onUndo = () => setConfirm('undo_driver');
    undoDestructive = true;
  } else if (undo?.kind === 'reject_staff') {
    undoLabel = t('tasks.actions.rejectStaffDispatch');
    onUndo = () => setConfirm('reject_staff');
    undoDestructive = true;
  }

  // Faqat bekor — asosiy o'rnida to'liq eni.
  const onlyUndo = !onPrimary && onUndo;

  const confirmTitle =
    confirm === 'claim'
      ? t('tasks.confirm.claimTitle')
      : confirm === 'en_route'
        ? t('tasks.confirm.enRouteTitle')
        : confirm === 'workshop'
          ? t(
              staffAlreadyHanded
                ? 'tasks.confirm.claimWorkshopReleaseTitle'
                : 'tasks.confirm.claimWorkshopReadyTitle',
            )
          : confirm === 'reject_staff'
            ? t('tasks.confirm.rejectStaffDispatchTitle')
            : confirm === 'undo_driver'
              ? t('tasks.confirm.undoDriverDispatchTitle')
              : t('tasks.confirm.startDeliveryTitle');

  const confirmDesc =
    confirm === 'claim'
      ? t('tasks.confirm.claimDesc')
      : confirm === 'en_route'
        ? t('tasks.confirm.enRouteDesc')
        : confirm === 'workshop'
          ? staffAlreadyHanded
            ? t('tasks.confirm.claimWorkshopReleaseDesc')
            : t('tasks.confirm.claimWorkshopReadyDesc')
          : confirm === 'reject_staff'
            ? t('tasks.confirm.rejectStaffDispatchDesc')
            : confirm === 'undo_driver'
              ? t('tasks.confirm.undoDriverDispatchDesc')
              : t('tasks.confirm.startDeliveryDesc');

  const confirmLabel =
    confirm === 'reject_staff'
      ? t('tasks.actions.rejectStaffDispatch')
      : confirm === 'undo_driver'
        ? t('tasks.actions.undoDriverDispatch')
        : primaryLabel;

  return (
    <>
      <View className="-mx-3 gap-3 border-t border-border/70 bg-muted/30 px-3 py-3">
        {onUndo && !onlyUndo ? (
          <Button
            label={undoLabel}
            icon={Undo2}
            size="sm"
            fullWidth
            variant={undoDestructive ? 'ghost' : 'outline'}
            disabled={busy}
            onPress={onUndo}
          />
        ) : null}
        {onPrimary ? (
          <Button
            label={primaryLabel}
            icon={primaryIcon}
            size="lg"
            fullWidth
            haptic="medium"
            disabled={busy}
            onPress={onPrimary}
          />
        ) : null}
        {onlyUndo ? (
          <Button
            label={undoLabel}
            icon={Undo2}
            size="lg"
            fullWidth
            variant="outline"
            disabled={busy}
            onPress={onUndo!}
          />
        ) : null}
      </View>
      <ConfirmSheet
        visible={confirm !== null}
        onClose={() => setConfirm(null)}
        loading={busy}
        destructive={confirm === 'reject_staff' || confirm === 'undo_driver'}
        title={confirmTitle}
        description={confirmDesc}
        confirmLabel={confirmLabel}
        onConfirm={() => {
          const done = { onSuccess: () => setConfirm(null) };
          if (confirm === 'claim') claim.mutate(task.id, done);
          else if (confirm === 'en_route') enRoute.mutate(task.id, done);
          else if (confirm === 'workshop') releaseWorkshop.mutate(task.id, done);
          else if (confirm === 'start') startDelivery.mutate(task.id, done);
          else if (confirm === 'reject_staff' || confirm === 'undo_driver')
            undoWorkshopDispatch.mutate(task.id, done);
        }}
      />
      <HandBackSheet
        visible={handBackOpen}
        onClose={() => setHandBackOpen(false)}
        orderId={task.id}
        leg={phase === 'delivery' ? 'delivery' : 'pickup'}
        pinned={undo?.kind === 'release_claim' ? undo.pinned : false}
      />
    </>
  );
}
