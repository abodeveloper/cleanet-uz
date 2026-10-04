import { useState } from 'react';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { RateEffectivePicker } from '@/components/payroll/RateEffectivePicker';
import { useOnValueChange } from '@/hooks/useOnValueChange';
import { useTranslation } from '@/i18n';
import { useArchiveIncentiveRule, type IncentiveRule } from '@/modules/incentives';
import { DEFAULT_RATE_EFFECTIVE, type RateEffectiveState } from '@/modules/payroll';
import { IncentivePeriodStartPicker } from './IncentivePeriodStartPicker';
import { incentiveEffectiveCopy } from './incentive-copy';

/**
 * Arxivdan chiqarish — qayta yoqish bilan BIR qoida: «qachondan?» so'raladi
 * va faqat OLDINGA (haftalik/oylikda — davr boshidan). Arxivda turgan
 * davrlar hisoblanmaydi — orqaga qarab rag'bat yozilmaydi. Ilgari chiqarish
 * darhol bo'lar va oylik qoidada butun joriy oy (arxivdagi kunlar ham)
 * hisoblanib ketardi.
 */
export function IncentiveRestoreDialog({
  rule,
  open,
  onOpenChange,
}: {
  rule: IncentiveRule;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useTranslation();
  const archive = useArchiveIncentiveRule();
  const [effective, setEffective] = useState<RateEffectiveState>(DEFAULT_RATE_EFFECTIVE);
  useOnValueChange(open, (isOpen) => {
    if (isOpen) setEffective(DEFAULT_RATE_EFFECTIVE);
  });

  const effectiveFrom =
    effective.mode === 'now' ? 'now' : effective.mode === 'tomorrow' ? 'tomorrow' : effective.date;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{t('incentives.restore.title')}</DialogTitle>
          <DialogDescription>
            {rule.name} — {t('incentives.restore.description')}
          </DialogDescription>
        </DialogHeader>
        <DialogBody>
          {rule.period === 'day' ? (
            <RateEffectivePicker
              value={effective}
              onChange={setEffective}
              copy={{ ...incentiveEffectiveCopy('new'), label: 'incentives.restore.label' }}
            />
          ) : (
            <IncentivePeriodStartPicker
              period={rule.period}
              kind="new"
              value={effective}
              onChange={setEffective}
              label={t('incentives.restore.label')}
            />
          )}
        </DialogBody>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t('common.actions.cancel')}
          </Button>
          <Button
            disabled={archive.isPending || !effectiveFrom}
            onClick={() =>
              archive.mutate(
                { id: rule.id, archived: false, effectiveFrom },
                { onSuccess: () => onOpenChange(false) },
              )
            }
          >
            {t('incentives.restore.confirm')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
