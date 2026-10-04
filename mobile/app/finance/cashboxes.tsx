import { ArrowRight, Banknote, BriefcaseBusiness, CreditCard, Inbox, Landmark, Send, Smartphone, UserRound } from 'lucide-react-native';
import { useState } from 'react';
import { View } from 'react-native';
import {
  moneyPlaceLabel,
  sortMoneyPlaces,
  useCancelMoneyTransfer,
  useConfirmMoneyTransfer,
  useCreateMoneyTransfer,
  useMoneyPlaces,
  useMoneyTransfers,
  useRejectMoneyTransfer,
  type MoneyPlace,
  type MoneyPlaceKind,
  type MoneyPlaceRef,
  type MoneyTransfer,
} from '@/modules/money';
import {
  Badge,
  Button,
  Card,
  CardHeader,
  NumberField,
  Screen,
  ScreenHeader,
  SegmentedControl,
  Select,
  Sheet,
  SkeletonList,
  Text,
  TextField,
} from '~/components/ui';
import { useFormatDate, useTranslation } from '~/i18n';
import { formatMoney, toNumberValue } from '~/lib/format';

const KIND_ICON = {
  cash_drawer: Banknote,
  owner_cash: BriefcaseBusiness,
  bank: Landmark,
  card: CreditCard,
  click: Smartphone,
} as const;
const STATUS_TONE = {
  pending: 'warning',
  confirmed: 'success',
  rejected: 'destructive',
  cancelled: 'neutral',
} as const;

/**
 * «Kassalar» — web `CashboxesPage` ning mobil aksi, AYNAN o'sha qatlam
 * (`modules/money`) ustida. Telefonda ham to'liq ishlaydi: kassir kun
 * oxirida pulni rahbarga shu yerdan topshiradi, rahbar esa ish joyida
 * turib qabul qiladi — kompyuter oldiga borish shart emas.
 */
export default function CashboxesScreen() {
  const { t } = useTranslation();
  const placesQ = useMoneyPlaces();
  const pendingQ = useMoneyTransfers('pending');
  const [tab, setTab] = useState<'pending' | 'history'>('pending');
  const historyQ = useMoneyTransfers('history', tab === 'history');
  const [sendFrom, setSendFrom] = useState<string | null | undefined>(undefined);
  const [rejecting, setRejecting] = useState<MoneyTransfer | null>(null);

  const places = sortMoneyPlaces(placesQ.data ?? []);
  const pending = pendingQ.data ?? [];
  const incoming = pending.filter((tr) => tr.canConfirm);
  const rows = tab === 'pending' ? pending : (historyQ.data ?? []);
  const canSendAny = places.some((p) => p.canSend && p.kind !== 'click');

  return (
    <>
      <ScreenHeader title={t('cashboxes.title')} subtitle={t('cashboxes.description')} />
      <Screen
        onRefresh={() => {
          void placesQ.refetch();
          void pendingQ.refetch();
        }}
        refreshing={placesQ.isRefetching}
      >
        {incoming.length ? (
          <Card tone="warning">
            <CardHeader
              icon={Inbox}
              iconTone="warning"
              title={t('cashboxes.incoming.title', { count: incoming.length })}
            />
            <View className="mt-3 gap-3">
              {incoming.map((tr) => (
                <IncomingItem key={tr.id} transfer={tr} onReject={() => setRejecting(tr)} />
              ))}
            </View>
          </Card>
        ) : null}

        {canSendAny ? (
          <Button
            label={t('cashboxes.send')}
            icon={Send}
            size="lg"
            fullWidth
            onPress={() => setSendFrom(null)}
          />
        ) : null}

        {placesQ.isLoading ? (
          <SkeletonList count={3} />
        ) : (
          places.map((p) => (
            <PlaceCard key={p.id} place={p} onSend={() => setSendFrom(p.id)} />
          ))
        )}

        <SegmentedControl
          value={tab}
          onChange={(v) => setTab(v as 'pending' | 'history')}
          options={[
            { value: 'pending', label: t('cashboxes.tabs.pending') },
            { value: 'history', label: t('cashboxes.tabs.history') },
          ]}
        />
        {rows.length ? (
          rows.map((tr) => <TransferItem key={tr.id} transfer={tr} pending={tab === 'pending'} />)
        ) : (
          <Text variant="caption" tone="muted" className="py-4 text-center">
            {tab === 'pending' ? t('cashboxes.emptyPending') : t('cashboxes.emptyHistory')}
          </Text>
        )}
      </Screen>

      <SendSheet
        visible={sendFrom !== undefined}
        fromId={sendFrom ?? null}
        places={places}
        onClose={() => setSendFrom(undefined)}
      />
      <RejectSheet transfer={rejecting} onClose={() => setRejecting(null)} />
    </>
  );
}

function usePlaceName() {
  const { t } = useTranslation();
  return (p: { kind: MoneyPlaceKind; userName: string | null; name?: string | null }) => {
    const l = moneyPlaceLabel(p);
    return t(l.key, l.params);
  };
}

function PlaceCard({ place: p, onSend }: { place: MoneyPlace; onSend: () => void }) {
  const { t } = useTranslation();
  const name = usePlaceName();
  const Icon = p.kind === 'cash_drawer' && p.userId && !p.mine ? UserRound : KIND_ICON[p.kind];
  const balance = p.balance != null ? Number(p.balance) : null;
  const pendingOut = Number(p.pendingOut ?? 0);
  const pendingIn = Number(p.pendingIn ?? 0);
  return (
    <Card tone={p.mine ? 'primary' : 'default'}>
      <CardHeader
        icon={Icon}
        title={name(p)}
        subtitle={
          p.kind === 'card' && p.userName
            ? t('cashboxes.card.heldBy', { name: p.userName })
            : t(`cashboxes.kindHint.${p.kind}`)
        }
        right={p.mine ? <Badge label={t('cashboxes.mine')} tone="info" /> : undefined}
      />
      <View className="mt-3 gap-1">
        {balance != null ? (
          <Text variant="title" tone={balance < 0 ? 'destructive' : 'default'}>
            {formatMoney(balance)}
          </Text>
        ) : (
          <Text variant="caption" tone="muted">{t('cashboxes.hiddenBalance')}</Text>
        )}
        {pendingOut > 0 ? (
          <Text variant="caption" tone="muted">
            {t('cashboxes.pendingOut', { amount: formatMoney(pendingOut) })}
          </Text>
        ) : null}
        {pendingIn > 0 ? (
          <Text variant="caption" tone="muted">
            {t('cashboxes.pendingIn', { amount: formatMoney(pendingIn) })}
          </Text>
        ) : null}
      </View>
      {p.canSend && p.kind !== 'click' ? (
        <View className="mt-3 items-start">
          <Button label={t('cashboxes.sendFrom')} icon={Send} variant="outline" size="sm" onPress={onSend} />
        </View>
      ) : null}
    </Card>
  );
}

function RouteLine({ from, to }: { from: MoneyPlaceRef; to: MoneyPlaceRef }) {
  const name = usePlaceName();
  return (
    <View className="flex-row flex-wrap items-center gap-1.5">
      <Text variant="body">{name(from)}</Text>
      <ArrowRight size={14} color="#94a3b8" />
      <Text variant="body">{name(to)}</Text>
    </View>
  );
}

function IncomingItem({ transfer: tr, onReject }: { transfer: MoneyTransfer; onReject: () => void }) {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const confirm = useConfirmMoneyTransfer();
  return (
    <View className="gap-2">
      <Text variant="bodyStrong">{formatMoney(Number(tr.amount))}</Text>
      <RouteLine from={tr.from} to={tr.to} />
      <Text variant="caption" tone="muted">
        {[tr.createdByName, formatDateTime(tr.createdAt), tr.note].filter(Boolean).join(' · ')}
      </Text>
      <View className="flex-row gap-2">
        <View className="flex-1">
          <Button label={t('cashboxes.reject')} variant="outline" fullWidth onPress={onReject} />
        </View>
        <View className="flex-1">
          <Button
            label={t('cashboxes.confirm')}
            fullWidth
            haptic="medium"
            loading={confirm.isPending}
            onPress={() => confirm.mutate(tr.id)}
          />
        </View>
      </View>
    </View>
  );
}

function TransferItem({ transfer: tr, pending }: { transfer: MoneyTransfer; pending: boolean }) {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const cancel = useCancelMoneyTransfer();
  return (
    <Card>
      <View className="flex-row items-start justify-between gap-3">
        <View className="flex-1 gap-1">
          <RouteLine from={tr.from} to={tr.to} />
          <Text variant="caption" tone="muted">
            {[tr.createdByName, formatDateTime(tr.createdAt)].filter(Boolean).join(' · ')}
          </Text>
          {tr.note ? <Text variant="caption" tone="muted">{tr.note}</Text> : null}
          {tr.resolvedByName && tr.status !== 'pending' ? (
            <Text variant="caption" tone="muted">
              {t(`cashboxes.resolvedBy.${tr.status}`, { name: tr.resolvedByName })}
            </Text>
          ) : null}
          {tr.resolveNote ? <Text variant="caption" tone="muted">{tr.resolveNote}</Text> : null}
        </View>
        <View className="items-end gap-1.5">
          <Text variant="bodyStrong">{formatMoney(Number(tr.amount))}</Text>
          <Badge label={t(`cashboxes.status.${tr.status}`)} tone={STATUS_TONE[tr.status]} />
        </View>
      </View>
      {pending && tr.canCancel ? (
        <View className="mt-2 items-start">
          <Button
            label={t('cashboxes.cancel')}
            variant="ghost"
            size="sm"
            loading={cancel.isPending}
            onPress={() => cancel.mutate(tr.id)}
          />
        </View>
      ) : null}
    </Card>
  );
}

function SendSheet({
  visible,
  fromId,
  places,
  onClose,
}: {
  visible: boolean;
  fromId: string | null;
  places: MoneyPlace[];
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const name = usePlaceName();
  const create = useCreateMoneyTransfer();
  // Click — bu yerda yo'q: undan pul faqat bankka tushadi (web'dagi tushum oynasi).
  const sources = places.filter((p) => p.canSend && p.kind !== 'click');
  const [from, setFrom] = useState<string | null>(null);
  const [to, setTo] = useState<string | null>(null);
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  // Varaq har ochilganda — tanlangan kassadan boshlanadi.
  const [openedFor, setOpenedFor] = useState<string | null | undefined>(undefined);
  if (visible && openedFor !== fromId) {
    setOpenedFor(fromId);
    setFrom(fromId ?? sources[0]?.id ?? null);
    setTo(null);
    setAmount('');
    setNote('');
  }
  if (!visible && openedFor !== undefined) setOpenedFor(undefined);

  const source = places.find((p) => p.id === from) ?? null;
  const target = places.find((p) => p.id === to) ?? null;
  const value = toNumberValue(amount) ?? 0;
  const available = source?.available != null ? Number(source.available) : null;
  const tooMuch = source?.kind !== 'bank' && available != null && value > available + 0.01;

  return (
    <Sheet visible={visible} onClose={onClose} title={t('cashboxes.dialog.title')} subtitle={t('cashboxes.dialog.description')}>
      <Select
        label={t('cashboxes.dialog.from')}
        value={from}
        onChange={(v) => {
          setFrom(v);
          if (v === to) setTo(null);
        }}
        options={sources.map((p) => ({ value: p.id, label: name(p) }))}
      />
      <Select
        label={t('cashboxes.dialog.to')}
        placeholder={t('cashboxes.dialog.pick')}
        value={to}
        onChange={setTo}
        options={places
          .filter((p) => p.id !== from && p.kind !== 'click')
          .map((p) => ({ value: p.id, label: name(p) }))}
      />
      <NumberField
        label={t('cashboxes.dialog.amount')}
        value={amount}
        onChangeValue={setAmount}
        error={tooMuch ? t('cashboxes.dialog.tooMuch', { amount: formatMoney(Math.max(0, available ?? 0)) }) : undefined}
        hint={
          available != null && source?.kind !== 'bank'
            ? t('cashboxes.dialog.all', { amount: formatMoney(available) })
            : undefined
        }
      />
      <TextField
        label={t('cashboxes.dialog.note')}
        placeholder={t('cashboxes.dialog.notePlaceholder')}
        value={note}
        onChangeText={setNote}
      />
      {target ? (
        <Text variant="caption" tone="muted">
          {target.canSend
            ? t('cashboxes.dialog.instant')
            : t('cashboxes.dialog.needsConfirm', { to: name(target) })}
        </Text>
      ) : null}
      <Button
        label={target?.canSend ? t('cashboxes.dialog.submitMove') : t('cashboxes.dialog.submit')}
        size="lg"
        fullWidth
        haptic="medium"
        loading={create.isPending}
        disabled={!source || !target || value <= 0 || tooMuch}
        onPress={() =>
          create.mutate(
            { fromPlaceId: from!, toPlaceId: to!, amount: value, note: note.trim() || undefined },
            { onSuccess: onClose },
          )
        }
      />
    </Sheet>
  );
}

function RejectSheet({ transfer, onClose }: { transfer: MoneyTransfer | null; onClose: () => void }) {
  const { t } = useTranslation();
  const reject = useRejectMoneyTransfer();
  const [note, setNote] = useState('');
  return (
    <Sheet
      visible={!!transfer}
      onClose={onClose}
      title={t('cashboxes.rejectTitle')}
      subtitle={transfer ? t('cashboxes.rejectDesc', { amount: formatMoney(Number(transfer.amount)) }) : undefined}
    >
      <TextField
        placeholder={t('cashboxes.rejectPlaceholder')}
        value={note}
        onChangeText={setNote}
      />
      <Button
        label={t('cashboxes.reject')}
        variant="destructive"
        size="lg"
        fullWidth
        loading={reject.isPending}
        onPress={() =>
          transfer &&
          reject.mutate(
            { id: transfer.id, note: note.trim() || undefined },
            {
              onSuccess: () => {
                setNote('');
                onClose();
              },
            },
          )
        }
      />
    </Sheet>
  );
}
