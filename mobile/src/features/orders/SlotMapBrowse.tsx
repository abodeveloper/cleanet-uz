import { Pressable, View } from 'react-native';
import { Text } from '~/components/ui/Text';
import { cn } from '~/lib/utils';
import { useTranslation } from '~/i18n';
import {
  isExpressSlot,
  isLinearLayout,
  isSlotLayoutConfigured,
  slotList,
  slotRowLabel,
  slotRows,
  type SlotMap,
  type SlotOccupancy,
} from '@/modules/orders';

interface SlotMapBrowseProps {
  map?: SlotMap;
  value: string;
  onChange: (value: string) => void;
}

/** Joy xaritasi — filtr uchun. Ranglar bitta oilada (primary). */
export function SlotMapBrowse({ map, value, onChange }: SlotMapBrowseProps) {
  const { t } = useTranslation();
  const selected = value.trim().toUpperCase();
  const configured = isSlotLayoutConfigured(map);
  const linear = isLinearLayout(map);
  const hasExpress = (map?.express ?? []).length > 0;
  const outside = map?.outside ?? [];

  const renderSlot = (slot: SlotOccupancy, outsideSlot = false) => {
    const isSelected = slot.code === selected;
    const express = !outsideSlot && isExpressSlot(map, slot.code);
    const filled = slot.itemCount > 0;

    return (
      <Pressable
        key={slot.code}
        onPress={() => onChange(isSelected ? '' : slot.code)}
        className={cn(
          'relative h-16 w-16 items-center justify-center rounded-2xl border',
          isSelected
            ? 'border-primary bg-primary'
            : outsideSlot
              ? 'border-border bg-muted'
              : filled
                ? 'border-primary/25 bg-primary/10'
                : 'border-dashed border-border bg-muted/30',
        )}
      >
        {express ? (
          <View className="absolute left-1.5 top-1.5 size-2 rounded-full bg-warning" />
        ) : null}
        {filled && !isSelected ? (
          <View className="absolute -right-1 -top-1 h-5 min-w-5 items-center justify-center rounded-full bg-primary px-1">
            <Text className="text-[10px] font-bold text-primary-foreground">
              {slot.itemCount}
            </Text>
          </View>
        ) : null}
        <Text
          className={cn(
            'text-base font-bold',
            isSelected ? 'text-primary-foreground' : 'text-foreground',
          )}
        >
          {slot.code}
        </Text>
        <Text
          className={cn(
            'mt-0.5 text-[10px] font-medium',
            isSelected
              ? 'text-primary-foreground/85'
              : 'text-muted-foreground',
          )}
        >
          {filled
            ? isSelected
              ? t('rackPicker.itemCountShort', { count: slot.itemCount })
              : t('tasks.workshopLocations.slotOccupied')
            : t('rackPicker.free')}
        </Text>
      </Pressable>
    );
  };

  if (!configured) {
    if (outside.length === 0) {
      return (
        <View className="rounded-2xl border border-dashed border-border bg-muted/20 px-4 py-8">
          <Text className="text-center text-sm text-muted-foreground">
            {t('tasks.workshopLocations.mapUnconfigured')}
          </Text>
        </View>
      );
    }
    return (
      <View className="gap-2">
        <Text className="text-xs text-muted-foreground">
          {t('tasks.workshopLocations.mapFreeText')}
        </Text>
        <View className="flex-row flex-wrap gap-2.5">
          {outside.map((slot) => renderSlot(slot, true))}
        </View>
      </View>
    );
  }

  return (
    <View className="gap-3">
      {linear ? (
        <View className="flex-row flex-wrap gap-2.5">
          {slotList(map).map((slot) => renderSlot(slot))}
        </View>
      ) : (
        <View className="gap-2.5">
          {slotRows(map).map((slots, rowIndex) => (
            <View key={rowIndex} className="flex-row items-center gap-2.5">
              <Text className="w-5 text-center text-xs font-bold text-muted-foreground">
                {slotRowLabel(rowIndex)}
              </Text>
              <View className="flex-row flex-wrap gap-2.5">
                {slots.map((slot) => renderSlot(slot))}
              </View>
            </View>
          ))}
        </View>
      )}

      {hasExpress ? (
        <Text className="text-xs text-muted-foreground">
          {t('rackPicker.expressLegend')}
        </Text>
      ) : null}

      {outside.length > 0 ? (
        <View className="gap-2 border-t border-border pt-3">
          <Text className="text-xs font-medium text-muted-foreground">
            {t('tasks.workshopLocations.outsideTitle')}
          </Text>
          <View className="flex-row flex-wrap gap-2.5">
            {outside.map((slot) => renderSlot(slot, true))}
          </View>
        </View>
      ) : null}
    </View>
  );
}
