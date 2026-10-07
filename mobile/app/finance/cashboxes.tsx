import { BookOpenText } from 'lucide-react-native';
import { MoneyGuideSheet } from '~/features/finance/MoneyGuideSheet';
import { ArrowRight, Banknote, BriefcaseBusiness, CreditCard, Inbox, Landmark, Send, Smartphone, Truck, UserRound, Wallet } from 'lucide-react-native';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { usePendingHandovers } from '@/modules/payments/hooks/usePayments';
import { useCurrentRole } from '~/stores/auth-store';
import { View } from 'react-native';
import {
  moneyPlaceLabel,
  moneyPlacePurposeKey,
  newRequestId,
  sortMoneyPlaces,
  useAnswerMoveHint,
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
  IconButton,
  Callout,
  Card,
  CardHeader,
  ConfirmSheet,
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
import { CashAckCard } from '~/features/finance/CashAckCard';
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
  const [guideOpen, setGuideOpen] = useState(false);
  const placesQ = useMoneyPlaces();
  const router = useRouter();
  const role = useCurrentRole();
  // Web `StaffCashStrip` aksi: xodimlar yig'gan, hali qabul qilinmagan naqd.
  const canAccept = role === 'company_admin' || role === 'cashier';
  const handoversQ = usePendingHandovers(canAccept);
  const staffCash = (handoversQ.data ?? []).filter((p) => p.paymentMethod === 'cash');
  const staffCashAmount = staffCash.reduce((acc, p) => acc + Number(p.amount), 0);
  const staffCashPeople = new Set(staffCash.map((p) => p.collectedBy?.id ?? p.collectedBy?.fullName)).size;
  const pendingQ = useMoneyTransfers('pending');
  const [tab, setTab] = useState<'pending' | 'history'>('pending');
  const historyQ = useMoneyTransfers('history', tab === 'history');
  // `undefined` — varaq yopiq; `from: null` — manbani varaq o'zi tanlaydi.
  const [send, setSend] = useState<{ from: string | null; to?: string } | undefined>(undefined);
  const [rejecting, setRejecting] = useState<MoneyTransfer | null>(null);

  const places = sortMoneyPlaces(placesQ.data ?? []);
  const pending = pendingQ.data ?? [];
  const incoming = pending.filter((tr) => tr.canConfirm);
  const rows = tab === 'pending' ? pending : (historyQ.data ?? []);
  const canSendAny = places.some((p) => (p.canTransferFrom ?? p.canSend) && p.kind !== 'click');
  // Web `CashboxesPage` bilan bir xil: balansi yopiq Click chizilmaydi,
  // kassalar naqd / naqdsiz guruhga bo'linadi, jami faqat hamma balans
  // ko'ringanda (rahbar).
  const visible = places.filter((p) => !(p.kind === 'click' && p.balance == null));
  const groups = (['cash', 'nonCash'] as const)
    .map((key) => ({
      key,
      places: visible.filter((p) => isCashPlace(p.kind) === (key === 'cash')),
    }))
    .filter((g) => g.places.length);
  const sum = (list: MoneyPlace[]) => list.reduce((acc, p) => acc + Number(p.balance ?? 0), 0);
  const showTotal = visible.length > 1 && visible.every((p) => p.balance != null);
  // Bir martalik savol (rahbarga): ilgari o'zi qabul qilgan pul qutidami?
  const moveHintPlace = places.find((p) => p.moveHint);
  const answerHint = useAnswerMoveHint();

  return (
    <>
      <ScreenHeader
        title={t('cashboxes.title')}
        subtitle={t('cashboxes.description')}
        right={<IconButton icon={BookOpenText} accessibilityLabel={t('moneyGuide.title')} onPress={() => setGuideOpen(true)} />}
      />
      <Screen
        onRefresh={() => {
          void placesQ.refetch();
          void pendingQ.refetch();
        }}
        refreshing={placesQ.isRefetching}
      >
        {canAccept && staffCashAmount >= 0.01 ? (
          <Card>
            <CardHeader
              icon={Truck}
              title={t('cashboxes.staffCash.title', { count: staffCashPeople })}
              subtitle={t('cashboxes.staffCash.hint')}
            />
            <View className="flex-row items-center justify-between gap-3">
              <Text variant="title">{formatMoney(staffCashAmount)}</Text>
              <Button
                label={t('cashboxes.staffCash.action')}
                variant="outline"
                size="sm"
                onPress={() => router.push('/cash-handover')}
              />
            </View>
          </Card>
        ) : null}
        {moveHintPlace?.moveHint ? (
          <Card>
            <CardHeader
              icon={Wallet}
              title={t('cashboxes.moveHint.title', {
                amount: formatMoney(Number(moveHintPlace.moveHint.amount)),
              })}
              subtitle={t('cashboxes.moveHint.hint')}
            />
            <View className="mt-3 flex-row gap-2">
              <Button
                label={t('cashboxes.moveHint.keep')}
                variant="outline"
                size="sm"
                loading={answerHint.isPending}
                onPress={() => answerHint.mutate({ id: moveHintPlace.id, inDrawer: false })}
              />
              <Button
                label={t('cashboxes.moveHint.move')}
                size="sm"
                loading={answerHint.isPending}
                onPress={() => answerHint.mutate({ id: moveHintPlace.id, inDrawer: true })}
              />
            </View>
          </Card>
        ) : null}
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

        {/* Rahbar shu kassadan yozgan chiqim — kassir «Pul berildi» deydi. */}
        <CashAckCard enabled={role === 'cashier'} />

        {canSendAny ? (
          <Button
            label={t('cashboxes.send')}
            icon={Send}
            size="lg"
            fullWidth
            onPress={() => setSend({ from: null })}
          />
        ) : null}

        {placesQ.isLoading ? (
          <SkeletonList count={3} />
        ) : (
          <>
            {showTotal ? (
              <Card tone="primary">
                <CardHeader icon={Wallet} title={t('cashboxes.total.title')} />
                <Text variant="title" className="mt-2">{formatMoney(sum(visible))}</Text>
                <View className="mt-2 flex-row flex-wrap gap-x-6 gap-y-1">
                  {groups.map((g) => (
                    <Text key={g.key} variant="caption" tone="muted">
                      {`${t(`cashboxes.total.${g.key}`)}: ${formatMoney(sum(g.places))}`}
                    </Text>
                  ))}
                </View>
              </Card>
            ) : null}
            {groups.map((g) => (
              <View key={g.key} className="gap-3">
                <Text variant="caption" tone="muted">{t(`cashboxes.group.${g.key}`)}</Text>
                {g.places.map((p) => (
                  <PlaceCard
                    key={p.id}
                    place={p}
                    onSend={() => setSend({ from: p.id })}
                    onSendTo={
                      !(p.canTransferFrom ?? p.canSend) && canSendAny && p.kind !== 'click'
                        ? () => setSend({ from: null, to: p.id })
                        : undefined
                    }
                  />
                ))}
              </View>
            ))}
          </>
        )}

        <Text variant="caption" tone="muted">{t('cashboxes.transfersTitle')}</Text>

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
        visible={send !== undefined}
        fromId={send?.from ?? null}
        toId={send?.to ?? null}
        places={places}
        onClose={() => setSend(undefined)}
      />
      <RejectSheet transfer={rejecting} onClose={() => setRejecting(null)} />
      <MoneyGuideSheet visible={guideOpen} onClose={() => setGuideOpen(false)} pathname="/finance/cashboxes" />
    </>
  );
}

function isCashPlace(kind: MoneyPlaceKind) {
  return kind === 'cash_drawer' || kind === 'owner_cash';
}

function usePlaceName() {
  const { t } = useTranslation();
  return (p: { kind: MoneyPlaceKind; userName: string | null; name?: string | null }) => {
    const l = moneyPlaceLabel(p);
    return t(l.key, l.params);
  };
}

function PlaceCard({
  place: p,
  onSend,
  onSendTo,
}: {
  place: MoneyPlace;
  onSend: () => void;
  /** Balansi yopiq kassa: yagona ma'noli amal — unga pul topshirish. */
  onSendTo?: () => void;
}) {
  const { t } = useTranslation();
  const router = useRouter();
  const name = usePlaceName();
  const Icon = p.kind === 'cash_drawer' && p.userId && !p.mine ? UserRound : KIND_ICON[p.kind];
  const balance = p.balance != null ? Number(p.balance) : null;
  const pendingOut = Number(p.pendingOut ?? 0);
  const pendingIn = Number(p.pendingIn ?? 0);
  const negative = balance != null && balance < -0.005 && isCashPlace(p.kind);
  return (
    <Card
      tone={p.mine && (p.kind !== 'owner_cash' || p.userName) ? 'primary' : 'default'}
      // Balansi ko'rinadigan kassa bosilsa — uning tarixi («bu pul qayerdan?»).
      onPress={balance != null ? () => router.push(`/finance/cashboxes/${p.id}`) : undefined}
    >
      <CardHeader
        icon={Icon}
        title={name(p)}
        subtitle={
          p.kind === 'card' && p.userName
            ? t('cashboxes.card.heldBy', { name: p.userName })
            : undefined
        }
        right={
          p.mine && (p.kind !== 'owner_cash' || p.userName) ? (
            <Badge label={t('cashboxes.mine')} tone="info" />
          ) : undefined
        }
      />
      {/* Kassaning vazifasi — nega u bor va pul qayerdan keladi. */}
      <Text variant="caption" tone="muted" className="mt-2">
        {t(moneyPlacePurposeKey(p))}
      </Text>
      <View className="mt-3 gap-1">
        {balance != null ? (
          <Text variant="title" tone={negative ? 'destructive' : 'default'}>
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
        {/* Boshlang'ich qoldiq telefonda faqat O'QILADI — u bir martalik
            sozlash, kiritish web'da. */}
      </View>
      {negative ? (
        <View className="mt-3">
          <Callout tone="warning" title={t('cashboxes.negative')} />
        </View>
      ) : null}
      {(p.canTransferFrom ?? p.canSend) && p.kind !== 'click' ? (
        <View className="mt-3 items-start">
          <Button label={t('cashboxes.sendFrom')} icon={Send} variant="outline" size="sm" onPress={onSend} />
        </View>
      ) : onSendTo ? (
        <View className="mt-3 items-start">
          <Button label={t('cashboxes.sendTo')} icon={Send} variant="outline" size="sm" onPress={onSendTo} />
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
  // Bekor qilish bir bosishda bo'lmasin — oluvchi ham xabar oladi.
  const [confirmCancel, setConfirmCancel] = useState(false);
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
              {[
                t(`cashboxes.resolvedBy.${tr.status}`, { name: tr.resolvedByName }),
                tr.resolvedAt ? formatDateTime(tr.resolvedAt) : null,
              ]
                .filter(Boolean)
                .join(' · ')}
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
            onPress={() => setConfirmCancel(true)}
          />
        </View>
      ) : null}
      <ConfirmSheet
        visible={confirmCancel}
        onClose={() => setConfirmCancel(false)}
        title={t('cashboxes.cancelConfirm.title')}
        description={t('cashboxes.cancelConfirm.description', {
          amount: formatMoney(Number(tr.amount)),
        })}
        confirmLabel={t('cashboxes.cancelConfirm.confirm')}
        cancelLabel={t('common.actions.close')}
        destructive
        loading={cancel.isPending}
        onConfirm={() =>
          cancel.mutate(tr.id, { onSuccess: () => setConfirmCancel(false) })
        }
      />
    </Card>
  );
}

function SendSheet({
  visible,
  fromId,
  toId,
  places,
  onClose,
}: {
  visible: boolean;
  fromId: string | null;
  toId: string | null;
  places: MoneyPlace[];
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const name = usePlaceName();
  const create = useCreateMoneyTransfer();
  // Click — bu yerda yo'q: undan pul faqat bankka tushadi (web'dagi tushum oynasi).
  // Kassir ishlaydigan umumiy kassadan rahbar pulni o'zi olmaydi (web bilan bir xil).
  const sources = places.filter((p) => (p.canTransferFrom ?? p.canSend) && p.kind !== 'click');
  const [from, setFrom] = useState<string | null>(null);
  // Bitta varaq — bitta o'tkazma (qayta bosilsa server takror yaratmaydi).
  const [requestId, setRequestId] = useState('');
  const [to, setTo] = useState<string | null>(null);
  const [amount, setAmount] = useState('');
  const [note, setNote] = useState('');
  // Varaq har ochilganda — tanlangan kassadan boshlanadi.
  const [openedFor, setOpenedFor] = useState<string | undefined>(undefined);
  const openKey = `${fromId ?? ''}|${toId ?? ''}`;
  if (visible && openedFor !== openKey) {
    setOpenedFor(openKey);
    // Odatiy manba — PULI BOR kassa (web oynasi bilan bir xil qoida).
    const candidates = sources.filter((p) => p.id !== toId);
    setFrom(
      fromId ??
        (candidates.find((p) => p.mine && Number(p.available) > 0) ??
          candidates.find((p) => Number(p.available) > 0) ??
          candidates.find((p) => p.mine) ??
          candidates[0])?.id ??
        null,
    );
    setTo(toId);
    setAmount('');
    setNote('');
    setRequestId(newRequestId());
  }
  if (!visible && openedFor !== undefined) setOpenedFor(undefined);

  const withBalance = (p: MoneyPlace) =>
    p.balance != null ? `${name(p)} · ${formatMoney(Number(p.balance))}` : name(p);
  const source = places.find((p) => p.id === from) ?? null;
  const target = places.find((p) => p.id === to) ?? null;
  const value = toNumberValue(amount) ?? 0;
  const available = source?.available != null ? Number(source.available) : null;
  // Bank va karta serverda ham tekshirilmaydi.
  const checksAvailable = source?.kind !== 'bank' && source?.kind !== 'card';
  const tooMuch = checksAvailable && available != null && value > available + 0.01;
  const instant = !!target && (target.instantIn ?? target.canSend);

  return (
    <Sheet visible={visible} onClose={onClose} title={t('cashboxes.dialog.title')} subtitle={t('cashboxes.dialog.description')}>
      <Select
        label={t('cashboxes.dialog.from')}
        value={from}
        onChange={(v) => {
          setFrom(v);
          if (v === to) setTo(null);
        }}
        options={sources.map((p) => ({ value: p.id, label: withBalance(p) }))}
      />
      <Select
        label={t('cashboxes.dialog.to')}
        placeholder={t('cashboxes.dialog.pick')}
        value={to}
        onChange={setTo}
        options={places
          .filter((p) => p.id !== from && p.kind !== 'click')
          .map((p) => ({ value: p.id, label: withBalance(p) }))}
      />
      <NumberField
        label={t('cashboxes.dialog.amount')}
        value={amount}
        onChangeValue={setAmount}
        error={tooMuch ? t('cashboxes.dialog.tooMuch', { amount: formatMoney(Math.max(0, available ?? 0)) }) : undefined}
        hint={
          available != null && checksAvailable
            ? t('cashboxes.dialog.available', { amount: formatMoney(Math.max(0, available)) })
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
          {instant
            ? t('cashboxes.dialog.instant')
            : t('cashboxes.dialog.needsConfirm', { to: name(target) })}
        </Text>
      ) : null}
      <Button
        label={instant ? t('cashboxes.dialog.submitMove') : t('cashboxes.dialog.submit')}
        size="lg"
        fullWidth
        haptic="medium"
        loading={create.isPending}
        disabled={!source || !target || value <= 0 || tooMuch}
        onPress={() =>
          create.mutate(
            {
              fromPlaceId: from!,
              toPlaceId: to!,
              amount: value,
              note: note.trim() || undefined,
              requestId: requestId || undefined,
            },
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
        // Rad etish — pul bo'yicha nizo: sababsiz topshirgan odam nima
        // bo'lganini bilmaydi (server ham talab qiladi).
        disabled={note.trim().length < 2}
        onPress={() =>
          transfer &&
          reject.mutate(
            { id: transfer.id, note: note.trim() },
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
