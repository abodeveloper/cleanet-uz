import { Plus, Trash2 } from 'lucide-react-native';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { View } from 'react-native';
import type { PickupLinePayload } from '@/modules/orders';
import { useOrderFormData } from '@/modules/orders';
import { useTranslation } from '~/i18n';
import { toNumberValue } from '~/lib/format';
import {
  Button,
  Card,
  IconButton,
  NumberField,
  Select,
  Sheet,
  Text,
} from '~/components/ui';

interface Line {
  key: string;
  serviceId: string;
  quantity: string;
  width: string;
  length: string;
}

function emptyLine(): Line {
  return {
    key: `${Date.now()}-${Math.random()}`,
    serviceId: '',
    quantity: '1',
    width: '',
    length: '',
  };
}

/**
 * Mijozda qabul qilingan buyumlarni yozish. Web'dagi `PickupLinesEditor` ning
 * mobil varianti: har qator alohida karta, o'lcham maydonlari xizmat birligiga
 * qarab ko'rinadi (dona xizmatida eni/bo'yi so'ralmaydi).
 */
export function PickupLinesSheet({
  visible,
  onClose,
  onSubmit,
  loading,
  title,
  subtitle,
  submitLabel,
  submitDisabled,
  extra,
}: {
  visible: boolean;
  onClose: () => void;
  onSubmit: (lines: PickupLinePayload[]) => void;
  loading?: boolean;
  title?: string;
  subtitle?: string;
  /** Saqlash tugmasi yorlig'i — joyida yuvishda «Ishni boshlash». */
  submitLabel?: string;
  /** Qo'shimcha shart (masalan ulushlar yig'indisi 100 emas). */
  submitDisabled?: boolean;
  /** Qatorlar ostiga qo'shiladigan blok — jamoa va ulushlar uchun. */
  extra?: ReactNode;
}) {
  const { t } = useTranslation();
  const { data: formData } = useOrderFormData();
  const [lines, setLines] = useState<Line[]>([emptyLine()]);

  useEffect(() => {
    if (visible) setLines([emptyLine()]);
  }, [visible]);

  const services = formData?.services ?? [];
  const serviceOptions = useMemo(
    () =>
      services.map((service) => ({
        value: service.id,
        label: service.name,
      })),
    [services],
  );

  const update = (key: string, patch: Partial<Line>) =>
    setLines((prev) =>
      prev.map((line) => (line.key === key ? { ...line, ...patch } : line)),
    );

  const payload: PickupLinePayload[] = lines
    .filter((line) => line.serviceId && (toNumberValue(line.quantity) ?? 0) > 0)
    .map((line) => ({
      serviceId: line.serviceId,
      quantity: toNumberValue(line.quantity) ?? 1,
      width: toNumberValue(line.width) ?? undefined,
      length: toNumberValue(line.length) ?? undefined,
    }));

  const totalItems = payload.reduce((sum, line) => sum + line.quantity, 0);

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={title ?? t('tasks.pickup.recordTitle')}
      subtitle={subtitle ?? t('tasks.pickup.recordHint')}
      scrollable
    >
      {lines.map((line, index) => {
        const service = services.find((item) => item.id === line.serviceId);
        const isArea = service?.unitType === 'sq_meter';

        return (
          <Card key={line.key} className="gap-3">
            <View className="flex-row items-center justify-between">
              <Text variant="label" tone="muted">
                {index + 1}
              </Text>
              {lines.length > 1 ? (
                <IconButton
                  icon={Trash2}
                  variant="ghost"
                  accessibilityLabel={t('common.actions.delete')}
                  onPress={() =>
                    setLines((prev) =>
                      prev.filter((item) => item.key !== line.key),
                    )
                  }
                />
              ) : null}
            </View>

            <Select
              label={t('common.fields.service')}
              value={line.serviceId}
              options={serviceOptions}
              onChange={(value) => update(line.key, { serviceId: value })}
            />

            <NumberField
              label={t('createOrder.fields.quantity')}
              value={line.quantity}
              onChangeValue={(value) => update(line.key, { quantity: value })}
            />

            {isArea ? (
              <View className="flex-row gap-3">
                <NumberField
                  containerClassName="min-w-0 flex-1"
                  label={t('createOrder.fields.width')}
                  value={line.width}
                  onChangeValue={(value) => update(line.key, { width: value })}
                  suffixLabel="m"
                />
                <NumberField
                  containerClassName="min-w-0 flex-1"
                  label={t('createOrder.fields.length')}
                  value={line.length}
                  onChangeValue={(value) => update(line.key, { length: value })}
                  suffixLabel="m"
                />
              </View>
            ) : null}
          </Card>
        );
      })}

      <Button
        label={t('tasks.pickup.addService')}
        icon={Plus}
        variant="outline"
        fullWidth
        onPress={() => setLines((prev) => [...prev, emptyLine()])}
      />

      <Text variant="caption" tone="muted">
        {t('tasks.pickup.optionalMeasure')}
      </Text>
      <Text variant="label">
        {t('tasks.pickup.totalItems', { count: totalItems })}
      </Text>

      {extra}

      <Button
        label={submitLabel ?? t('tasks.actions.savePickupItems')}
        size="lg"
        fullWidth
        haptic="success"
        loading={loading}
        disabled={payload.length === 0 || Boolean(submitDisabled)}
        onPress={() => onSubmit(payload)}
      />
    </Sheet>
  );
}
