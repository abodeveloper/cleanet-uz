import { Car, Check, Footprints, KeyRound, Star } from 'lucide-react-native';
import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import {
  blockAllowsRequest,
  minutesLeft,
  needsRequest,
  orderPickOptions,
  pickBlockText,
  pickKind,
  pickKindText,
  useCancelVehicleRequest,
  usePickMyVehicle,
  useRequestMyVehicle,
  type MyVehicleState,
  type PickKind,
  type VehiclePickOutcome,
} from '@/modules/driver-tracking';
import { Button, Callout, Sheet, Text, TextField } from '~/components/ui';
import { useTranslation } from '~/i18n';
import { cn } from '~/lib/utils';
import { useThemeColors } from '~/theme/ThemeProvider';
import { getDriverLocation } from './driver-location';
import { PlateNumber } from './PlateNumber';

const NONE = '__none__';

type Blocked = Extract<VehiclePickOutcome, { status: 'blocked' }> & { vehicleId: string };

/**
 * «Bugun qaysi mashinadasiz?» — web `VehiclePickDialog` bilan bir xil mazmun,
 * tartib va qoidalar (`vehicle-handover.ts`): o'zi oladigan mashina —
 * «Olish» (yonida bo'lsa), band yoki boshqaning doimiy mashinasi — «So'rov
 * yuborish». Uzoqda yoki joy aniqlanmasa — sababi va «So'rov yuborish».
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
  const colors = useThemeColors();
  const pick = usePickMyVehicle();
  const request = useRequestMyVehicle();
  const cancel = useCancelVehicleRequest();
  const [choice, setChoice] = useState<string>(NONE);
  const [blocked, setBlocked] = useState<Blocked | null>(null);
  const [note, setNote] = useState('');
  const [locating, setLocating] = useState(false);

  useEffect(() => {
    if (!visible) return;
    setChoice(state.current?.vehicleId ?? state.suggestedId ?? NONE);
    setBlocked(null);
    setNote('');
  }, [visible, state.current?.vehicleId, state.suggestedId]);

  const currentId = state.current?.vehicleId ?? null;
  const options = orderPickOptions(state);
  const selected = options.find((v) => v.id === choice) ?? null;
  const kind: PickKind | null = selected ? pickKind(selected, currentId) : null;
  const blockedHere = blocked && blocked.vehicleId === choice ? blocked : null;
  // Yo'ldagi buyurtma to'sig'ini so'rov yechmaydi — buyurtmani yakunlash kerak.
  const hardBlocked = Boolean(blockedHere && !blockAllowsRequest(blockedHere.block));
  const requestMode = Boolean(kind && (needsRequest(kind) || (blockedHere && !hardBlocked)));
  const busy = pick.isPending || request.isPending || locating;
  const outgoing = state.outgoing ?? null;

  const done = () => {
    void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    onClose();
  };

  const submit = async () => {
    if (choice === NONE) {
      setLocating(true);
      const here = await getDriverLocation(8_000);
      setLocating(false);
      pick.mutate(
        { vehicleId: null, location: here },
        {
          onSuccess: (data) => {
            if (data.outcome?.status === 'blocked') {
              void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
              setBlocked({ ...data.outcome, vehicleId: NONE });
              return;
            }
            done();
          },
        },
      );
      return;
    }
    if (!selected || kind === 'current') {
      onClose();
      return;
    }
    let location = null;
    if (selected.checksPresence) {
      setLocating(true);
      location = await getDriverLocation();
      setLocating(false);
    }
    if (requestMode) {
      request.mutate({ vehicleId: selected.id, location, note: note.trim() || null }, { onSuccess: done });
      return;
    }
    pick.mutate(
      { vehicleId: selected.id, location },
      {
        onSuccess: (data) => {
          if (data.outcome?.status === 'blocked') {
            void Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning);
            setBlocked({ ...data.outcome, vehicleId: selected.id });
            return;
          }
          done();
        },
      },
    );
  };

  const primaryLabel = locating
    ? t('vehicles.mine.locating')
    : choice === NONE
      ? t('vehicles.mine.noVehicleBtn')
      : kind === 'current'
        ? t('vehicles.mine.confirm')
        : requestMode
          ? t('vehicles.mine.requestBtn')
          : t('vehicles.mine.take');

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={t('vehicles.mine.question')}
      subtitle={t('vehicles.mine.questionHint')}
      scrollable
      footer={
        <View className="flex-row gap-2">
          <Button variant="outline" className="flex-1" onPress={onClose} disabled={busy} label={dismissLabel} />
          <Button
            className="flex-1"
            onPress={() => void submit()}
            loading={busy}
            disabled={hardBlocked}
            label={primaryLabel}
          />
        </View>
      }
    >
      <View className="gap-2">
        {outgoing ? (
          <View className="flex-row items-center gap-3 rounded-2xl border border-warning/40 bg-warning/10 px-3 py-3">
            <KeyRound size={17} color={colors.warning} />
            <View className="min-w-0 flex-1">
              <Text variant="bodyStrong" numberOfLines={1}>
                {t('vehicles.handover.outgoing', { vehicle: outgoing.vehicleName })}
              </Text>
              <Text variant="caption" tone="muted">
                {t('vehicles.handover.waiting', { minutes: minutesLeft(outgoing.expiresAt, Date.now()) })}
              </Text>
            </View>
            <Button
              size="sm"
              variant="ghost"
              loading={cancel.isPending}
              onPress={() => cancel.mutate(outgoing.id)}
              label={t('vehicles.handover.cancel')}
            />
          </View>
        ) : null}

        {options.map((v) => {
          const k = pickKind(v, currentId);
          return (
            <Option
              key={v.id}
              selected={choice === v.id}
              onSelect={() => {
                setChoice(v.id);
                setBlocked(null);
              }}
              icon={k === 'mine' || k === 'current' ? Star : Car}
              title={v.name}
              plate={v.plateNumber}
              note={pickKindText(t, v, k)}
              tone={k === 'occupied' ? 'warning' : k === 'mine' || k === 'current' ? 'primary' : 'muted'}
              tag={needsRequest(k) ? t('vehicles.mine.byRequest') : null}
            />
          );
        })}
        <Option
          selected={choice === NONE}
          onSelect={() => {
            setChoice(NONE);
            setBlocked(null);
          }}
          icon={Footprints}
          title={t('vehicles.mine.noVehicle')}
          note={t('vehicles.mine.noVehicleHint')}
        />

        {blockedHere ? (
          <Callout tone="warning" title={pickBlockText(t, blockedHere.block, blockedHere)} />
        ) : selected && kind && needsRequest(kind) ? (
          <Callout
            tone="info"
            title={t('vehicles.mine.needsRequestHint', {
              who: t(kind === 'occupied' ? 'vehicles.mine.needsRequestHolder' : 'vehicles.mine.needsRequestRegular'),
            })}
          />
        ) : null}

        {requestMode ? (
          <TextField
            label={t('vehicles.handover.noteLabel')}
            value={note}
            maxLength={200}
            placeholder={t('vehicles.handover.notePlaceholder')}
            onChangeText={setNote}
          />
        ) : null}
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
  tone = 'muted',
  tag,
  plate,
}: {
  selected: boolean;
  onSelect: () => void;
  icon: typeof Car;
  title: string;
  note: string;
  tone?: 'muted' | 'warning' | 'primary';
  tag?: string | null;
  plate?: string | null;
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
          selected ? 'bg-primary' : tone === 'primary' ? 'bg-primary/10' : 'bg-muted',
        )}
      >
        <Icon
          size={17}
          color={selected ? colors.primaryForeground : tone === 'primary' ? colors.primary : colors.mutedForeground}
        />
      </View>
      <View className="min-w-0 flex-1 gap-0.5">
        <View className="flex-row items-center gap-2">
          <Text variant="bodyStrong" numberOfLines={1} className="flex-shrink">
            {title}
          </Text>
          <PlateNumber value={plate} />
        </View>
        <Text variant="caption" tone={tone === 'muted' ? 'muted' : tone} numberOfLines={1}>
          {note}
        </Text>
      </View>
      {tag ? (
        <View className="rounded-md bg-muted px-1.5 py-0.5">
          <Text variant="caption" tone="muted">
            {tag}
          </Text>
        </View>
      ) : null}
      {selected ? <Check size={18} color={colors.primary} /> : null}
    </Pressable>
  );
}
