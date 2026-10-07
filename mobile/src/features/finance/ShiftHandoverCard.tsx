import { useState } from 'react';
import { View } from 'react-native';
import { Repeat } from 'lucide-react-native';
import {
  useAcceptShift,
  useCancelShift,
  useCashShifts,
  useCountShift,
  useRejectShift,
  type CashShiftRow,
} from '@/modules/money';
import { Badge, Button, Card, CardHeader, NumberField, Sheet, Text, TextField } from '~/components/ui';
import { useFormatDate, useTranslation } from '~/i18n';
import { formatMoney, toNumberValue } from '~/lib/format';

function diffLabel(diff: number, ok: string) {
  if (Math.abs(diff) < 0.01) return ok;
  return `${diff > 0 ? '+' : '−'}${formatMoney(Math.abs(diff))}`;
}

/**
 * Smena topshirish (kassa-model.md, 6-qoida) — web'dagi `ShiftHandoverCard`
 * bilan bir xil qoida. Telefonda TO'LIQ ishlaydi: kassirlar almashayotganda
 * ikkalasi ham kassa oldida, telefon bilan turadi — kompyuterga yugurtirish
 * smenani sanamasdan topshirishga olib kelardi. Korxonada bitta kassir
 * bo'lsa karta chizilmaydi (`enabled`).
 */
export function ShiftHandoverCard({ placeId }: { placeId: string }) {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const { data } = useCashShifts(placeId);
  const accept = useAcceptShift();
  const cancel = useCancelShift();
  const [counting, setCounting] = useState(false);
  const [rejecting, setRejecting] = useState<CashShiftRow | null>(null);

  if (!data?.enabled) return null;
  const pending = data.rows.find((r) => r.status === 'pending') ?? null;
  const recent = data.rows.filter((r) => r.status === 'accepted').slice(0, 3);
  if (!pending && !data.canCount && !recent.length) return null;
  const busy = accept.isPending || cancel.isPending;

  return (
    <Card>
      <CardHeader icon={Repeat} title={t('cashboxes.shift.title')} subtitle={t('cashboxes.shift.hint')} />

      {pending ? (
        <View className="mt-3 gap-2">
          <Text variant="bodyStrong">
            {t('cashboxes.shift.pendingLine', {
              name: pending.countedByName ?? '—',
              counted: formatMoney(Number(pending.counted)),
            })}
          </Text>
          <Text variant="caption" tone="muted">
            {[
              formatDateTime(pending.countedAt),
              t('cashboxes.shift.expected', { amount: formatMoney(Number(pending.expected)) }),
              t('cashboxes.shift.diff', {
                diff: diffLabel(Number(pending.difference), t('cashboxes.shift.diffOk')),
              }),
              pending.note,
            ]
              .filter(Boolean)
              .join(' · ')}
          </Text>
          {pending.canAccept ? (
            <View className="flex-row gap-2">
              <Button
                label={t('cashboxes.reject')}
                variant="outline"
                size="sm"
                disabled={busy}
                onPress={() => setRejecting(pending)}
              />
              <Button
                label={t('cashboxes.shift.accept')}
                size="sm"
                haptic="success"
                loading={accept.isPending}
                onPress={() => accept.mutate(pending.id)}
              />
            </View>
          ) : (
            <View className="flex-row items-center gap-2">
              <Badge label={t('cashboxes.shift.waiting')} tone="warning" />
              {pending.canCancel ? (
                <Button
                  label={t('cashboxes.cancel')}
                  variant="ghost"
                  size="sm"
                  loading={cancel.isPending}
                  onPress={() => cancel.mutate(pending.id)}
                />
              ) : null}
            </View>
          )}
        </View>
      ) : data.canCount ? (
        <View className="mt-3 items-start">
          <Button
            label={t('cashboxes.shift.action')}
            icon={Repeat}
            variant="outline"
            size="sm"
            onPress={() => setCounting(true)}
          />
        </View>
      ) : null}

      {recent.length ? (
        <View className="mt-3 gap-2">
          {recent.map((r) => (
            <View key={r.id} className="flex-row items-start justify-between gap-3">
              <View className="flex-1">
                <Text variant="body">
                  {t('cashboxes.shift.doneLine', {
                    from: r.countedByName ?? '—',
                    to: r.resolvedByName ?? '—',
                  })}
                </Text>
                <Text variant="caption" tone="muted">
                  {[r.resolvedAt ? formatDateTime(r.resolvedAt) : null, r.note]
                    .filter(Boolean)
                    .join(' · ')}
                </Text>
              </View>
              <Text variant="bodyStrong" tone={Number(r.difference) < -0.005 ? 'destructive' : undefined}>
                {diffLabel(Number(r.difference), t('cashboxes.shift.diffOk'))}
              </Text>
            </View>
          ))}
        </View>
      ) : null}

      <CountSheet
        visible={counting}
        onClose={() => setCounting(false)}
        placeId={placeId}
        expected={data.expected != null ? Number(data.expected) : null}
      />
      <RejectSheet shift={rejecting} onClose={() => setRejecting(null)} />
    </Card>
  );
}

function CountSheet({
  visible,
  onClose,
  placeId,
  expected,
}: {
  visible: boolean;
  onClose: () => void;
  placeId: string;
  expected: number | null;
}) {
  const { t } = useTranslation();
  const count = useCountShift();
  const [counted, setCounted] = useState('');
  const [note, setNote] = useState('');
  const value = toNumberValue(counted);
  const diff = value != null && expected != null ? value - expected : null;
  // Farq bilan topshirishda sabab majburiy (server ham rad etadi).
  const noteMissing = diff != null && Math.abs(diff) >= 0.01 && note.trim().length < 2;
  const close = () => {
    setCounted('');
    setNote('');
    onClose();
  };
  return (
    <Sheet
      visible={visible}
      onClose={close}
      title={t('cashboxes.shift.dialogTitle')}
      subtitle={t('cashboxes.shift.dialogDesc')}
    >
      <NumberField
        label={t('cashboxes.shift.countedLabel')}
        value={counted}
        onChangeValue={setCounted}
        hint={
          diff != null
            ? t('cashboxes.shift.diff', { diff: diffLabel(diff, t('cashboxes.shift.diffOk')) })
            : expected != null
              ? t('cashboxes.shift.expected', { amount: formatMoney(expected) })
              : undefined
        }
      />
      <TextField
        label={t('cashboxes.shift.noteLabel')}
        placeholder={t('cashboxes.shift.notePlaceholder')}
        value={note}
        onChangeText={setNote}
      />
      <Text variant="caption" tone="muted">
        {t('cashboxes.shift.dialogHint')}
      </Text>
      <Button
        label={t('cashboxes.shift.submit')}
        size="lg"
        fullWidth
        haptic="medium"
        loading={count.isPending}
        disabled={value == null || noteMissing}
        onPress={() =>
          value != null &&
          count.mutate(
            { placeId, countedCash: value, note: note.trim() || undefined },
            { onSuccess: close },
          )
        }
      />
    </Sheet>
  );
}

function RejectSheet({ shift, onClose }: { shift: CashShiftRow | null; onClose: () => void }) {
  const { t } = useTranslation();
  const reject = useRejectShift();
  const [note, setNote] = useState('');
  const close = () => {
    setNote('');
    onClose();
  };
  return (
    <Sheet
      visible={!!shift}
      onClose={close}
      title={t('cashboxes.shift.rejectTitle')}
      subtitle={t('cashboxes.shift.rejectDesc')}
    >
      <TextField
        placeholder={t('cashboxes.shift.rejectPlaceholder')}
        value={note}
        onChangeText={setNote}
      />
      <Button
        label={t('cashboxes.reject')}
        variant="destructive"
        size="lg"
        fullWidth
        loading={reject.isPending}
        disabled={note.trim().length < 2}
        onPress={() =>
          shift && reject.mutate({ id: shift.id, note: note.trim() }, { onSuccess: close })
        }
      />
    </Sheet>
  );
}
