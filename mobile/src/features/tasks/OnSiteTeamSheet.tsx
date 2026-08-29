import { useMemo, useState } from 'react';
import { View } from 'react-native';
import type { WasherShare } from '@/modules/orders/types/order.types';
import { useOrderFormData, useSetOnSiteWashers } from '@/modules/orders';
import {
  Button,
  CheckboxRow,
  Divider,
  NumberField,
  Sheet,
  Text,
} from '~/components/ui';
import { useTranslation } from '~/i18n';
import { LeadStar } from '~/features/tasks/TeamShareList';
import {
  equalPercents,
  parsePercentInput,
  percentSum,
  sharesSumOk,
  toSharePayload,
  type PercentMap,
} from '~/lib/team-shares';

/** Backend ulushni 0..1 yoki 0..100 da qaytarishi mumkin. */
function shareToPercent(share?: string | null): number {
  if (share == null || share === '') return 0;
  const value = Number(share);
  if (Number.isNaN(value)) return 0;
  return value <= 1
    ? Math.round(value * 1000) / 10
    : Math.round(value * 10) / 10;
}

/**
 * Joyida yuvish jamoasi — buyurtma darajasida.
 *
 * `WasherManagerSheet` sexdagi BUYUM jamoasi bilan ishlaydi, bu esa
 * buyurtma bilan: joyida yuvishda hamma buyum bitta tashrifda bajariladi,
 * shuning uchun ulush ham bir marta taqsimlanadi.
 */
export function OnSiteTeamSheet({
  visible,
  onClose,
  orderId,
  leadId,
  washers,
}: {
  visible: boolean;
  onClose: () => void;
  orderId: string;
  leadId: string | null;
  washers: WasherShare[];
}) {
  const { t } = useTranslation();
  const { data: formData } = useOrderFormData();
  const setWashers = useSetOnSiteWashers();

  const options = (formData?.onSiteWashers ?? []).filter(
    (option) => option.id !== leadId,
  );

  const [selection, setSelection] = useState<string[]>([]);
  const [percents, setPercents] = useState<PercentMap>({});
  const [initKey, setInitKey] = useState<string | null>(null);

  // Faqat varaq ochilganda serverdagi holatdan tiklanadi — tahrir
  // jarayonida ro'yxat o'z-o'zidan qayta yozilmasin.
  const openKey = visible ? orderId : null;
  if (openKey !== initKey) {
    setInitKey(openKey);
    if (openKey) {
      const helpers = washers
        .map((washer) => washer.workerId)
        .filter((id) => id !== leadId);
      setSelection(helpers);
      const ids = [...(leadId ? [leadId] : []), ...helpers];
      const map: PercentMap = {};
      for (const id of ids) {
        map[id] = shareToPercent(
          washers.find((washer) => washer.workerId === id)?.share,
        );
      }
      const sum = Object.values(map).reduce((acc, value) => acc + value, 0);
      setPercents(
        ids.length === 0 || Math.abs(sum - 100) > 0.5 ? equalPercents(ids) : map,
      );
    }
  }

  const teamRows = useMemo(() => {
    const ids = [...(leadId ? [leadId] : []), ...selection];
    return ids.map((id) => ({
      workerId: id,
      isLead: id === leadId,
      fullName:
        washers.find((washer) => washer.workerId === id)?.workerName ||
        (formData?.onSiteWashers ?? []).find((option) => option.id === id)
          ?.fullName ||
        '—',
    }));
  }, [leadId, selection, washers, formData?.onSiteWashers]);

  const teamIds = teamRows.map((row) => row.workerId);
  const sum = percentSum(teamIds, percents);
  const sumOk = sharesSumOk(sum);

  const toggle = (id: string) => {
    const next = selection.includes(id)
      ? selection.filter((value) => value !== id)
      : [...selection, id];
    setSelection(next);
    setPercents(equalPercents([...(leadId ? [leadId] : []), ...next]));
  };

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={t('tasks.washers.editTitle')}
      subtitle={t('tasks.washers.editDesc')}
      scrollable
      footer={
        <Button
          label={t('common.actions.save')}
          size="lg"
          fullWidth
          haptic="success"
          loading={setWashers.isPending}
          disabled={!sumOk}
          onPress={() =>
            setWashers.mutate(
              {
                orderId,
                washerIds: selection,
                shares: toSharePayload(teamIds, percents),
              },
              { onSuccess: onClose },
            )
          }
        />
      }
    >
      <TeamPicker
        options={options}
        selection={selection}
        onToggle={toggle}
      />

      <TeamShares
        rows={teamRows}
        percents={percents}
        onChange={setPercents}
        onEqualize={() => setPercents(equalPercents(teamIds))}
        sum={sum}
        sumOk={sumOk}
      />
    </Sheet>
  );
}

/** Yordamchilarni tanlash ro'yxati — boshlash va boshqarishda bir xil. */
export function TeamPicker({
  options,
  selection,
  onToggle,
}: {
  options: { id: string; fullName: string }[];
  selection: string[];
  onToggle: (id: string) => void;
}) {
  const { t } = useTranslation();

  return (
    <View className="gap-2">
      <Text variant="label" tone="muted" className="uppercase">
        {t('tasks.washers.assignHelpers')}
      </Text>
      <View className="overflow-hidden rounded-xl border border-border">
        {options.map((option, index) => (
          <View key={option.id}>
            {index > 0 ? <Divider /> : null}
            <CheckboxRow
              label={option.fullName}
              checked={selection.includes(option.id)}
              onToggle={() => onToggle(option.id)}
            />
          </View>
        ))}
        {options.length === 0 ? (
          <View className="p-4">
            <Text variant="body" tone="muted">
              {t('common.search.noResults')}
            </Text>
          </View>
        ) : null}
      </View>
    </View>
  );
}

/** Ulush maydonlari — foizlar yig'indisi 100 bo'lishi shart. */
export function TeamShares({
  rows,
  percents,
  onChange,
  onEqualize,
  sum,
  sumOk,
}: {
  rows: { workerId: string; fullName: string; isLead?: boolean }[];
  percents: PercentMap;
  onChange: (next: PercentMap) => void;
  onEqualize: () => void;
  sum: number;
  sumOk: boolean;
}) {
  const { t } = useTranslation();
  if (rows.length === 0) return null;

  return (
    <View className="gap-2">
      <View className="flex-row items-center justify-between gap-2">
        <Text variant="label" tone="muted" className="uppercase">
          {t('tasks.washers.shareTitle')}
        </Text>
        <Button
          label={t('tasks.washers.equalize')}
          size="sm"
          variant="ghost"
          onPress={onEqualize}
        />
      </View>

      {rows.map((row) => (
        <View key={row.workerId} className="flex-row items-center gap-3">
          <View className="min-w-0 flex-1 flex-row items-center gap-1.5">
            <Text variant="body" className="shrink" numberOfLines={1}>
              {row.fullName}
            </Text>
            {row.isLead ? <LeadStar /> : null}
          </View>
          <View className="w-24">
            <NumberField
              value={String(percents[row.workerId] ?? 0)}
              onChangeValue={(value) => {
                const parsed = parsePercentInput(value);
                if (parsed === null) return;
                onChange({ ...percents, [row.workerId]: parsed });
              }}
              suffix="%"
            />
          </View>
        </View>
      ))}

      <Text
        variant="caption"
        tone={sumOk ? 'muted' : 'destructive'}
        className="text-right"
      >
        {t('tasks.washers.shareSum', { sum })}
        {sumOk ? '' : ` · ${t('tasks.washers.shareSumHint')}`}
      </Text>
    </View>
  );
}
