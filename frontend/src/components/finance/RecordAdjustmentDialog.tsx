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
import { useRecordAdjustment } from '@/modules/payroll';
import { manualPenaltyTypesForRole } from '@/lib/penalty-types';
import type { PenaltyTypeId } from '@/modules/payroll/penalty-type-ids';
import { useTranslation } from '@/i18n';

export interface AdjustmentStaffOption {
  id: string;
  fullName: string;
  role: string;
}

/**
 * Mukofot YOKI jarima — bitta tur uchun alohida oyna.
 *
 * Ikkalasini bitta select'da aralashtirish chalkashtirardi: yo'qotish
 * ishidan ochilganda ham «Mukofot» ko'rinib qolar, xodim hisobida ham
 * odam noto'g'ri tur tanlashi mumkin edi. Kirish nuqtasi turini
 * belgilaydi (`kind`), oyna ichida almashtirish YO'Q.
 */
interface RecordAdjustmentDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Qaysi yozuv — tugmadan keladi, oyna ichida o'zgarmaydi. */
  kind: 'bonus' | 'penalty';
  /**
   * Aniq xodim (hisob sahifasi / jamoa a'zosi). `staffOptions` berilsa
   * ixtiyoriy — odam oynada tanlanadi.
   */
  workerId?: string;
  workerName?: string;
  workerRole?: string;
  /** Lavozimning o'qiladigan nomi (ism yonida ko'rsatiladi). */
  workerRoleLabel?: string;
  /**
   * Yo'qotish ishidan: xodimni oyna ICHIDA tanlash. Tashqi select
   * tovon bilan bir xil joylashuvni buzardi.
   */
  staffOptions?: AdjustmentStaffOption[];
  /** Rol kodini o'qiladigan nomga aylantirish (`staffOptions` uchun). */
  roleLabel?: (role: string) => string;
  /**
   * Jarima qaysi buyumga tegishli. Yo'qolgan buyum sahifasidan ochilganda
   * beriladi — aynan shu yozuvni buyumga bog'laydi va yo'qotish hisobotida
   * tovon bilan yonma-yon ko'rsatadi.
   */
  orderItemId?: string;
  /** Ochilganda tanlab qo'yiladigan jarima turi (masalan «yo'qolgan buyum»). */
  defaultPenaltyType?: PenaltyTypeId;
  /**
   * Tur QOTILGAN — yo'qotish ishidan ochilganda. Select chalkashtirardi:
   * «Intizom» tanlash mumkin bo'lib ko'rinardi, holbuki bu yerda faqat
   * yo'qolgan buyum jarimasi yoziladi (tovon kategoriyasi qotilgandek).
   */
  lockPenaltyType?: boolean;
}

export function RecordAdjustmentDialog({
  open,
  onOpenChange,
  kind,
  workerId: fixedWorkerId,
  workerName: fixedWorkerName,
  workerRole: fixedWorkerRole,
  workerRoleLabel: fixedWorkerRoleLabel,
  staffOptions,
  roleLabel,
  orderItemId,
  defaultPenaltyType,
  lockPenaltyType = false,
}: RecordAdjustmentDialogProps) {
  const { t } = useTranslation();
  const record = useRecordAdjustment();
  const pickStaff = (staffOptions?.length ?? 0) > 0;
  const lockedType =
    lockPenaltyType && defaultPenaltyType ? defaultPenaltyType : null;

  const [pickedWorkerId, setPickedWorkerId] = useState('');
  const [amount, setAmount] = useState('');
  const [penaltyType, setPenaltyType] = useState<PenaltyTypeId>(
    defaultPenaltyType ?? 'other',
  );
  const [note, setNote] = useState('');
  const [paidInCash, setPaidInCash] = useState(true);

  const selected = pickStaff
    ? staffOptions!.find((s) => s.id === pickedWorkerId)
    : null;
  const workerId = pickStaff ? (selected?.id ?? '') : (fixedWorkerId ?? '');
  const workerName = pickStaff
    ? (selected?.fullName ?? '')
    : (fixedWorkerName ?? '');
  const workerRole = pickStaff
    ? (selected?.role ?? '')
    : (fixedWorkerRole ?? '');
  const workerRoleLabel = pickStaff
    ? workerRole
      ? (roleLabel?.(workerRole) ?? workerRole)
      : ''
    : fixedWorkerRoleLabel;

  const penaltyOptions = manualPenaltyTypesForRole(workerRole || 'other');
  const effectivePenaltyType = lockedType ?? penaltyType;

  useOnValueChange(open, (isOpen) => {
    if (!isOpen) return;
    setPickedWorkerId(fixedWorkerId ?? '');
    setAmount('');
    setPenaltyType(
      defaultPenaltyType ??
        manualPenaltyTypesForRole(fixedWorkerRole || 'other')[0] ??
        'other',
    );
    setNote('');
    setPaidInCash(true);
  });

  const pickWorker = (id: string) => {
    setPickedWorkerId(id);
    if (lockedType) return;
    const role = staffOptions?.find((s) => s.id === id)?.role ?? '';
    const options = manualPenaltyTypesForRole(role || 'other');
    setPenaltyType((prev) =>
      options.includes(prev) ? prev : (options[0] ?? 'other'),
    );
  };

  const handleSubmit = async () => {
    const n = Number(amount);
    if (!workerId || !n || n <= 0) return;
    if (note.trim().length < 2) return;
    await record.mutateAsync({
      workerId,
      type: kind,
      amount: n,
      note: note.trim(),
      ...(kind === 'penalty' ? { penaltyType: effectivePenaltyType } : {}),
      ...(orderItemId && kind === 'penalty' ? { orderItemId } : {}),
      paidInCash: kind === 'bonus' ? paidInCash : false,
    });
    onOpenChange(false);
  };

  const who = [workerRoleLabel, workerName].filter(Boolean).join(' · ');
  const description =
    kind === 'bonus'
      ? t('payroll.adjustment.descriptionBonus')
      : lockedType === 'lost_item'
        ? t('payroll.adjustment.descriptionLostItem')
        : t('payroll.adjustment.descriptionPenalty');

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {kind === 'bonus'
              ? t('payroll.adjustment.titleBonus')
              : lockedType === 'lost_item'
                ? t('payroll.adjustment.titleLostItem')
                : t('payroll.adjustment.titlePenalty')}
          </DialogTitle>
          <DialogDescription>
            {pickStaff ? (
              description
            ) : (
              <>
                <span className="font-medium text-foreground">
                  {who || workerName}
                </span>
                {' — '}
                {description}
              </>
            )}
          </DialogDescription>
        </DialogHeader>

        <DialogBody className="space-y-4">
          {pickStaff ? (
            <div>
              <Label className="mb-1.5">{t('losses.detail.penaltyTo')}</Label>
              <Select
                value={pickedWorkerId || undefined}
                onValueChange={pickWorker}
              >
                <SelectTrigger>
                  <SelectValue
                    placeholder={t('losses.actions.selectPenaltyWorker')}
                  />
                </SelectTrigger>
                <SelectContent>
                  {staffOptions!.map((staff) => {
                    const label = roleLabel?.(staff.role) ?? staff.role;
                    return (
                      <SelectItem key={staff.id} value={staff.id}>
                        {staff.fullName}
                        {staff.role ? ` · ${label}` : ''}
                      </SelectItem>
                    );
                  })}
                </SelectContent>
              </Select>
            </div>
          ) : null}

          {kind === 'penalty' ? (
            <div>
              <Label className="mb-1.5">{t('penaltyTypes.label')}</Label>
              {lockedType ? (
                <>
                  <p className="rounded-md bg-muted/80 px-3 py-2.5 text-sm font-medium">
                    {t(`penaltyTypes.${lockedType}` as 'penaltyTypes.other')}
                  </p>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {t(
                      `penaltyTypes.hints.${lockedType}` as 'penaltyTypes.hints.other',
                    )}
                  </p>
                </>
              ) : (
                <>
                  <Select
                    value={penaltyType}
                    onValueChange={(v) => setPenaltyType(v as PenaltyTypeId)}
                    disabled={pickStaff && !workerRole}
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
                </>
              )}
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
              placeholder={
                kind === 'bonus'
                  ? t('payroll.adjustment.notePlaceholderBonus')
                  : t('payroll.adjustment.notePlaceholderPenalty')
              }
            />
            <p className="mt-1 text-xs text-muted-foreground">
              {t('payroll.adjustment.noteHint')}
            </p>
          </div>

          {kind === 'bonus' ? (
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
              !workerId ||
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
