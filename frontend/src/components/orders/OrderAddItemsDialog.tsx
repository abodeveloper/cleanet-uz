import { useState } from 'react';
import {
  useAddOrderItems,
  useConfirmCustomerDropOff,
  type OrderDetail,
} from '@/modules/orders';
import type { OrderFormService } from '@/modules/orders/types/order.types';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useTranslation } from '@/i18n';
import { PickupLinesEditor } from '@/pages/tasks/PickupLinesEditor';
import {
  buildPickupPayload,
  createPickupLine,
} from '@/pages/tasks/pickup-lines';

interface OrderAddItemsDialogProps {
  order: OrderDetail;
  services: OrderFormService[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Mijoz o‘zi olib kelganini tasdiqlash (buyumlar + PENDING_INTAKE). */
  mode?: 'add' | 'customer-dropoff';
}

export function OrderAddItemsDialog({
  order,
  services,
  open,
  onOpenChange,
  mode = 'add',
}: OrderAddItemsDialogProps) {
  const { t } = useTranslation();
  const addItems = useAddOrderItems(order.id);
  const customerDropOff = useConfirmCustomerDropOff(order.id);
  const [lines, setLines] = useState([createPickupLine()]);

  const isDropOff = mode === 'customer-dropoff';
  const mutation = isDropOff ? customerDropOff : addItems;
  const payload = buildPickupPayload(lines);
  const canSubmit = payload.length > 0;

  const handleOpenChange = (next: boolean) => {
    if (!next) {
      setLines([createPickupLine()]);
    }
    onOpenChange(next);
  };

  const handleSubmit = async () => {
    if (!canSubmit) return;
    await mutation.mutateAsync(payload);
    handleOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {isDropOff
              ? t('orderDetail.customerDropoff.title')
              : t('orderDetail.addItems.title')}
          </DialogTitle>
          <DialogDescription>
            {isDropOff
              ? t('orderDetail.customerDropoff.description')
              : t('orderDetail.addItems.description')}
          </DialogDescription>
        </DialogHeader>

        <DialogBody>
          <PickupLinesEditor
            lines={lines}
            services={services}
            onChange={setLines}
            disabled={mutation.isPending}
            hideHeader
            servicePriceOverrides={order.servicePriceOverrides}
          />
        </DialogBody>
        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            onClick={() => handleOpenChange(false)}
            disabled={mutation.isPending}
          >
            {t('common.actions.cancel')}
          </Button>
          <Button
            type="button"
            onClick={handleSubmit}
            disabled={mutation.isPending || !canSubmit}
          >
            {mutation.isPending
              ? isDropOff
                ? t('orderDetail.customerDropoff.submitting')
                : t('orderDetail.addItems.submitting')
              : isDropOff
                ? t('orderDetail.customerDropoff.submit')
                : t('orderDetail.addItems.submit')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
