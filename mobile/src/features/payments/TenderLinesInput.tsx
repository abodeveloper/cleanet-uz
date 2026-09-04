import { Plus, Trash2 } from 'lucide-react-native';
import { View } from 'react-native';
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

const METHODS = ['cash', 'click', 'terminal'] as const;
type Method = (typeof METHODS)[number];

interface TenderLinesInputProps {
  value: TenderLineData[];
  onChange: (lines: TenderLineData[]) => void;
  /** To'lanishi mumkin bo'lgan qoldiq. */
  remaining: number;
  disabled?: boolean;
}

/** Naqd + Click + Terminal — bittada aralash to'lov kiritish. */
export function TenderLinesInput({
  value,
  onChange,
  remaining,
  disabled,
}: TenderLinesInputProps) {
  const { t } = useTranslation();
  const labels = useLabels();

  const usedMethods = new Set(value.map((l) => l.paymentMethod));
  const sum = value.reduce((s, l) => s + (toNumberValue(l.amount) ?? 0), 0);
  const left = Math.max(0, remaining - sum);
  const over = sum > remaining + 0.01;

  const update = (i: number, patch: Partial<TenderLineData>) =>
    onChange(value.map((l, idx) => (idx === i ? { ...l, ...patch } : l)));
  const remove = (i: number) => onChange(value.filter((_, idx) => idx !== i));
  const add = () => {
    const next = METHODS.find((m) => !usedMethods.has(m)) ?? 'cash';
    onChange([
      ...value,
      {
        paymentMethod: next,
        amount: left > 0 ? String(left) : '',
        receiptUrl: null,
      },
    ]);
  };

  const methodOptions = labels.paymentMethods.map((m) => ({
    value: m.value as Method,
    label: m.label,
  }));

  return (
    <View className="gap-3">
      {value.map((line, i) => {
        const options = methodOptions.filter(
          (m) => m.value === line.paymentMethod || !usedMethods.has(m.value),
        );
        const isCash = line.paymentMethod === 'cash';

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
                    update(i, { paymentMethod: method, receiptUrl: null })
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

            {!isCash ? (
              <ImagePickerField
                label={t('tasks.driver.receiptLabel')}
                hint={t('tasks.driver.receiptHint')}
                value={line.receiptUrl ? [line.receiptUrl] : []}
                onChange={(urls) =>
                  update(i, { receiptUrl: urls[0] ?? null })
                }
                max={1}
              />
            ) : null}
          </View>
        );
      })}

      <View className="flex-row flex-wrap items-center justify-between gap-2">
        <Button
          label={t('payment.tender.addMethod')}
          icon={Plus}
          variant="outline"
          size="sm"
          disabled={disabled || value.length >= METHODS.length || left <= 0}
          onPress={add}
        />
        <Text
          variant="caption"
          className={over ? 'font-semibold text-destructive' : 'text-muted-foreground'}
        >
          {t('payment.tender.entered')}: {formatMoney(sum)}
        </Text>
      </View>

      {value.length === 0 ? (
        <Text variant="caption" className="text-muted-foreground">
          {t('payment.tender.emptyHint')}
        </Text>
      ) : null}
    </View>
  );
}
