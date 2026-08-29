import { View } from 'react-native';
import {
  getEntries,
  type GlossaryEntry,
  type StatusGlossaryVariant,
} from '@/modules/orders/status-glossary';
import { Badge, Sheet, Text, statusTone } from '~/components/ui';
import { useLabels, useTranslation } from '~/i18n';

/**
 * Holatlar lug'ati — «bu holat nimani anglatadi?».
 *
 * Web dialogining mobil ko'rinishi; matnlar bitta ulashilgan ro'yxatdan
 * (`modules/orders/status-glossary`) olinadi, ya'ni ikki platformada bir xil
 * tushuntiriladi.
 */
export function StatusGlossarySheet({
  visible,
  onClose,
  variant = 'orders',
}: {
  visible: boolean;
  onClose: () => void;
  variant?: StatusGlossaryVariant;
}) {
  const { t } = useTranslation();
  const { orderStatus } = useLabels();

  const titleKey =
    variant === 'orders'
      ? 'statusGlossary.orders.title'
      : `statusGlossary.${variant}.title`;
  const introKey =
    variant === 'orders'
      ? 'statusGlossary.orders.intro'
      : `statusGlossary.${variant}.intro`;

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={t(titleKey)}
      subtitle={t(introKey)}
      scrollable
    >
      {variant === 'orders' ? (
        <>
          <GlossarySection
            title={t('statusGlossary.order.title')}
            entries={getEntries('order', t, orderStatus)}
          />
          <GlossarySection
            title={t('statusGlossary.on_site.title')}
            entries={getEntries('on_site', t, orderStatus)}
          />
        </>
      ) : (
        <GlossarySection entries={getEntries(variant, t, orderStatus)} />
      )}
    </Sheet>
  );
}

function GlossarySection({
  title,
  entries,
}: {
  title?: string;
  entries: GlossaryEntry[];
}) {
  if (entries.length === 0) return null;

  return (
    <View className="gap-2">
      {title ? <Text variant="subheading">{title}</Text> : null}
      {entries.map((entry) => (
        <View
          key={`${entry.badgeStatus}-${entry.label}`}
          className="gap-1.5 rounded-xl border border-border p-3"
        >
          <Badge label={entry.label} tone={statusTone(entry.badgeStatus)} />
          <Text variant="caption" tone="muted" className="leading-5">
            {entry.description}
          </Text>
        </View>
      ))}
    </View>
  );
}
