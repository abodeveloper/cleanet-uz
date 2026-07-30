import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  Truck,
  Archive,
  StickyNote,
  CheckCircle2,
  User,
} from 'lucide-react';
import {
  type OperatorReadyOrder,
  useAssignDeliveryDriver,
  useConfirmCustomerCollect,
  useUpdateLogisticsMode,
  useOrderFormData,
  useRequestStorage,
} from '@/modules/orders';
import { TimeCountdownBadge } from '@/components/common';
import { ConfirmDialog } from '@/components/common/ConfirmDialog';
import { Button } from '@/components/ui/button';
import { StatusBadge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { formatPhoneOrDash } from '@/lib/phone';
import { toDatetimeLocalValue } from '@/lib/format-date';
import { formatMoney, orderCardHighlightClass } from '@/lib/utils';
import { useTranslation, useFormatDate } from '@/i18n';
import { useLabels } from '@/i18n/useLabels';
import { useAuthStore } from '@/stores/auth-store';
import {
  PriorityBadge,
  InfoRow,
} from './taskCardParts';

export function OperatorReadyCard({ order }: { order: OperatorReadyOrder }) {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const { orderStatus } = useLabels();
  const { data: formData } = useOrderFormData();
  const role = useAuthStore((s) => s.user?.role);
  const canManage = role === 'operator' || role === 'company_admin';
  const assignDelivery = useAssignDeliveryDriver(order.id);
  const confirmCustomerCollect = useConfirmCustomerCollect(order.id);
  const updateLogisticsMode = useUpdateLogisticsMode(order.id);
  const requestStorage = useRequestStorage();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [driverId, setDriverId] = useState('');
  const [scheduledAt, setScheduledAt] = useState('');
  const [notes, setNotes] = useState('');
  const [storageOpen, setStorageOpen] = useState(false);
  const [storageReason, setStorageReason] = useState('');
  const [expectedRetrievalAt, setExpectedRetrievalAt] = useState('');
  const [logisticsConfirm, setLogisticsConfirm] = useState<
    | { kind: 'deliveryMode'; next: 'driver' | 'customer' }
    | { kind: 'customerCollect' }
    | null
  >(null);
  const isScheduled =
    order.status === 'ready_for_delivery' || !!order.deliveryScheduledAt;
  const isCustomerDelivery = (order.deliveryMode ?? 'driver') === 'customer';

  const openDeliveryDialog = () => {
    setDriverId(order.deliveryDriverId ?? '');
    setScheduledAt(toDatetimeLocalValue(order.deliveryScheduledAt));
    setNotes(order.deliveryNotes ?? '');
    setDialogOpen(true);
  };

  const handleSaveDelivery = async () => {
    await assignDelivery.mutateAsync({
      deliveryDriverId: driverId || undefined,
      deliveryScheduledAt: scheduledAt || undefined,
      deliveryNotes: notes || undefined,
      toastIntent: isScheduled ? 'update' : 'schedule',
    });
    setDialogOpen(false);
  };

  const handleRequestStorage = async () => {
    await requestStorage.mutateAsync({
      orderId: order.id,
      storageReason: storageReason || undefined,
      expectedRetrievalAt: expectedRetrievalAt || undefined,
    });
    setStorageOpen(false);
    setStorageReason('');
    setExpectedRetrievalAt('');
  };

  return (
    <Card
      className={orderCardHighlightClass({
        priority: order.priority,
        status: order.status,
      })}
    >
      <CardHeader className="space-y-3 pb-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="text-base">#{order.orderNumber}</CardTitle>
          <div className="flex flex-wrap items-center gap-2">
            {isScheduled && order.deliveryScheduledAt && (
              <TimeCountdownBadge targetAt={order.deliveryScheduledAt} />
            )}
            <PriorityBadge priority={order.priority} />
            <StatusBadge status={order.status} labels={orderStatus} />
          </div>
        </div>
        <div className="space-y-1 text-sm">
          <p className="font-medium">{order.customer?.fullName}</p>
          <p className="text-muted-foreground">{formatPhoneOrDash(order.customer?.phoneNumber)}</p>
          {order.customer?.address && (
            <p className="text-muted-foreground">{order.customer.address}</p>
          )}
        </div>
        <p className="text-sm font-semibold">{formatMoney(order.totalAmount)}</p>
        {order.notes && (
          <InfoRow icon={StickyNote} label={t('common.fields.notes')} value={order.notes} />
        )}
        {isScheduled && (
          <div className="rounded-lg border border-primary/20 bg-primary/5 p-3 text-sm">
            <p className="font-medium text-primary">{t('tasks.operator.scheduledTitle')}</p>
            {order.deliveryScheduledAt && (
              <p className="mt-1 text-muted-foreground">
                {t('tasks.operator.scheduledAt', {
                  date: formatDateTime(order.deliveryScheduledAt),
                })}
              </p>
            )}
            <p className="flex items-center gap-1.5 text-muted-foreground">
              <Truck className="size-3.5 shrink-0" />
              {order.deliveryDriverName
                ? t('tasks.operator.scheduledDriver', { name: order.deliveryDriverName })
                : t('tasks.operator.scheduledDriverUnassigned')}
            </p>
            {order.deliveryNotes && (
              <p className="mt-1 text-muted-foreground">
                {t('tasks.operator.scheduledNotes', { text: order.deliveryNotes })}
              </p>
            )}
          </div>
        )}

        {order.items && order.items.length > 0 && (
          <div className="rounded-lg border bg-muted/30 p-3">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              {t('tasks.operator.itemsTitle')} ({order.itemCount})
            </p>
            <ul className="space-y-1 text-sm">
              {order.items.map((item) => (
                <li key={item.id}>
                  <span className="font-mono text-xs">{item.shortId}</span> · {item.serviceName}
                  {item.rackNumber ? ` · ${t('orderDetail.fields.rack')}: ${item.rackNumber}` : ''}
                </li>
              ))}
            </ul>
          </div>
        )}
      </CardHeader>
      <CardContent className="flex flex-wrap gap-2">
        {canManage &&
          !isCustomerDelivery &&
          (isScheduled ? (
            <Button size="sm" variant="outline" onClick={openDeliveryDialog}>
              {t('common.actions.edit')}
            </Button>
          ) : (
            <Button size="sm" onClick={openDeliveryDialog}>
              {t('tasks.operator.scheduleDelivery')}
            </Button>
          ))}
        {canManage && !isCustomerDelivery && (
          <Button
            size="sm"
            variant="outline"
            disabled={updateLogisticsMode.isPending}
            onClick={() =>
              setLogisticsConfirm({ kind: 'deliveryMode', next: 'customer' })
            }
          >
            <User className="mr-1 size-4" />
            {t('orderDetail.actions.switchToCustomerDelivery')}
          </Button>
        )}
        {canManage && isCustomerDelivery && (
          <>
            <Button
              size="sm"
              onClick={() => setLogisticsConfirm({ kind: 'customerCollect' })}
              disabled={confirmCustomerCollect.isPending}
            >
              <CheckCircle2 className="mr-1 size-4" />
              {confirmCustomerCollect.isPending
                ? t('orderDetail.actions.customerCollecting')
                : t('orderDetail.actions.customerCollect')}
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={updateLogisticsMode.isPending}
              onClick={() =>
                setLogisticsConfirm({ kind: 'deliveryMode', next: 'driver' })
              }
            >
              <Truck className="mr-1 size-4" />
              {t('orderDetail.actions.switchToDriverDelivery')}
            </Button>
          </>
        )}
        {canManage && (
          <Button
            size="sm"
            variant="outline"
            onClick={() => setStorageOpen(true)}
          >
            <Archive className="mr-1 size-4" />
            {t('tasks.warehouse.storeAction')}
          </Button>
        )}
        <Button size="sm" variant="outline" asChild>
          <Link to={`/orders/${order.id}`}>{t('tasks.actions.viewOrder')}</Link>
        </Button>
      </CardContent>

      <Dialog open={storageOpen} onOpenChange={setStorageOpen}>
        <DialogContent className="overflow-x-hidden sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t('tasks.warehouse.storeTitle')}</DialogTitle>
            <DialogDescription>{t('tasks.warehouse.storeHint')}</DialogDescription>
          </DialogHeader>
          <DialogBody className="grid gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">
                {t('tasks.warehouse.reasonLabel')}
              </label>
              <Textarea
                rows={2}
                placeholder={t('tasks.warehouse.reasonPlaceholder')}
                value={storageReason}
                onChange={(e) => setStorageReason(e.target.value)}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">
                {t('tasks.warehouse.expectedLabel')}
              </label>
              <Input
                type="datetime-local"
                value={expectedRetrievalAt}
                onChange={(e) => setExpectedRetrievalAt(e.target.value)}
              />
            </div>
          </DialogBody>
          <DialogFooter>
            <Button variant="outline" onClick={() => setStorageOpen(false)}>
              {t('common.actions.cancel')}
            </Button>
            <Button
              onClick={() => void handleRequestStorage()}
              disabled={requestStorage.isPending}
            >
              {requestStorage.isPending
                ? t('common.actions.saving')
                : t('tasks.warehouse.storeSubmit')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="overflow-x-hidden sm:max-w-md">
          <DialogHeader>
            <DialogTitle>
              {isScheduled
                ? t('tasks.operator.editDialogTitle')
                : t('tasks.operator.scheduleDelivery')}
            </DialogTitle>
            <DialogDescription>
              {isScheduled ? t('tasks.operator.editHint') : t('tasks.operator.scheduleHint')}
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="grid gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">
                {t('tasks.operator.scheduleLabel')}
              </label>
              <Input
                type="datetime-local"
                value={scheduledAt}
                onChange={(e) => setScheduledAt(e.target.value)}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">
                {t('orderDetail.deliveryDialog.driverLabel')}
              </label>
              <select
                className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                value={driverId}
                onChange={(e) => setDriverId(e.target.value)}
              >
                <option value="">{t('common.options.unselected')}</option>
                {formData?.drivers.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.fullName}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">
                {t('orderDetail.deliveryDialog.notesLabel')}
              </label>
              <Textarea
                rows={3}
                placeholder={t('tasks.operator.deliveryNotes')}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
              />
            </div>
          </DialogBody>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>
              {t('common.actions.cancel')}
            </Button>
            <Button onClick={() => void handleSaveDelivery()} disabled={assignDelivery.isPending}>
              {assignDelivery.isPending
                ? t('common.actions.saving')
                : isScheduled
                  ? t('tasks.operator.saveDelivery')
                  : t('orderDetail.deliveryDialog.submit')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={Boolean(logisticsConfirm)}
        onOpenChange={(open) => {
          if (!open) setLogisticsConfirm(null);
        }}
        title={
          logisticsConfirm?.kind === 'customerCollect'
            ? t('orderDetail.confirm.customerCollectTitle')
            : logisticsConfirm?.next === 'customer'
              ? t('orderDetail.confirm.customerDeliveryTitle')
              : t('orderDetail.confirm.driverDeliveryTitle')
        }
        description={
          logisticsConfirm?.kind === 'customerCollect'
            ? t('orderDetail.confirm.customerCollectDesc')
            : logisticsConfirm?.next === 'customer'
              ? t('orderDetail.confirm.customerDeliveryDesc')
              : t('orderDetail.confirm.driverDeliveryDesc')
        }
        confirmLabel={t('common.actions.confirm')}
        confirmVariant="default"
        isLoading={
          updateLogisticsMode.isPending || confirmCustomerCollect.isPending
        }
        onConfirm={() => {
          if (!logisticsConfirm) return;
          if (logisticsConfirm.kind === 'customerCollect') {
            confirmCustomerCollect.mutate(undefined, {
              onSuccess: () => setLogisticsConfirm(null),
            });
            return;
          }
          updateLogisticsMode.mutate(
            { deliveryMode: logisticsConfirm.next },
            { onSuccess: () => setLogisticsConfirm(null) },
          );
        }}
      />
    </Card>
  );
}
