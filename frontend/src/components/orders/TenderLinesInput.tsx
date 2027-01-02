import { useEffect, useState } from 'react';
import { HintTooltip } from '@/components/common/HintTooltip';
import { Plus, Trash2 } from 'lucide-react';
import { ImageUpload } from '@/components/common';
import { Button } from '@/components/ui/button';
import { MoneyInput } from '@/components/ui/money-input';
import { useUploadPaymentReceipt } from '@/modules/payments';
import { useActiveCards } from '@/modules/money';
import type { TenderLineData } from '@/modules/orders';
import { useLabels } from '@/i18n/useLabels';
import { useTranslation } from '@/i18n';
import { formatMoney, cn } from '@/lib/utils';

const ALL_METHODS = ['cash', 'click'] as const;
type Method = (typeof ALL_METHODS)[number];

interface TenderLinesInputProps {
  value: TenderLineData[];
  onChange: (lines: TenderLineData[]) => void;
  /** To'lanishi mumkin bo'lgan qoldiq — "qolgan" ni ko'rsatish va tekshirish uchun. */
  remaining: number;
  disabled?: boolean;
  /**
   * Jami hali noma'lum (o'lchash kutilyapti) — summa erkin,
   * qoldiqdan oshish tekshiruvi yo'q.
   */
  unbounded?: boolean;
  /** Standart: naqd + Click. */
  methods?: readonly Method[];
  /** Kamroq summa kiritish mumkin (avans) — qolgani uchun majburiy qator qo'shilmaydi. */
  allowPartial?: boolean;
  /** Yangi qator qo'shganda qolgan summani avtomatik yozmaslik. */
  prefillLeftoverOnAdd?: boolean;
  /** Yuborish urinilganda naqd bo'lmagan qatorlarda chek xatosini ko'rsatish. */
  showReceiptErrors?: boolean;
  /**
   * Onlayn Click yonidagi ixtiyoriy naqd — bitta summa maydoni,
   * usul tanlovi / «boshqa usul» / «Kiritildi·qoldiq» yo‘q.
   */
  layout?: 'default' | 'optionalCash';
}

/**
 * Aralash to'lov kiritish bloki: har bir usul uchun alohida qator
 * (summa + Click bo'lsa chek). Bir usul faqat bir marta.
 */
export function TenderLinesInput({
  value,
  onChange,
  remaining,
  disabled,
  unbounded = false,
  methods = ALL_METHODS,
  allowPartial = false,
  prefillLeftoverOnAdd = true,
  showReceiptErrors = false,
  layout = 'default',
}: TenderLinesInputProps) {
  const { t } = useTranslation();
  const { paymentMethods } = useLabels();
  const uploadReceipt = useUploadPaymentReceipt();
  // Kartaga o'tkazma — mijoz QAYSI kartaga o'tkazgani. Korxonada karta
  // bo'lmasa tanlov chiqmaydi (eski yo'l: umumiy «Click»).
  const hasClick = (methods as readonly string[]).includes('click');
  const { data: cards = [] } = useActiveCards(hasClick);
  const soleCard = cards.length === 1 ? cards[0].id : null;
  // Bitta karta bo'lsa — o'zi tanlanadi (odam har safar bir xil narsani bosmasin).
  useEffect(() => {
    if (!soleCard) return;
    if (value.some((l) => l.paymentMethod === 'click' && !l.placeId)) {
      onChange(value.map((l) => (l.paymentMethod === 'click' && !l.placeId ? { ...l, placeId: soleCard } : l)));
    }
  }, [soleCard, value, onChange]);
  const [uploadingIdx, setUploadingIdx] = useState<number | null>(null);

  // Rahmat bu ro'yxatda yo'q — uni qo'lda yozib bo'lmaydi.
  const methodOptions = paymentMethods.filter(
    (m): m is Extract<typeof m, { value: (typeof ALL_METHODS)[number] }> =>
      (methods as readonly string[]).includes(m.value),
  );

  const usedMethods = new Set(value.map((l) => l.paymentMethod));
  const sum = value.reduce((s, l) => s + (Number(l.amount) || 0), 0);
  const left = unbounded
    ? Number.POSITIVE_INFINITY
    : Math.max(0, remaining - sum);
  const over = !unbounded && sum > remaining + 0.01;

  const update = (i: number, patch: Partial<TenderLineData>) =>
    onChange(value.map((l, idx) => (idx === i ? { ...l, ...patch } : l)));
  const remove = (i: number) => onChange(value.filter((_, idx) => idx !== i));
  const add = () => {
    const next = methods.find((m) => !usedMethods.has(m)) ?? 'cash';
    const leftover =
      !prefillLeftoverOnAdd || unbounded
        ? ''
        : left > 0 && Number.isFinite(left)
          ? String(left)
          : '';
    onChange([
      ...value,
      {
        paymentMethod: next,
        amount: leftover,
        receiptUrl: null,
      },
    ]);
  };

  const handleFile = (i: number, file: File) => {
    setUploadingIdx(i);
    uploadReceipt.mutate(file, {
      onSuccess: (url) => update(i, { receiptUrl: url }),
      onSettled: () => setUploadingIdx(null),
    });
  };

  const optionalCashAmount =
    value.find((l) => l.paymentMethod === 'cash')?.amount ?? '';

  if (layout === 'optionalCash') {
    return (
      <div className="space-y-1.5">
        <MoneyInput
          value={optionalCashAmount}
          onChange={(v) => {
            const trimmed = v.trim();
            onChange(
              trimmed
                ? [
                    {
                      paymentMethod: 'cash',
                      amount: v,
                      receiptUrl: null,
                    },
                  ]
                : [],
            );
          }}
          placeholder={t('payment.tender.optionalCashPlaceholder')}
          disabled={disabled}
        />
      </div>
    );
  }

  const canAddMethod =
    value.length < methods.length &&
    (unbounded || allowPartial || left > 0);

  return (
    <div className="space-y-3">
      {value.map((line, i) => {
        const options = methodOptions.filter(
          (m) => m.value === line.paymentMethod || !usedMethods.has(m.value),
        );
        const isCash = line.paymentMethod === 'cash';
        const amountN = Number(line.amount) || 0;
        const receiptMissing =
          showReceiptErrors &&
          !isCash &&
          amountN > 0.01 &&
          !line.receiptUrl?.trim();
        return (
          <div
            key={i}
            className="space-y-2 rounded-lg border border-border/60 p-3"
          >
            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              <select
                value={line.paymentMethod}
                onChange={(e) =>
                  update(i, {
                    paymentMethod: e.target.value as Method,
                    receiptUrl: null,
                    placeId: e.target.value === 'click' ? soleCard : null,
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
                <HintTooltip label={t('common.actions.delete')}>
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    className="shrink-0 text-muted-foreground"
                    onClick={() => remove(i)}
                    disabled={disabled}
                    aria-label={t('common.actions.delete')}
                  >
                    <Trash2 className="size-4" />
                  </Button>
                </HintTooltip>
              )}
            </div>
            {!isCash && cards.length > 0 ? (
              <select
                value={line.placeId ?? ''}
                onChange={(e) => update(i, { placeId: e.target.value || null })}
                disabled={disabled}
                aria-label={t('payment.tender.card')}
                className="h-10 w-full rounded-md border border-input bg-background px-2 text-sm"
              >
                <option value="">{t('payment.tender.cardPick')}</option>
                {cards.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                    {c.userName ? ` (${c.userName})` : ''}
                  </option>
                ))}
              </select>
            ) : null}
            {!isCash && (
              <div className="space-y-1">
                <ImageUpload
                  value={line.receiptUrl}
                  isUploading={uploadingIdx === i && uploadReceipt.isPending}
                  onFileSelected={(f) => handleFile(i, f)}
                  onRemove={() => update(i, { receiptUrl: null })}
                  hint={t('payment.tender.receiptHint')}
                />
                {receiptMissing ? (
                  <p className="text-xs text-destructive">
                    {t('payment.tender.receiptRequired')}
                  </p>
                ) : null}
              </div>
            )}
          </div>
        );
      })}

      {(canAddMethod || sum > 0.01 || (!unbounded && left > 0)) && (
        <div className="space-y-2">
          {canAddMethod ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="w-full sm:w-auto"
              onClick={add}
              disabled={disabled}
            >
              <Plus className="size-4" />
              {t('payment.tender.addMethod')}
            </Button>
          ) : null}
          {(sum > 0.01 || (!unbounded && left > 0) || unbounded) && (
            <p className="flex flex-wrap gap-x-4 text-sm leading-relaxed text-muted-foreground">
              {sum > 0.01 ? (
                <span>
                  {t('payment.tender.entered')}:{' '}
                  <span
                    className={cn(
                      'font-semibold text-foreground',
                      over && 'text-destructive',
                    )}
                  >
                    {formatMoney(String(sum))}
                  </span>
                </span>
              ) : null}
              {!unbounded && !allowPartial && left > 0 && Number.isFinite(left) ? (
                <span>
                  {t('payment.tender.left')}: {formatMoney(String(left))}
                </span>
              ) : null}
              {unbounded && sum <= 0.01 ? (
                <span>{t('payment.tender.unboundedHint')}</span>
              ) : null}
            </p>
          )}
        </div>
      )}

      {value.length === 0 && !unbounded && (
        <p className="text-xs text-muted-foreground">
          {t('payment.tender.emptyHint')}
        </p>
      )}
    </div>
  );
}
