import { useState } from 'react';
import { Linking, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';
import { Copy, KeyRound, MessageSquare, MoreHorizontal, OctagonX, Power, RotateCcw } from 'lucide-react-native';
import {
  engineGprsCheck,
  engineSmsCommand,
  engineStateTone,
  isEngineBlocked,
  useVehicleEngineCommand,
  useVehicleTrackerSetup,
  vehicleStatus,
  type Vehicle,
  type VehicleEngineAction,
  type VehicleEngineChannel,
} from '@/modules/driver-tracking';
import {
  Button,
  Callout,
  Card,
  CheckboxRow,
  IconButton,
  SegmentedControl,
  Sheet,
  Text,
  TextField,
  appToast,
} from '~/components/ui';
import { useFormatDate, useTranslation } from '~/i18n';
import { useThemeColors } from '~/theme/ThemeProvider';

/** Backend `ENGINE_REASON_MIN` bilan bir xil. */
const REASON_MIN = 3;

/**
 * «Hozir» blokidagi dvigatel — web `VehicleEngineSection` bilan bir xil
 * qoida: oddiy holatda tinch qator («⋯» → bloklash), bloklangan /
 * javob kutilayotganida rangli karta va katta «Dvigatelni yoqish».
 * Telefonda TO'LIQ: o'g'irlik paytida rahbar aynan telefon bilan bo'ladi.
 */
export function VehicleEngineCard({
  vehicle,
  canControl,
  now,
}: {
  vehicle: Vehicle;
  canControl: boolean;
  now: number;
}) {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const colors = useThemeColors();
  const [action, setAction] = useState<VehicleEngineAction | null>(null);
  const engine = vehicle.engine;
  const state = engine?.state ?? 'normal';
  const blocked = isEngineBlocked(state);
  const last = engine?.last;

  const sheet = action ? (
    <EngineSheet vehicle={vehicle} action={action} now={now} onClose={() => setAction(null)} />
  ) : null;

  if (!blocked) {
    if (!canControl) return null;
    return (
      <Card className="py-1">
        <View className="flex-row items-center gap-3">
          <Power size={18} color={colors.mutedForeground} />
          <Text tone="muted" className="flex-1">
            {t('vehicles.engine.title')} · {t('vehicles.engine.state.normal').toLowerCase()}
          </Text>
          <IconButton
            icon={MoreHorizontal}
            accessibilityLabel={t('vehicles.engine.stop')}
            onPress={() => setAction('stop')}
          />
        </View>
        {sheet}
      </Card>
    );
  }

  const danger = engineStateTone(state) === 'danger';
  return (
    <>
      <Callout
        tone={danger ? 'destructive' : 'warning'}
        icon={OctagonX}
        title={t(`vehicles.engine.state.${state}`)}
        description={[
          last ? t('vehicles.engine.meta', { time: formatDateTime(last.requestedAt), name: last.byName ?? '—' }) : null,
          last?.reason ? t('vehicles.engine.reason', { reason: last.reason }) : null,
          // Trackerning o'z javobi va «o't olmasligini tekshiring» — web kartasi bilan bir xil.
          last?.result ? `${t('vehicles.engine.trackerReply')} ${last.result}` : null,
          state === 'blocked' ? t('vehicles.engine.checkHint') : null,
          state.endsWith('NoReply') ? t('vehicles.engine.noReplyHint') : null,
        ]
          .filter(Boolean)
          .join('\n')}
      />
      {canControl ? (
        <View className="gap-2">
          <Button icon={KeyRound} label={t('vehicles.engine.resume')} onPress={() => setAction('resume')} />
          {state === 'stopNoReply' ? (
            <Button
              variant="outline"
              icon={RotateCcw}
              label={t('vehicles.engine.retryStop')}
              onPress={() => setAction('stop')}
            />
          ) : null}
        </View>
      ) : null}
      {sheet}
    </>
  );
}

/**
 * Bloklash / yoqish varag'i — web `VehicleEngineDialog` qoidalari: server
 * orqali faqat tracker ulangan va (bloklashda) mashina turgan bo'lsa,
 * sekin yurayotgani — alohida belgi bilan; aks holda sababi aytiladi va
 * SMS yo'li ochiladi. Telefonda SMS ilovasi buyruq yozilgan holda ochiladi.
 */
function EngineSheet({
  vehicle,
  action,
  now,
  onClose,
}: {
  vehicle: Vehicle;
  action: VehicleEngineAction;
  now: number;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const { data: setup } = useVehicleTrackerSetup(true);
  const { check, speedKmh } = engineGprsCheck(vehicle, action, Boolean(setup?.engineGprs), now);
  const gprsOpen = check === 'ok' || check === 'moving';
  const [picked, setPicked] = useState<VehicleEngineChannel | null>(null);
  const channel: VehicleEngineChannel = picked ?? (gprsOpen ? 'gprs' : 'sms');
  const [reason, setReason] = useState('');
  const [confirmMoving, setConfirmMoving] = useState(false);
  const command = useVehicleEngineCommand();
  const stop = action === 'stop';
  const useGprs = channel === 'gprs' && gprsOpen;
  const phone = vehicle.tracker?.simPhone ?? null;
  const sms = engineSmsCommand(action);
  const status = vehicleStatus(t, vehicle, now);
  const canSubmit =
    (!stop || reason.trim().length >= REASON_MIN) &&
    (!useGprs || check !== 'moving' || confirmMoving) &&
    !command.isPending;

  const submit = () =>
    command.mutate(
      {
        id: vehicle.id,
        input: {
          action,
          channel: useGprs ? 'gprs' : 'sms',
          reason: reason.trim() || null,
          confirmMoving: useGprs && check === 'moving' && confirmMoving,
        },
      },
      { onSuccess: onClose },
    );

  return (
    <Sheet
      visible
      onClose={onClose}
      title={t(stop ? 'vehicles.engine.dialog.stopTitle' : 'vehicles.engine.dialog.resumeTitle', {
        name: vehicle.name,
      })}
      scrollable
      footer={
        <Button
          variant={stop && useGprs ? 'destructive' : 'primary'}
          icon={useGprs ? (stop ? OctagonX : KeyRound) : MessageSquare}
          label={
            !useGprs
              ? t('vehicles.engine.dialog.smsDone')
              : stop
                ? t('vehicles.engine.dialog.confirmStop')
                : t('vehicles.engine.dialog.confirmResume')
          }
          loading={command.isPending}
          disabled={!canSubmit}
          onPress={submit}
        />
      }
    >
      <View className="gap-3">
        {stop ? (
          <Callout tone="warning" icon={OctagonX} title={t('vehicles.engine.dialog.stopWarning')} />
        ) : (
          <Text tone="muted">{t('vehicles.engine.dialog.resumeText')}</Text>
        )}
        <Text>
          <Text tone="muted">{t('vehicles.engine.dialog.now')}: </Text>
          <Text variant="bodyStrong" tone={status.attention ? 'warning' : 'default'}>
            {status.text}
          </Text>
        </Text>

        {gprsOpen ? (
          <SegmentedControl
            value={channel}
            onChange={setPicked}
            options={[
              { value: 'gprs', label: t('vehicles.engine.dialog.gprsTab') },
              { value: 'sms', label: t('vehicles.engine.dialog.smsTab') },
            ]}
          />
        ) : (
          <Callout
            tone="info"
            title={
              check === 'tooFast'
                ? t('vehicles.engine.dialog.tooFast', { speed: speedKmh })
                : t(`vehicles.engine.dialog.${check}`)
            }
          />
        )}

        {useGprs && check === 'moving' ? (
          <CheckboxRow
            label={t('vehicles.engine.dialog.movingConfirm', { speed: speedKmh })}
            checked={confirmMoving}
            onToggle={() => setConfirmMoving((v) => !v)}
          />
        ) : null}

        {!useGprs ? (
          <Card className="gap-2">
            <Text>
              {phone ? t('vehicles.engine.dialog.smsTo', { phone }) : t('vehicles.engine.dialog.smsToNoPhone')}
            </Text>
            <Text variant="heading" className="font-mono">
              {sms}
            </Text>
            <Text variant="caption" tone="muted">
              {t('vehicles.engine.dialog.smsPassword')}
            </Text>
            <View className="flex-row flex-wrap gap-2">
              {phone ? (
                <Button
                  size="sm"
                  icon={MessageSquare}
                  label={t('vehicles.engine.dialog.smsOpen')}
                  onPress={() =>
                    void Linking.openURL(`sms:${phone}?body=${encodeURIComponent(sms)}`).catch(() => undefined)
                  }
                />
              ) : null}
              <Button
                size="sm"
                variant="outline"
                icon={Copy}
                label={t('common.actions.copy')}
                onPress={() => void Clipboard.setStringAsync(sms).then(() => appToast.success(t('vehicles.copied')))}
              />
            </View>
            <Text variant="caption" tone="muted">
              {t('vehicles.engine.dialog.smsAfter')}
            </Text>
          </Card>
        ) : null}

        <TextField
          label={stop ? t('vehicles.engine.dialog.reason') : t('vehicles.engine.dialog.note')}
          value={reason}
          onChangeText={setReason}
          placeholder={stop ? t('vehicles.engine.dialog.reasonPlaceholder') : undefined}
          maxLength={300}
          multiline
        />
      </View>
    </Sheet>
  );
}
