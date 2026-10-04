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
import { useOnValueChange } from '@/hooks/useOnValueChange';
import { useTranslation } from '@/i18n';
import {
  DEFAULT_RATE_EFFECTIVE,
  rateEffectiveValue,
  type RateEffectiveState,
} from '@/modules/payroll';
import { useToggleIncentiveRule, type IncentiveRule, canCorrectToday } from '@/modules/incentives';
import { RateEffectivePicker } from '@/components/payroll/RateEffectivePicker';
import { incentiveEffectiveCopy } from './incentive-copy';
import { IncentivePeriodStartPicker } from './IncentivePeriodStartPicker';

/**
 * To'xtatish / qayta yoqish — tarif kabi «qachondan» bilan. To'xtatish
 * xodimga salbiy, shuning uchun «Bugundan» yonida ogohlantirish turadi
 * (server faqat bugungi xatoni tuzatishda qabul qiladi).
 */
export function IncentiveToggleDialog({
  rule,
  active,
  open,
  onOpenChange,
}: {
  rule: IncentiveRule | null;
  /** `true` — qayta yoqish, `false` — to'xtatish. */
  active: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useTranslation();
  const toggle = useToggleIncentiveRule();
  const [effective, setEffective] = useState<RateEffectiveState>(
    DEFAULT_RATE_EFFECTIVE,
  );
  useOnValueChange(open, (isOpen) => {
    if (isOpen) setEffective(DEFAULT_RATE_EFFECTIVE);
  });
  if (!rule) return null;

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>
            {active ? t('incentives.toggle.resumeTitle') : t('incentives.toggle.pauseTitle')}
          </DialogTitle>
          <DialogDescription>
            {rule.name} —{' '}
            {active ? t('incentives.toggle.resumeHint') : t('incentives.toggle.pauseHint')}
          </DialogDescription>
        </DialogHeader>
        <DialogBody>
          {rule.period === 'day' ? (
            <RateEffectivePicker
              value={effective}
              onChange={setEffective}
              reduction={!active}
              correctable={canCorrectToday(rule)}
              copy={incentiveEffectiveCopy('toggle')}
            />
          ) : (
            // Hafta/oy bo'linmaydi: to'xtatish ham, qayta yoqish ham keyingi
            // davr boshidan — joriy davr oxirigacha hisoblanadi.
            <IncentivePeriodStartPicker
              period={rule.period}
              kind="change"
              value={effective}
              onChange={setEffective}
              reduction={!active}
              correctable={canCorrectToday(rule)}
              label={t(active ? 'incentives.periodStart.labelResume' : 'incentives.periodStart.labelPause')}
            />
          )}
        </DialogBody>
        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t('common.actions.cancel')}
          </Button>
          <Button
            variant={active ? 'default' : 'destructive'}
            disabled={toggle.isPending}
            onClick={async () => {
              await toggle.mutateAsync({
                id: rule.id,
                active,
                effectiveFrom: rateEffectiveValue(effective),
              });
              onOpenChange(false);
            }}
          >
            {active ? t('incentives.actions.resume') : t('incentives.actions.pause')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
