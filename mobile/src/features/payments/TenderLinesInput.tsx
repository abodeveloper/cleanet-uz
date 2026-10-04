import { Plus, Trash2 } from 'lucide-react-native';
import { useEffect } from 'react';
import { View } from 'react-native';
import { useActiveCards } from '@/modules/money';
import type { TenderLineData } from '@/modules/orders';
import { useLabels, useTranslation } from '~/i18n';
import { formatMoney, toNumberValue } from '~/lib/format';
import {
  Button,
  ImagePickerField,
  NumberField,
  Select,
  Text,
} from '~/components/ui';

const ALL_METHODS = ['cash', 'click'] as const;
type Method = (typeof ALL_METHODS)[number];

interface TenderLinesInputProps {
  value: TenderLineData[];
  onChange: (lines: TenderLineData[]) => void;
  /** To'lanishi mumkin bo'lgan qoldiq. */
  remaining: number;
  /** Jami noma'lum — istalgan summa (o'lchashdan oldin avans). */
  unbounded?: boolean;
  disabled?: boolean;
  methods?: readonly Method[];
  allowPartial?: boolean;
  prefillLeftoverOnAdd?: boolean;
  showReceiptErrors?: boolean;
  layout?: 'default' | 'optionalCash';
}

/** Naqd + Click — aralash to'lov. */
export function TenderLinesInput({
  value,
  onChange,
  remaining,
  unbounded = false,
  disabled,
  methods = ALL_METHODS,
  allowPartial = false,
  prefillLeftoverOnAdd = true,
  showReceiptErrors = false,
  layout = 'default',
}: TenderLinesInputProps) {
  const { t } = useTranslation();
  const labels = useLabels();
  // Kartaga o'tkazma — mijoz qaysi kartaga o'tkazgani (web bilan bir xil).
  const hasClick = (methods as readonly string[]).includes('click');
  const { data: cards = [] } = useActiveCards(hasClick);
  const soleCard = cards.length === 1 ? cards[0].id : null;
  useEffect(() => {
    if (!soleCard) return;
    if (value.some((l) => l.paymentMethod === 'click' && !l.placeId)) {
      onChange(value.map((l) => (l.paymentMethod === 'click' && !l.placeId ? { ...l, placeId: soleCard } : l)));
    }
  }, [soleCard, value, onChange]);

  const usedMethods = new Set(value.map((l) => l.paymentMethod));
  const sum = value.reduce((s, l) => s + (toNumberValue(l.amount) ?? 0), 0);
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

  const methodOptions = labels.paymentMethods
    .filter((m) => (methods as readonly string[]).includes(m.value))
    .map((m) => ({
      value: m.value as Method,
      label: m.label,
    }));

  const optionalCashAmount =
    value.find((l) => l.paymentMethod === 'cash')?.amount ?? '';

  if (layout === 'optionalCash') {
    return (
      <View className="gap-1.5">
        <NumberField
          value={optionalCashAmount}
          onChangeValue={(v) => {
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
          editable={!disabled}
        />
      </View>
    );
  }

  const canAddMethod =
    value.length < methods.length &&
    (unbounded || allowPartial || left > 0);

  return (
    <View className="gap-3">
      {value.map((line, i) => {
        const options = methodOptions.filter(
          (m) => m.value === line.paymentMethod || !usedMethods.has(m.value),
        );
        const isCash = line.paymentMethod === 'cash';
        const amountN = toNumberValue(line.amount) ?? 0;
        const receiptMissing =
          showReceiptErrors &&
          !isCash &&
          amountN > 0.01 &&
          !line.receiptUrl?.trim();

        return (
          <View
            key={`${line.paymentMethod}-${i}`}
            className="gap-2 rounded-xl border border-border/60 p-3"
          >
            <View className="flex-row items-start gap-2">
              <View className="min-w-0 flex-1">
                <Select<Method>
                  value={line.paymentMethod as Method}
                  onChange={(method) =>
                    update(i, {
                      paymentMethod: method,
                      receiptUrl: null,
                      placeId: method === 'click' ? soleCard : null,
                    })
                  }
                  options={options}
                  label={
                    i === 0 ? t('common.fields.paymentMethod') : undefined
                  }
                  disabled={disabled}
                />
              </View>
              {value.length > 1 ? (
                <Button
                  icon={Trash2}
                  variant="ghost"
                  size="sm"
                  disabled={disabled}
                  onPress={() => remove(i)}
                />
              ) : null}
            </View>

            <NumberField
              label={t('common.fields.paymentAmount')}
              value={line.amount}
              onChangeValue={(v) => update(i, { amount: v })}
              editable={!disabled}
            />

            {!isCash && cards.length > 0 ? (
              <Select<string>
                label={t('payment.tender.card')}
                placeholder={t('payment.tender.cardPick')}
                value={line.placeId ?? null}
                onChange={(id) => update(i, { placeId: id })}
                options={cards.map((c) => ({
                  value: c.id,
                  label: c.userName ? `${c.name} · ${c.userName}` : (c.name ?? '—'),
                }))}
                disabled={disabled}
              />
            ) : null}

            {!isCash ? (
              <>
                <ImagePickerField
                  label={t('tasks.driver.receiptLabel')}
                  hint={t('tasks.driver.receiptHint')}
                  value={line.receiptUrl ? [line.receiptUrl] : []}
                  onChange={(urls) =>
                    update(i, { receiptUrl: urls[0] ?? null })
                  }
                  max={1}
                />
                {receiptMissing ? (
                  <Text variant="caption" tone="destructive">
                    {t('payment.tender.receiptRequired')}
                  </Text>
                ) : null}
              </>
            ) : null}
          </View>
        );
      })}

      {canAddMethod || sum > 0.01 || (!unbounded && left > 0) || unbounded ? (
        <View className="gap-2">
          {canAddMethod ? (
            <Button
              label={t('payment.tender.addMethod')}
              icon={Plus}
              variant="outline"
              size="sm"
              disabled={disabled}
              onPress={add}
            />
          ) : null}
          {sum > 0.01 || (!unbounded && left > 0) || unbounded ? (
            <Text
              variant="caption"
              className={
                over ? 'font-semibold text-destructive' : 'text-muted-foreground'
              }
            >
              {sum > 0.01 ? `${t('payment.tender.entered')}: ${formatMoney(sum)}` : ''}
              {!unbounded && !allowPartial && left > 0 && Number.isFinite(left)
                ? `${sum > 0.01 ? ' · ' : ''}${t('payment.tender.left')}: ${formatMoney(left)}`
                : ''}
              {unbounded && sum <= 0.01 ? t('payment.tender.unboundedHint') : ''}
            </Text>
          ) : null}
        </View>
      ) : null}

      {value.length === 0 && !unbounded ? (
        <Text variant="caption" className="text-muted-foreground">
          {t('payment.tender.emptyHint')}
        </Text>
      ) : null}
    </View>
  );
}
