import { useMemo, useState } from 'react';
import { View } from 'react-native';
import {
  useApprovePackager,
  useApproveWasher,
  useRejectPackager,
  useRejectWasher,
  useSetPackagers,
  useSetWashers,
} from '@/modules/orders';
import {
  Button,
  CheckboxRow,
  Divider,
  NumberField,
  Sheet,
  Text,
} from '~/components/ui';
import { LeadStar, TeamShareList } from '~/features/tasks/TeamShareList';
import { useTranslation } from '~/i18n';
import {
  equalPercents,
  parsePercentInput,
  percentSum,
  sharesSumOk,
  toSharePayload,
  type PercentMap,
} from '~/lib/team-shares';

/**
 * Backend ikki shaklda qaytaradi: buyum tafsilotida `worker.fullName`,
 * navbat ro'yxatida esa yassi `workerName`. Ikkalasini ham qabul qilamiz.
 */
export interface TeamMemberRow {
  workerId: string;
  isLead?: boolean;
  approved?: boolean;
  share?: string | null;
  workerName?: string | null;
  worker?: { fullName: string } | null;
}

function memberName(member: TeamMemberRow): string {
  return member.worker?.fullName ?? member.workerName ?? '—';
}

/** Backend ulushni 0..1 yoki 0..100 da qaytarishi mumkin. */
function shareToPercent(share?: string | null): number {
  if (share == null || share === '') return 0;
  const value = Number(share);
  if (Number.isNaN(value)) return 0;
  return value <= 1 ? Math.round(value * 1000) / 10 : Math.round(value * 10) / 10;
}

function percentsFromRows(ids: string[], rows: TeamMemberRow[]): PercentMap {
  const byId = new Map(rows.map((row) => [row.workerId, row]));
  const map: PercentMap = {};
  for (const id of ids) map[id] = shareToPercent(byId.get(id)?.share);
  const sum = Object.values(map).reduce((acc, value) => acc + value, 0);
  if (ids.length === 0 || Math.abs(sum - 100) > 0.5) return equalPercents(ids);
  return map;
}

/**
 * Buyum jamoasini boshqarish — web'dagi `WasherManagerDialog` ning mobil
 * ko'zgusi. Qo'shilish so'rovini tasdiqlash/rad etish, yordamchilarni
 * belgilash va ulushlarni taqsimlash.
 *
 * Ulush hisobi ULASHILGAN (`lib/team-shares`): u ish haqiga aylanadi,
 * shuning uchun yaxlitlash ikkala platformada bir xil bo'lishi shart.
 */
export function WasherManagerSheet({
  visible,
  onClose,
  itemId,
  shortId,
  members,
  options,
  kind = 'washer',
}: {
  visible: boolean;
  onClose: () => void;
  itemId: string;
  shortId: string;
  members: TeamMemberRow[];
  options: { id: string; fullName: string }[];
  kind?: 'washer' | 'packager';
}) {
  const { t } = useTranslation();

  const approveWasher = useApproveWasher();
  const rejectWasher = useRejectWasher();
  const setWashers = useSetWashers();
  const approvePackager = useApprovePackager();
  const rejectPackager = useRejectPackager();
  const setPackagers = useSetPackagers();

  const isPack = kind === 'packager';
  const tkey = isPack ? 'tasks.packagers' : 'tasks.washers';
  const approve = isPack ? approvePackager : approveWasher;
  const reject = isPack ? rejectPackager : rejectWasher;
  const saving = isPack ? setPackagers.isPending : setWashers.isPending;

  const active = members.filter((member) => member.approved !== false);
  const pending = members.filter((member) => member.approved === false);
  const lead = active.find((member) => member.isLead);

  const [selection, setSelection] = useState<string[]>([]);
  const [percents, setPercents] = useState<PercentMap>({});
  const [initKey, setInitKey] = useState<string | null>(null);

  // Faqat varaq ochilganda (yoki boshqa buyumga o'tilganda) tiklanadi —
  // tahrir jarayonida ro'yxat o'z-o'zidan qayta yozilmasin.
  const openKey = visible ? itemId : null;
  if (openKey !== initKey) {
    setInitKey(openKey);
    if (openKey) {
      const helpers = active
        .filter((member) => !member.isLead)
        .map((member) => member.workerId);
      setSelection(helpers);
      setPercents(
        percentsFromRows(
          [...(lead ? [lead.workerId] : []), ...helpers],
          members,
        ),
      );
    }
  }

  const pickable = options.filter((option) => option.id !== lead?.workerId);

  const teamRows = useMemo(() => {
    const ids = [...(lead ? [lead.workerId] : []), ...selection];
    return ids.map((id) => ({
      workerId: id,
      isLead: id === lead?.workerId,
      fullName:
        (() => {
          const found = members.find((member) => member.workerId === id);
          if (found) return memberName(found);
          return options.find((option) => option.id === id)?.fullName ?? '—';
        })(),
    }));
  }, [lead, selection, members, options]);

  const teamIds = teamRows.map((row) => row.workerId);
  const sum = percentSum(teamIds, percents);
  const sumOk = sharesSumOk(sum);

  const toggle = (id: string) => {
    const next = selection.includes(id)
      ? selection.filter((value) => value !== id)
      : [...selection, id];
    setSelection(next);
    setPercents(equalPercents([...(lead ? [lead.workerId] : []), ...next]));
  };

  const handleSave = () => {
    if (!sumOk) return;
    const shares = toSharePayload(teamIds, percents);
    const onSuccess = () => onClose();
    if (isPack) {
      setPackagers.mutate({ itemId, packagerIds: selection, shares }, { onSuccess });
    } else {
      setWashers.mutate({ itemId, washerIds: selection, shares }, { onSuccess });
    }
  };

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={`${shortId} — ${t(`${tkey}.editTitle`)}`}
      subtitle={t(`${tkey}.editDesc`)}
      scrollable
      footer={
        <Button
          label={t('common.actions.save')}
          size="lg"
          fullWidth
          haptic="success"
          loading={saving}
          disabled={!sumOk}
          onPress={handleSave}
        />
      }
    >
      {active.length > 0 ? (
        <View className="gap-2">
          <Text variant="label" tone="muted" className="uppercase">
            {t(
              isPack
                ? 'orderDetail.fields.packagers'
                : 'orderDetail.fields.washers',
            )}
          </Text>
          <TeamShareList
            members={active.map((member) => ({
              workerId: member.workerId,
              worker: member.worker,
              workerName: member.workerName,
              share: member.share ?? '0',
              isLead: member.isLead,
              approved: member.approved,
            }))}
          />
        </View>
      ) : null}

      {pending.length > 0 ? (
        <View className="gap-2 rounded-xl border border-warning/30 bg-warning/10 p-3">
          <Text variant="label" tone="warning">
            {t(`${tkey}.pendingRequests`)}
          </Text>
          {pending.map((member) => (
            <View
              key={member.workerId}
              className="flex-row items-center gap-2"
            >
              <Text variant="body" className="flex-1" numberOfLines={1}>
                {memberName(member)}
              </Text>
              <Button
                label={t('tasks.washers.approve')}
                size="sm"
                variant="secondary"
                loading={approve.isPending}
                onPress={() =>
                  approve.mutate({ itemId, workerId: member.workerId })
                }
              />
              <Button
                label={t('tasks.washers.reject')}
                size="sm"
                variant="ghost"
                loading={reject.isPending}
                onPress={() =>
                  reject.mutate({ itemId, workerId: member.workerId })
                }
              />
            </View>
          ))}
        </View>
      ) : null}

      <View className="gap-2">
        <Text variant="label" tone="muted" className="uppercase">
          {t(`${tkey}.assignHelpers`)}
        </Text>
        <View className="overflow-hidden rounded-xl border border-border">
          {pickable.map((option, index) => (
            <View key={option.id}>
              {index > 0 ? <Divider /> : null}
              <CheckboxRow
                label={option.fullName}
                checked={selection.includes(option.id)}
                onToggle={() => toggle(option.id)}
              />
            </View>
          ))}
          {pickable.length === 0 ? (
            <View className="p-4">
              <Text variant="body" tone="muted">
                {t('common.search.noResults')}
              </Text>
            </View>
          ) : null}
        </View>
      </View>

      {teamRows.length > 0 ? (
        <View className="gap-2">
          <View className="flex-row items-center justify-between gap-2">
            <Text variant="label" tone="muted" className="uppercase">
              {t('tasks.washers.shareTitle')}
            </Text>
            <Button
              label={t('tasks.washers.equalize')}
              size="sm"
              variant="ghost"
              onPress={() => setPercents(equalPercents(teamIds))}
            />
          </View>

          {teamRows.map((row) => (
            <View key={row.workerId} className="flex-row items-center gap-3">
              <View className="min-w-0 flex-1 flex-row items-center gap-1.5">
                <Text
                  variant="body"
                  className="shrink"
                  numberOfLines={1}
                >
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
                    setPercents((prev) => ({
                      ...prev,
                      [row.workerId]: parsed,
                    }));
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
      ) : null}
    </Sheet>
  );
}
