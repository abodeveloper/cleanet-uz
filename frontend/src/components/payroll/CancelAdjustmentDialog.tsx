import { useState } from 'react';
import { ConfirmDialog } from '@/components/common';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { formatMoney } from '@/lib/utils';
import { useTranslation } from '@/i18n';

/**
 * Mukofot/jarimani BEKOR QILISH — sabab majburiy.
 *
 * O'chirishdan farqi oynaning o'zida aytiladi: yozuv tarixda qoladi, pul
 * esa BUGUN qaytadi (o'tgan oy ko'chirmasi o'zgarmaydi). Muhrlangan oy va
 * tizim yozgan jarimaning yagona yo'li (backend `adjustment-removal.ts`).
 */
export function CancelAdjustmentDialog({
  target,
  onOpenChange,
  onConfirm,
  isLoading,
}: {
  target: { kind: 'bonus' | 'penalty'; amount: number } | null;
  onOpenChange: (open: boolean) => void;
  onConfirm: (reason: string) => Promise<void> | void;
  isLoading?: boolean;
}) {
  const { t } = useTranslation();
  const [reason, setReason] = useState('');
  const kind = target?.kind ?? 'penalty';
  const valid = reason.trim().length >= 3;

  return (
    <ConfirmDialog
      open={target !== null}
      onOpenChange={(open) => {
        if (!open) setReason('');
        onOpenChange(open);
      }}
      title={
        kind === 'bonus'
          ? t('payroll.cancelAdjustment.titleBonus')
          : t('payroll.cancelAdjustment.titlePenalty')
      }
      description={
        kind === 'bonus'
          ? t('payroll.cancelAdjustment.descBonus', {
              amount: formatMoney(target?.amount ?? 0),
            })
          : t('payroll.cancelAdjustment.descPenalty', {
              amount: formatMoney(target?.amount ?? 0),
            })
      }
      // Ikki tugma ham «Bekor qilish» bo'lib qolmasin: yopish — «Yopish».
      dismissLabel={t('common.actions.close')}
      confirmLabel={
        kind === 'bonus'
          ? t('payroll.cancelAdjustment.titleBonus')
          : t('payroll.cancelAdjustment.titlePenalty')
      }
      confirmDisabled={!valid}
      isLoading={isLoading}
      onConfirm={async () => {
        if (!valid) return;
        await onConfirm(reason.trim());
        setReason('');
      }}
    >
      <div className="space-y-1.5">
        <Label htmlFor="cancel-adjustment-reason">
          {t('payroll.cancelAdjustment.reasonLabel')}
        </Label>
        <Textarea
          id="cancel-adjustment-reason"
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder={t('payroll.cancelAdjustment.reasonPlaceholder')}
          rows={3}
          autoFocus
        />
      </div>
    </ConfirmDialog>
  );
}
