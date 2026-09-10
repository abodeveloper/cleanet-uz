import { Pressable, ScrollView, View } from 'react-native';
import { Field, TextField } from '~/components/ui/Input';
import { Text } from '~/components/ui/Text';
import { cn } from '~/lib/utils';
import { useTranslation } from '~/i18n';
import {
  isExpressSlot,
  isKnownSlot,
  isLinearLayout,
  isSlotLayoutConfigured,
  slotList,
  slotRowLabel,
  slotRows,
  useDryingLocations,
  useIntakeLocations,
  usePackagingRacks,
  useWarehouseLocations,
  type SlotMap,
  type SlotOccupancy,
} from '@/modules/orders';

interface SlotPickerProps {
  map?: SlotMap;
  value: string;
  onChange: (value: string) => void;
  label: string;
  required?: boolean;
  /**
   * Taklif qilinadigan joy — buyurtmaning OXIRGI qo'yilgan joyi, buyumning
   * oldingi joyi yoki tezkor buyurtma uchun ajratilgan joy.
   * Majburlanmaydi: joy to'lib qolgan bo'lsa boshqasi tanlanadi.
   */
  suggestion?: string | null;
  suggestionHint?: string;
  /**
   * Shu buyurtmaning BOSHQA buyumlari turgan joylar. Katta buyurtma bitta
   * joyga sig'maydi — hammasi belgilanadi, aks holda buyurtmaning yarmi
   * qayerdaligi ko'rinmay qolardi.
   */
  orderSlots?: SlotOccupancy[];
}

/**
 * JOY TANLASH (mobil) — web'dagi `SlotPicker` bilan bir xil qoidalar:
 * matritsa qator-qator to'r, chiziqli javon oddiy ro'yxat, sxema
 * sozlanmagan bo'lsa erkin matn. «Tezkor uchun» ajratilgan joylar sariq
 * bo'lib ajralib turadi, lekin ular TAQIQLAMAYDI.
 */
export function SlotPicker({
  map,
  value,
  onChange,
  label,
  required,
  suggestion,
  suggestionHint,
  orderSlots,
}: SlotPickerProps) {
  const { t } = useTranslation();

  const selected = value.trim().toUpperCase();
  const suggested = suggestion?.trim().toUpperCase() || '';
  const orderCodes = new Set((orderSlots ?? []).map((slot) => slot.code));
  const slotSummary = (orderSlots ?? [])
    .map(
      (slot) =>
        `${slot.code} (${t('rackPicker.itemCountShort', {
          count: slot.itemCount,
        })})`,
    )
    .join(', ');
  /*
    Taklif OLDINDAN TANLAB qo'yiladi, shuning uchun sababi HAR DOIM
    yoziladi — aks holda odam «bu joyni kim tanladi?» degan savol bilan
    qoladi (web'dagi `SlotPicker` bilan bir xil qoida).
  */
  const suggestionText = suggested
    ? (suggestionHint ??
      (orderSlots && orderSlots.length > 1
        ? t(
            selected === suggested
              ? 'rackPicker.orderSlotsSelected'
              : 'rackPicker.orderSlots',
            { slots: slotSummary, code: suggested },
          )
        : t(
            selected === suggested
              ? 'rackPicker.suggestedSelected'
              : 'rackPicker.suggested',
            { code: suggested },
          )))
    : undefined;

  if (!isSlotLayoutConfigured(map)) {
    return (
      <TextField
        label={label}
        value={value}
        onChangeText={onChange}
        required={required}
        hint={suggestionText}
      />
    );
  }

  const outsideLayout = selected.length > 0 && !isKnownSlot(map, selected);
  const hasExpress = (map?.express ?? []).length > 0;
  const hint = outsideLayout
    ? t('rackPicker.outsideGrid', { code: selected })
    : (suggestionText ??
      (hasExpress ? t('rackPicker.expressLegend') : undefined));
  const linear = isLinearLayout(map);

  const renderSlot = (slot: SlotOccupancy) => {
    const isSelected = slot.code === selected;
    const hasOrderItems = orderCodes.has(slot.code);
    const isSuggested = !isSelected && slot.code === suggested;
    const express = isExpressSlot(map, slot.code);
    return (
      <Pressable
        key={slot.code}
        onPress={() => onChange(isSelected ? '' : slot.code)}
        className={cn(
          'h-14 w-14 items-center justify-center rounded-xl border',
          isSelected
            ? 'bg-primary'
            : express
              ? 'bg-warning/10'
              : 'bg-muted/30',
          /*
            TEZKOR BELGISI TANLANGANDA HAM QOLADI — tanlov uslubi uni
            bosib ketsa, tanlangan tezkor joy oddiy joydan farq qilmay
            qolardi (web'dagi `SlotPicker` bilan bir xil qoida).
          */
          express
            ? 'border-warning'
            : isSelected || isSuggested || hasOrderItems
              ? 'border-primary'
              : 'border-border',
        )}
      >
        {/* Tezkor joy — yashil to'ldirishda ham ko'rinadigan burchak belgisi. */}
        {express ? (
          <View className="absolute left-1 top-1 h-1.5 w-1.5 rounded-full bg-warning" />
        ) : null}
        {/* Shu buyurtmaning buyumi turgan joy — belgili nuqta. */}
        {hasOrderItems ? (
          <View
            className={cn(
              'absolute right-1 top-1 h-1.5 w-1.5 rounded-full',
              isSelected ? 'bg-primary-foreground' : 'bg-primary',
            )}
          />
        ) : null}
        <Text variant="label" tone={isSelected ? 'inverse' : 'default'}>
          {slot.code}
        </Text>
        <Text variant="caption" tone={isSelected ? 'inverse' : 'muted'}>
          {slot.itemCount > 0
            ? t('rackPicker.itemCountShort', { count: slot.itemCount })
            : t('rackPicker.free')}
        </Text>
      </Pressable>
    );
  };

  return (
    <Field label={label} required={required} hint={hint}>
      {linear ? (
        // Chiziqli javonda qator yo'q — oddiy ro'yxat bo'lib o'raladi.
        <View className="flex-row flex-wrap gap-1.5">
          {slotList(map).map(renderSlot)}
        </View>
      ) : (
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <View className="gap-1.5">
            {slotRows(map).map((slots, rowIndex) => (
              <View key={rowIndex} className="flex-row items-stretch gap-1.5">
                <View className="w-5 items-center justify-center">
                  <Text variant="caption" tone="muted">
                    {slotRowLabel(rowIndex)}
                  </Text>
                </View>
                {slots.map(renderSlot)}
              </View>
            ))}
          </View>
        </ScrollView>
      )}
    </Field>
  );
}

type WrapperProps = Omit<SlotPickerProps, 'map'>;

/** Qadoqlash javoni — sxemani o'zi yuklaydi. */
export function RackPicker(props: WrapperProps) {
  const { data } = usePackagingRacks();
  return <SlotPicker {...props} map={data} />;
}

/** Quritish joyi — sxemani o'zi yuklaydi (tezkor belgilari bilan). */
export function DryingLocationPicker(props: WrapperProps) {
  const { data } = useDryingLocations();
  return <SlotPicker {...props} map={data} />;
}

/** Sexdagi qabul joyi — sxemani o'zi yuklaydi (tezkor belgilari bilan). */
export function IntakeLocationPicker(props: WrapperProps) {
  const { data } = useIntakeLocations();
  return <SlotPicker {...props} map={data} />;
}

/** Ombor joyi — sxemani o'zi yuklaydi (tezkor belgisi yo'q). */
export function WarehouseLocationPicker(props: WrapperProps) {
  const { data } = useWarehouseLocations();
  return <SlotPicker {...props} map={data} />;
}
