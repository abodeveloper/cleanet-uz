import { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { ImageUpload } from '@/components/common';
import { Button } from '@/components/ui/button';
import { MoneyInput } from '@/components/ui/money-input';
import { useUploadPaymentReceipt } from '@/modules/payments';
import type { TenderLineData } from '@/modules/orders';
import { useLabels } from '@/i18n/useLabels';
import { useTranslation } from '@/i18n';
import { formatMoney } from '@/lib/utils';
import { cn } from '@/lib/utils';

const METHODS = ['cash', 'click', 'terminal'] as const;

interface TenderLinesInputProps {
  value: TenderLineData[];
  onChange: (lines: TenderLineData[]) => void;
  /** To'lanishi mumkin bo'lgan qoldiq — "qolgan" ni ko'rsatish va tekshirish uchun. */
  remaining: number;
  disabled?: boolean;
}

/**
 * Aralash to'lov kiritish bloki: har bir usul (naqd/click/terminal) uchun alohida
 * qator (summa + click/terminal bo'lsa chek). Bir usul faqat bir marta. Yig'indi
 * va qolgan summa ko'rsatiladi. Chek yuklash ichida boshqariladi.
 */
export function TenderLinesInput({
  value,
  onChange,
  remaining,
  disabled,
}: TenderLinesInputProps) {
  const { t } = useTranslation();
  const { paymentMethods } = useLabels();
  const uploadReceipt = useUploadPaymentReceipt();
  const [uploadingIdx, setUploadingIdx] = useState<number | null>(null);

  const usedMethods = new Set(value.map((l) => l.paymentMethod));
  const sum = value.reduce((s, l) => s + (Number(l.amount) || 0), 0);
  const left = Math.max(0, remaining - sum);
  const over = sum > remaining + 0.01;

  const update = (i: number, patch: Partial<TenderLineData>) =>
    onChange(value.map((l, idx) => (idx === i ? { ...l, ...patch } : l)));
  const remove = (i: number) => onChange(value.filter((_, idx) => idx !== i));
  const add = () => {
    const next = METHODS.find((m) => !usedMethods.has(m)) ?? 'cash';
    onChange([
      ...value,
      { paymentMethod: next, amount: left > 0 ? String(left) : '', receiptUrl: null },
    ]);
  };

  const handleFile = (i: number, file: File) => {
    setUploadingIdx(i);
    uploadReceipt.mutate(file, {
      onSuccess: (url) => update(i, { receiptUrl: url }),
      onSettled: () => setUploadingIdx(null),
    });
  };

  return (
    <div className="space-y-3">
      {value.map((line, i) => {
        const options = paymentMethods.filter(
          (m) => m.value === line.paymentMethod || !usedMethods.has(m.value),
        );
        const isCash = line.paymentMethod === 'cash';
        return (
          <div key={i} className="space-y-2 rounded-lg border border-border/60 p-3">
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <select
                value={line.paymentMethod}
                onChange={(e) =>
                  update(i, {
                    paymentMethod: e.target.value as (typeof METHODS)[number],
                    receiptUrl: null,
                  })
                }
                disabled={disabled}
                className="h-11 w-full rounded-md border border-input bg-background px-2 text-sm sm:w-auto sm:shrink-0"
              >
                {options.map((m) => (
                  <option key={m.value} value={m.value}>
                    {m.label}
                  </option>
                ))}
              </select>
              <MoneyInput
                value={line.amount}
                onChange={(v) => update(i, { amount: v })}
                placeholder={t('common.fields.paymentAmount')}
                disabled={disabled}
                className="w-full sm:flex-1"
              />
              {value.length > 1 && (
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="shrink-0 text-muted-foreground"
                  onClick={() => remove(i)}
                  disabled={disabled}
                >
                  <Trash2 className="size-4" />
                </Button>
              )}
            </div>
            {!isCash && (
              <ImageUpload
                value={line.receiptUrl}
                isUploading={uploadingIdx === i && uploadReceipt.isPending}
                onFileSelected={(f) => handleFile(i, f)}
                onRemove={() => update(i, { receiptUrl: null })}
                hint={t('payment.tender.receiptHint')}
              />
            )}
          </div>
        );
      })}

      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="w-full sm:w-auto"
          onClick={add}
          disabled={disabled || value.length >= METHODS.length || left <= 0}
        >
          <Plus className="size-4" />
          {t('payment.tender.addMethod')}
        </Button>
        <div className="text-sm text-muted-foreground">
          {t('payment.tender.entered')}:{' '}
          <span
            className={cn('font-semibold text-foreground', over && 'text-destructive')}
          >
            {formatMoney(String(sum))}
          </span>
        </div>
      </div>

      {value.length === 0 && (
        <p className="text-xs text-muted-foreground">
          {t('payment.tender.emptyHint')}
        </p>
      )}
    </div>
  );
}
