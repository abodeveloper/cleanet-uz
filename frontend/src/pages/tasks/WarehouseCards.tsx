import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Archive, Truck, Calendar, Clock, StickyNote } from 'lucide-react';
import {
  type WarehouseOrder,
  useConfirmStorage,
  useUpdateStorage,
  useAssignDeliveryDriver,
  useOrderFormData,
} from '@/modules/orders';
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
import { TimeCountdownBadge } from '@/components/common';
import { PriorityBadge } from './TaskCards';
import { formatPhoneOrDash } from '@/lib/phone';
import { toDatetimeLocalValue } from '@/lib/format-date';
import { formatMoney, orderCardHighlightClass } from '@/lib/utils';
import { useTranslation, useFormatDate } from '@/i18n';
import { useLabels } from '@/i18n/useLabels';
import { useAuthStore } from '@/stores/auth-store';

export function WarehouseCard({ order }: { order: WarehouseOrder }) {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const { orderStatus } = useLabels();
  const role = useAuthStore((s) => s.user?.role);
  const { data: formData } = useOrderFormData();

  const confirmStorage = useConfirmStorage();
  const updateStorage = useUpdateStorage();
  const assignDelivery = useAssignDeliveryDriver(order.id);

  const isPending = order.status === 'pending_storage';
  const isStored = order.status === 'in_storage';
  const canManage = role === 'operator' || role === 'company_admin';
  const canConfirm = role === 'packager' || role === 'company_admin';

  const [confirmOpen, setConfirmOpen] = useState(false);
  const [warehouseLocation, setWarehouseLocation] = useState('');
  const [confirmExpected, setConfirmExpected] = useState('');

  const [updateOpen, setUpdateOpen] = useState(false);
  const [editLocation, setEditLocation] = useState('');
  const [editReason, setEditReason] = useState('');
  const [editExpected, setEditExpected] = useState('');

  const [scheduleOpen, setScheduleOpen] = useState(false);
  const [driverId, setDriverId] = useState('');
  const [scheduledAt, setScheduledAt] = useState('');
  const [deliveryNotes, setDeliveryNotes] = useState('');

  const openConfirm = () => {
    setWarehouseLocation(order.warehouseLocation ?? '');
    setConfirmExpected(toDatetimeLocalValue(order.expectedRetrievalAt));
    setConfirmOpen(true);
  };

  const openUpdate = () => {
    setEditLocation(order.warehouseLocation ?? '');
    setEditReason(order.storageReason ?? '');
    setEditExpected(toDatetimeLocalValue(order.expectedRetrievalAt));
    setUpdateOpen(true);
  };

  const handleConfirm = async () => {
    await confirmStorage.mutateAsync({
      orderId: order.id,
      warehouseLocation,
      expectedRetrievalAt: confirmExpected || undefined,
    });
    setConfirmOpen(false);
  };

  const handleUpdate = async () => {
    await updateStorage.mutateAsync({
      orderId: order.id,
      warehouseLocation: editLocation || undefined,
      storageReason: editReason || undefined,
      expectedRetrievalAt: editExpected || undefined,
    });
    setUpdateOpen(false);
  };

  const handleSchedule = async () => {
    await assignDelivery.mutateAsync({
      deliveryDriverId: driverId || undefined,
      deliveryScheduledAt: scheduledAt || undefined,
      deliveryNotes: deliveryNotes || undefined,
      toastIntent: 'schedule',
    });
    setScheduleOpen(false);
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
            {order.expectedRetrievalAt && (
              <TimeCountdownBadge
                targetAt={order.expectedRetrievalAt}
                soonThresholdMs={24 * 3600000}
              />
            )}
            <PriorityBadge priority={order.priority} />
            <StatusBadge status={order.status} labels={orderStatus} />
          </div>
        </div>
        <div className="space-y-1 text-sm">
          <p className="font-medium">{order.customer?.fullName}</p>
          <p className="text-muted-foreground">
            {formatPhoneOrDash(order.customer?.phoneNumber)}
          </p>
          {order.customer?.address && (
            <p className="text-muted-foreground">{order.customer.address}</p>
          )}
        </div>
        <p className="text-sm font-semibold">{formatMoney(order.totalAmount)}</p>

        <div className="space-y-1.5 rounded-lg border border-muted bg-muted/30 p-3 text-sm">
          {order.warehouseLocation && (
            <p className="flex items-center gap-1.5">
              <Archive className="size-3.5 shrink-0 text-muted-foreground" />
              <span className="font-medium">
                {t('tasks.warehouse.locationLabel')}:
              </span>{' '}
              {order.warehouseLocation}
            </p>
          )}
          {order.storedAt && (
            <p className="flex items-center gap-1.5 text-muted-foreground">
              <Clock className="size-3.5 shrink-0" />
              {t('tasks.warehouse.storedAt', {
                date: formatDateTime(order.storedAt),
              })}
            </p>
          )}
          {order.expectedRetrievalAt && (
            <p className="flex items-center gap-1.5 text-muted-foreground">
              <Calendar className="size-3.5 shrink-0" />
              {t('tasks.warehouse.expectedAt', {
                date: formatDateTime(order.expectedRetrievalAt),
              })}
            </p>
          )}
          {order.storageReason && (
            <p className="flex items-center gap-1.5 text-muted-foreground">
              <StickyNote className="size-3.5 shrink-0" />
              {order.storageReason}
            </p>
          )}
          {order.storedByName && (
            <p className="text-xs text-muted-foreground">
              {t('tasks.warehouse.storedBy', { name: order.storedByName })}
            </p>
          )}
          {isPending && (
            <p className="text-xs font-medium text-amber-600">
              {t('tasks.warehouse.awaitingPackager')}
            </p>
          )}
        </div>

        {order.items && order.items.length > 0 && (
          <div className="rounded-lg border bg-muted/30 p-3">
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              {t('tasks.operator.itemsTitle')} ({order.itemCount})
            </p>
            <ul className="space-y-1 text-sm">
              {order.items.map((item) => (
                <li key={item.id}>
                  <span className="font-mono text-xs">{item.shortId}</span> ·{' '}
                  {item.serviceName}
                </li>
              ))}
            </ul>
          </div>
        )}
      </CardHeader>
      <CardContent className="flex flex-wrap gap-2">
        {isPending && canConfirm && (
          <Button size="sm" onClick={openConfirm}>
            <Archive className="mr-1 size-4" />
            {t('tasks.warehouse.confirmAction')}
          </Button>
        )}
        {isStored && canManage && (
          <Button size="sm" onClick={() => setScheduleOpen(true)}>
            <Truck className="mr-1 size-4" />
            {t('tasks.warehouse.scheduleAction')}
          </Button>
        )}
        {(isStored || isPending) && (canManage || canConfirm) && (
          <Button size="sm" variant="outline" onClick={openUpdate}>
            {t('tasks.warehouse.updateAction')}
          </Button>
        )}
        <Button size="sm" variant="outline" asChild>
          <Link to={`/orders/${order.id}`}>{t('tasks.actions.viewOrder')}</Link>
        </Button>
      </CardContent>

      {/* Qadoqlovchi: skladga joyladim */}
      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent className="overflow-x-hidden sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t('tasks.warehouse.confirmTitle')}</DialogTitle>
            <DialogDescription>
              {t('tasks.warehouse.confirmHint')}
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="grid gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">
                {t('tasks.warehouse.locationLabel')}
              </label>
              <Input
                placeholder={t('tasks.warehouse.locationPlaceholder')}
                value={warehouseLocation}
                onChange={(e) => setWarehouseLocation(e.target.value)}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">
                {t('tasks.warehouse.expectedLabel')}
              </label>
              <Input
                type="datetime-local"
                value={confirmExpected}
                onChange={(e) => setConfirmExpected(e.target.value)}
              />
            </div>
          </DialogBody>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmOpen(false)}>
              {t('common.actions.cancel')}
            </Button>
            <Button
              onClick={() => void handleConfirm()}
              disabled={confirmStorage.isPending || !warehouseLocation.trim()}
            >
              {confirmStorage.isPending
                ? t('common.actions.saving')
                : t('tasks.warehouse.confirmSubmit')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Ombor ma'lumotini yangilash */}
      <Dialog open={updateOpen} onOpenChange={setUpdateOpen}>
        <DialogContent className="overflow-x-hidden sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t('tasks.warehouse.updateTitle')}</DialogTitle>
            <DialogDescription>{t('tasks.warehouse.updateHint')}</DialogDescription>
          </DialogHeader>
          <DialogBody className="grid gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">
                {t('tasks.warehouse.locationLabel')}
              </label>
              <Input
                placeholder={t('tasks.warehouse.locationPlaceholder')}
                value={editLocation}
                onChange={(e) => setEditLocation(e.target.value)}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">
                {t('tasks.warehouse.expectedLabel')}
              </label>
              <Input
                type="datetime-local"
                value={editExpected}
                onChange={(e) => setEditExpected(e.target.value)}
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">
                {t('tasks.warehouse.reasonLabel')}
              </label>
              <Textarea
                rows={2}
                placeholder={t('tasks.warehouse.reasonPlaceholder')}
                value={editReason}
                onChange={(e) => setEditReason(e.target.value)}
              />
            </div>
          </DialogBody>
          <DialogFooter>
            <Button variant="outline" onClick={() => setUpdateOpen(false)}>
              {t('common.actions.cancel')}
            </Button>
            <Button
              onClick={() => void handleUpdate()}
              disabled={updateStorage.isPending}
            >
              {updateStorage.isPending
                ? t('common.actions.saving')
                : t('common.actions.save')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Skladdan olib yetkazishni rejalashtirish */}
      <Dialog open={scheduleOpen} onOpenChange={setScheduleOpen}>
        <DialogContent className="overflow-x-hidden sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t('tasks.warehouse.scheduleTitle')}</DialogTitle>
            <DialogDescription>
              {t('tasks.warehouse.scheduleHint')}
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
                rows={2}
                placeholder={t('tasks.operator.deliveryNotes')}
                value={deliveryNotes}
                onChange={(e) => setDeliveryNotes(e.target.value)}
              />
            </div>
          </DialogBody>
          <DialogFooter>
            <Button variant="outline" onClick={() => setScheduleOpen(false)}>
              {t('common.actions.cancel')}
            </Button>
            <Button
              onClick={() => void handleSchedule()}
              disabled={assignDelivery.isPending}
            >
              {assignDelivery.isPending
                ? t('common.actions.saving')
                : t('orderDetail.deliveryDialog.submit')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
