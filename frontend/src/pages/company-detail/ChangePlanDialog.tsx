import { useState } from 'react';
import { Banknote } from 'lucide-react';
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
import { useTranslation } from '@/i18n';
import { cn } from '@/lib/utils';
import { formatMoney } from '@/lib/number-format';
import { useSetCompanyPlan, type CompanyPlan } from '@/modules/entitlements';

const K = 'entitlements';

/**
 * Tarifni almashtirish. Oylik to'lov bu yerda KIRITILMAYDI — faqat so'z bilan
 * aytiladi, nima bo'lishi (2026-12-05, egasi: oylik to'lov ikki oynada —
 * «tushunarsiz»). Ilgari maydon tarif narxidan to'ldirilardi: narxsiz tarifda
 * u bo'sh turardi va «Saqlash» kelishilgan summani o'chirib yuborardi.
 * Summaning yagona joyi — «Obuna shartlari» → «Tahrirlash».
 * Qoida: o'sha tarif yoki narxsiz tarif — summa o'zgarmaydi; narxli boshqa
 * tarif — summa uning narxiga o'tadi (server ham shunday qiladi).
 */
export function ChangePlanDialog({
  id,
  open,
  onOpenChange,
  plans,
  current,
  currentFee,
}: {
  id: string;
  open: boolean;
  onOpenChange: (v: boolean) => void;
  plans: CompanyPlan[];
  current: string;
  /** Hozirgi kelishilgan oylik to'lov (`null` — kiritilmagan). */
  currentFee: string | null;
}) {
  const { t } = useTranslation();
  const save = useSetCompanyPlan(id);
  const [code, setCode] = useState(current);
  const picked = plans.find((x) => x.code === code);
  const nextFee =
    code !== current && picked?.monthlyPrice != null
      ? String(picked.monthlyPrice)
      : currentFee;
  const changes = nextFee !== currentFee && Number(nextFee) !== Number(currentFee);
  const feeLine = changes
    ? t(`${K}.planDialog.feeChange`, {
        fee: formatMoney(nextFee ?? 0),
        current: currentFee ? formatMoney(currentFee) : '—',
      })
    : currentFee
      ? t(`${K}.planDialog.feeKeep`, { fee: formatMoney(currentFee) })
      : t(`${K}.planDialog.feeNone`);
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
                hint={
                  p.monthlyPrice != null
                    ? t(`${K}.planDialog.option`, {
                        count: p.features.length,
                        price: formatMoney(p.monthlyPrice),
                      })
                    : t(`${K}.planDialog.optionNoPrice`, { count: p.features.length })
                }
                onSelect={() => setCode(p.code)}
              />
            ))}
          </div>
          <div
            className={cn(
              'flex items-start gap-3 rounded-xl p-3 text-sm',
              changes ? 'bg-amber-500/10' : 'bg-muted/50',
            )}
          >
            <Banknote
              className={cn(
                'mt-0.5 size-4 shrink-0',
                changes ? 'text-amber-600 dark:text-amber-300' : 'text-emerald-600 dark:text-emerald-300',
              )}
              aria-hidden
            />
            <div>
              <p className="font-medium">{feeLine}</p>
              {(currentFee || changes) && (
                <p className="mt-0.5 text-xs text-muted-foreground">{t(`${K}.planDialog.feeWhere`)}</p>
              )}
            </div>
          </div>
        </DialogBody>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t('common.actions.cancel')}
          </Button>
          <Button
            disabled={save.isPending || code === current}
            onClick={() =>
              save.mutate(
                // Summa doim aniq yuboriladi — server o'zi taxmin qilmasin.
                { planCode: code, monthlyFee: nextFee != null ? Number(nextFee) : null },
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
