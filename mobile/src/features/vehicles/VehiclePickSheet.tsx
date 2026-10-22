import { Car, Check, Footprints } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import {
  orderPickOptions,
  usePickMyVehicle,
  type MyVehicleState,
} from '@/modules/driver-tracking';
import { Button, Sheet, Text } from '~/components/ui';
import { useTranslation } from '~/i18n';
import { cn } from '~/lib/utils';
import { useThemeColors } from '~/theme/ThemeProvider';

const NONE = '__none__';

/**
 * «Bugun qaysi mashinadasiz?» — web `VehiclePickDialog` bilan bir xil
 * mazmun va tartib (`orderPickOptions`): kechagi mashina oldindan tanlangan,
 * band mashina kimda ekani bilan, «Mashinasiz» varianti.
 */
export function VehiclePickSheet({
  visible,
  onClose,
  state,
  dismissLabel,
}: {
  visible: boolean;
  onClose: () => void;
  state: MyVehicleState;
  dismissLabel: string;
}) {
  const { t } = useTranslation();
  const pick = usePickMyVehicle();
  const [choice, setChoice] = useState<string>(NONE);

  useEffect(() => {
    if (visible) setChoice(state.current?.vehicleId ?? state.suggestedId ?? NONE);
  }, [visible, state.current?.vehicleId, state.suggestedId]);

  const submit = () =>
    pick.mutate(choice === NONE ? null : choice, {
      onSuccess: () => {
        void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
        onClose();
      },
    });

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={t('vehicles.mine.question')}
      subtitle={t('vehicles.mine.questionHint')}
      scrollable
      footer={
        <View className="flex-row gap-2">
          <Button variant="outline" className="flex-1" onPress={onClose} disabled={pick.isPending} label={dismissLabel} />
          <Button className="flex-1" onPress={submit} loading={pick.isPending} label={t('vehicles.mine.confirm')} />
        </View>
      }
    >
      <View className="gap-2">
        {orderPickOptions(state).map((v) => (
          <Option
            key={v.id}
            selected={choice === v.id}
            onSelect={() => setChoice(v.id)}
            icon={Car}
            title={v.plateNumber ? `${v.name} · ${v.plateNumber}` : v.name}
            note={
              v.takenBy
                ? t('vehicles.mine.takenBy', { name: v.takenBy })
                : v.id === state.suggestedId
                  ? t('vehicles.mine.lastUsed')
                  : t('vehicles.mine.free')
            }
            warn={Boolean(v.takenBy)}
          />
        ))}
        <Option
          selected={choice === NONE}
          onSelect={() => setChoice(NONE)}
          icon={Footprints}
          title={t('vehicles.mine.noVehicle')}
          note={t('vehicles.mine.noVehicleHint')}
        />
      </View>
    </Sheet>
  );
}

function Option({
  selected,
  onSelect,
  icon: Icon,
  title,
  note,
  warn,
}: {
  selected: boolean;
  onSelect: () => void;
  icon: typeof Car;
  title: string;
  note: string;
  warn?: boolean;
}) {
  const colors = useThemeColors();
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected }}
      onPress={() => {
        void Haptics.selectionAsync();
        onSelect();
      }}
      className={cn(
        'min-h-14 flex-row items-center gap-3 rounded-2xl border px-3 py-3 active:opacity-90',
        selected ? 'border-primary/70 bg-primary/5' : 'border-border/70 bg-card',
      )}
    >
      <View
        className={cn(
          'h-9 w-9 items-center justify-center rounded-lg',
          selected ? 'bg-primary' : 'bg-muted',
        )}
      >
        <Icon size={17} color={selected ? colors.primaryForeground : colors.mutedForeground} />
      </View>
      <View className="min-w-0 flex-1 gap-0.5">
        <Text variant="bodyStrong" numberOfLines={1}>
          {title}
        </Text>
        <Text variant="caption" tone={warn ? 'warning' : 'muted'} numberOfLines={1}>
          {note}
        </Text>
      </View>
      {selected ? <Check size={18} color={colors.primary} /> : null}
    </Pressable>
  );
}
