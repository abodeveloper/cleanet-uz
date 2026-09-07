import { useState } from 'react';
import { Loader2 } from 'lucide-react';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useOnValueChange } from '@/hooks/useOnValueChange';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { MoneyInput } from '@/components/ui/money-input';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useRecordAdjustment, type AdjustmentType } from '@/modules/payroll';
import { manualPenaltyTypesForRole } from '@/lib/penalty-types';
import type { PenaltyTypeId } from '@/modules/payroll/penalty-type-ids';
import { useTranslation } from '@/i18n';

interface RecordAdjustmentDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  workerId: string;
  workerName: string;
  workerRole: string;
  /**
   * Jarima qaysi buyumga tegishli. Yo'qolgan buyum sahifasidan ochilganda
   * beriladi — aynan shu yozuvni buyumga bog'laydi va yo'qotish hisobotida
   * tovon bilan yonma-yon ko'rsatadi.
   */
  orderItemId?: string;
  /** Ochilganda tanlab qo'yiladigan tur (masalan «yo'qolgan buyum»). */
  defaultPenaltyType?: PenaltyTypeId;
}

export function RecordAdjustmentDialog({
  open,
  onOpenChange,
  workerId,
  workerName,
  workerRole,
  orderItemId,
  defaultPenaltyType,
}: RecordAdjustmentDialogProps) {
  const { t } = useTranslation();
  const record = useRecordAdjustment();
  const penaltyOptions = manualPenaltyTypesForRole(workerRole);
  const [amount, setAmount] = useState('');
  const [type, setType] = useState<AdjustmentType>(
    defaultPenaltyType ? 'penalty' : 'bonus',
  );
  const [penaltyType, setPenaltyType] = useState<PenaltyTypeId>(
    defaultPenaltyType ?? penaltyOptions[0] ?? 'other',
  );
  const [note, setNote] = useState('');
  const [paidInCash, setPaidInCash] = useState(true);

  // Dialog ochilganda forma tozalanadi.
  useOnValueChange(open, (isOpen) => {
    if (!isOpen) return;
    setAmount('');
    setType(defaultPenaltyType ? 'penalty' : 'bonus');
    setPenaltyType(penaltyOptions[0] ?? 'other');
    setNote('');
    setPaidInCash(true);
  });

  const handleSubmit = async () => {
    const n = Number(amount);
    if (!n || n <= 0) return;
    if (note.trim().length < 2) return;
    await record.mutateAsync({
      workerId,
      type,
      amount: n,
      note: note.trim(),
      ...(type === 'penalty' ? { penaltyType } : {}),
      // Buyumga bog'lanish — yo'qotish hisoboti shunga tayanadi.
      ...(orderItemId && type === 'penalty' ? { orderItemId } : {}),
      paidInCash: type === 'bonus' ? paidInCash : false,
    });
    onOpenChange(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t('payroll.adjustment.title')}</DialogTitle>
          <DialogDescription>
            {workerName} — {t('payroll.adjustment.description')}
          </DialogDescription>
        </DialogHeader>

        <DialogBody className="space-y-4">
          <div>
            <Label className="mb-1.5">{t('payroll.adjustment.type')}</Label>
            <Select
              value={type}
              onValueChange={(v) => {
                const next = v as AdjustmentType;
                setType(next);
                if (next === 'bonus') setPaidInCash(true);
              }}
            >
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="bonus">
                  {t('payroll.adjustment.bonus')}
                </SelectItem>
                <SelectItem value="penalty">
                  {t('payroll.adjustment.penalty')}
                </SelectItem>
              </SelectContent>
            </Select>
          </div>

          {type === 'penalty' ? (
            <div>
              <Label className="mb-1.5">{t('penaltyTypes.label')}</Label>
              <Select
                value={penaltyType}
                onValueChange={(v) => setPenaltyType(v as PenaltyTypeId)}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {penaltyOptions.map((id) => (
                    <SelectItem key={id} value={id}>
                      {t(`penaltyTypes.${id}` as 'penaltyTypes.other')}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="mt-1 text-xs text-muted-foreground">
                {t(
                  `penaltyTypes.hints.${penaltyType}` as 'penaltyTypes.hints.other',
                )}
              </p>
            </div>
          ) : null}

          <div>
            <Label className="mb-1.5">{t('payroll.adjustment.amount')}</Label>
            <MoneyInput value={amount} onChange={setAmount} />
          </div>

          <div>
            <Label className="mb-1.5">{t('payroll.adjustment.note')}</Label>
            <Input
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder={t('payroll.adjustment.notePlaceholder')}
            />
            <p className="mt-1 text-xs text-muted-foreground">
              {t('payroll.adjustment.noteHint')}
            </p>
          </div>

          {type === 'bonus' ? (
            <label className="flex items-start gap-2.5 rounded-lg border border-border px-3 py-2.5 text-sm select-none">
              <Checkbox
                className="mt-0.5"
                checked={paidInCash}
                onChange={(e) => setPaidInCash(e.target.checked)}
              />
              <span>
                <span className="font-medium">
                  {t('payroll.adjustment.paidInCash')}
                </span>
                <span className="mt-0.5 block text-xs text-muted-foreground">
                  {t('payroll.adjustment.paidInCashHint')}
                </span>
              </span>
            </label>
          ) : null}
        </DialogBody>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t('common.actions.cancel')}
          </Button>
          <Button
            onClick={handleSubmit}
            disabled={
              record.isPending ||
              !Number(amount) ||
              note.trim().length < 2
            }
          >
            {record.isPending ? (
              <Loader2 className="size-4 animate-spin" />
            ) : (
              t('common.actions.save')
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
