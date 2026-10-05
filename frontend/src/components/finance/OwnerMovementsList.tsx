import { CompactEmpty } from '@/components/finance/CompactEmpty';
import { useState } from 'react';
import { ConfirmDialog } from '@/components/common';
import { UserRound } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { useFormatDate, useTranslation } from '@/i18n';
import { cn, formatMoney } from '@/lib/utils';
import {
  moneyPlaceLabel,
  useCancelOwnerMovement,
  useOwnerMovements,
  type OwnerMovement,
} from '@/modules/money';

/**
 * Rahbar olgan va kiritgan pul tarixi. Bekor qilingan yozuv ro'yxatdan
 * YO'QOLMAYDI — chizilgan holda, kim va nega bekor qilgani bilan qoladi:
 * pul harakatining izi o'chmasligi kerak.
 */
export function OwnerMovementsList() {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const { data: rows = [] } = useOwnerMovements();
  const cancel = useCancelOwnerMovement();
  const [target, setTarget] = useState<OwnerMovement | null>(null);
  const [reason, setReason] = useState('');
  const close = () => {
    setTarget(null);
    setReason('');
  };

  if (!rows.length) {
    return (
      <Card>
        <CompactEmpty icon={UserRound} text={t('cashboxes.owner.empty')} />
      </Card>
    );
  }

  return (
    <>
      <ul className="space-y-2">
        {rows.map((m) => {
          const place = moneyPlaceLabel(m.place);
          const cancelled = !!m.cancelledAt;
          return (
            <li key={m.id}>
              <Card>
                <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4">
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <p
                        className={cn(
                          'text-base font-semibold tabular-nums',
                          cancelled && 'text-muted-foreground line-through',
                        )}
                      >
                        {`${m.kind === 'draw' ? '−' : '+'}${formatMoney(Number(m.amount))}`}
                      </p>
                      <Badge variant={cancelled ? 'muted' : m.kind === 'draw' ? 'warning' : 'success'}>
                        {cancelled ? t('cashboxes.owner.cancelled') : t(`cashboxes.owner.kind.${m.kind}`)}
                      </Badge>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {[t(place.key, place.params), formatDateTime(m.occurredAt), m.note]
                        .filter(Boolean)
                        .join(' · ')}
                    </p>
                    {cancelled ? (
                      <p className="text-xs text-muted-foreground">
                        {[
                          m.cancelledByName
                            ? t('cashboxes.owner.cancelledBy', { name: m.cancelledByName })
                            : null,
                          m.cancelReason,
                        ]
                          .filter(Boolean)
                          .join(' — ')}
                      </p>
                    ) : null}
                  </div>
                  {cancelled ? null : (
                    <Button type="button" variant="ghost" size="sm" onClick={() => setTarget(m)}>
                      {t('cashboxes.cancel')}
                    </Button>
                  )}
                </CardContent>
              </Card>
            </li>
          );
        })}
      </ul>

      <ConfirmDialog
        open={!!target}
        onOpenChange={(o) => !o && close()}
        title={t('cashboxes.owner.cancelTitle')}
        description={
          target ? t('cashboxes.owner.cancelDesc', { amount: formatMoney(Number(target.amount)) }) : ''
        }
        confirmLabel={t('cashboxes.cancel')}
        dismissLabel={t('common.actions.close')}
        confirmDisabled={!reason.trim()}
        isLoading={cancel.isPending}
        onConfirm={() =>
          target && cancel.mutate({ id: target.id, reason: reason.trim() }, { onSuccess: close })
        }
      >
        <Input
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder={t('cashboxes.owner.cancelReasonPlaceholder')}
          aria-label={t('cashboxes.owner.cancelReason')}
          autoFocus
        />
      </ConfirmDialog>
    </>
  );
}
