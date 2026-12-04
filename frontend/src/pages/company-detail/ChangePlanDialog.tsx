import { useState } from 'react';
import { ChoiceRow } from '@/components/common';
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
import { MoneyInput } from '@/components/ui/money-input';
import { useTranslation } from '@/i18n';
import { formatMoney } from '@/lib/number-format';
import { useSetCompanyPlan, type CompanyPlan } from '@/modules/entitlements';

const K = 'entitlements';

/** Tarifni almashtirish — oylik summa tarif narxidan taklif qilinadi. */
export function ChangePlanDialog({
  id,
  open,
  onOpenChange,
  plans,
  current,
}: {
  id: string;
  open: boolean;
  onOpenChange: (v: boolean) => void;
  plans: CompanyPlan[];
  current: string;
}) {
  const { t } = useTranslation();
  const save = useSetCompanyPlan(id);
  const currentPlan = plans.find((x) => x.code === current);
  const [code, setCode] = useState(current);
  const [fee, setFee] = useState(
    currentPlan?.monthlyPrice != null ? String(currentPlan.monthlyPrice) : '',
  );
  const pick = (p: CompanyPlan) => {
    setCode(p.code);
    // Summa — taklif: tarif narxi, super admin o'zgartira oladi.
    setFee(p.monthlyPrice != null ? String(p.monthlyPrice) : '');
  };
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t(`${K}.planDialog.title`)}</DialogTitle>
          <DialogDescription>{t(`${K}.planDialog.hint`)}</DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-4">
          <div className="space-y-2" role="radiogroup">
            {plans.map((p) => (
              <ChoiceRow
                key={p.code}
                checked={code === p.code}
                title={p.name}
                hint={t(`${K}.planDialog.option`, {
                  count: p.features.length,
                  price: p.monthlyPrice != null ? formatMoney(p.monthlyPrice) : '—',
                })}
                onSelect={() => pick(p)}
              />
            ))}
          </div>
          <div className="space-y-1.5">
            <p className="text-sm font-medium">{t(`${K}.planDialog.fee`)}</p>
            <MoneyInput value={fee} onChange={setFee} placeholder="0" />
            <p className="text-xs text-muted-foreground">{t(`${K}.planDialog.feeHint`)}</p>
          </div>
        </DialogBody>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t('common.actions.cancel')}
          </Button>
          <Button
            disabled={save.isPending}
            onClick={() =>
              save.mutate(
                { planCode: code, monthlyFee: fee.trim() ? Number(fee) : null },
                { onSuccess: () => onOpenChange(false) },
              )
            }
          >
            {t('common.actions.save')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
