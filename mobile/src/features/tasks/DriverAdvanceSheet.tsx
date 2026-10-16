import { useEffect, useState } from 'react';
import { View } from 'react-native';
import type { TenderLineData } from '@/modules/orders';
import {
  useCancelAdvance,
  useCollectAdvance,
  useUpdateAdvance,
  type AdvanceDialogMode,
} from '@/modules/payments';
import { useCompanyBranding } from '@/modules/companies';
import { useActiveCards } from '@/modules/money';
import { TenderLinesInput } from '~/features/payments/TenderLinesInput';
import { AdvanceClickPayPanel } from '~/features/payments/AdvanceClickPayPanel';
import { useOrderClickCheckout } from '@/modules/company-click';
import { OutcomeOptionGrid } from '~/features/follow-ups/OutcomeOptionGrid';
import { Banknote, Smartphone } from 'lucide-react-native';
import {
  Button,
  ConfirmSheet,
  ImagePickerField,
  NumberField,
  Callout,
  Select,
  Sheet,
  Text,
} from '~/components/ui';
import { useLabels, useTranslation } from '~/i18n';
import { formatMoney, toNumberValue } from '~/lib/format';
import { nonCashTenderMissingReceipt } from '@/modules/payments/utils/tender-receipt';
import {
  orderItemsForPricingCheck,
  resolveAdvanceRemaining,
} from '@/lib/order-pricing';

type Method = 'cash' | 'click';
type AdvanceChannel = 'cash' | 'click';

function defaultAdvanceLines(onlineClick: boolean): TenderLineData[] {
  if (onlineClick) return [];
  return [{ paymentMethod: 'cash', amount: '', receiptUrl: null }];
}

/**
 * Avans. Onlayn Click yoqilganda bitta kirish = bitta to'lov (web
 * `AdvanceCollectFields` bilan bir xil): `full` — «Naqd | Click» tanlovi,
 * `cashOnly` — havola ochiq, faqat naqd; `clickOnly` — naqd olingan,
 * qolgani Click bilan; `edit` — kutilayotgan naqdni tahrirlash.
 * Onlayn o'chiq bo'lsa — qo'lda naqd / Click (chek bilan) qatorlari.
 */
export function DriverAdvanceSheet({
  task,
  visible,
  onClose,
  mode = 'full',
}: {
  task: {
    id: string;
    customer?: { phoneNumber?: string | null } | null;
    totalAmount?: string | number | null;
    paidAmount?: string | number | null;
    items?: Array<{
      area?: string | null;
      quantity?: number | null;
      unitType?: string | null;
      servicePricePerUnit?: string | null;
      itemStatus?: string | null;
    }>;
    pendingAdvance?: {
      id: string;
      amount: string;
      paymentMethod: string;
      receiptUrl?: string | null;
      placeId?: string | null;
    } | null;
  };
  visible: boolean;
  onClose: () => void;
  mode?: AdvanceDialogMode | 'edit';
}) {
  const { t } = useTranslation();
  const labels = useLabels();
  const { data: branding } = useCompanyBranding();
  const onlineClick = Boolean(branding?.clickOnlineReady);
  const collect = useCollectAdvance();
  const update = useUpdateAdvance();
  const cancel = useCancelAdvance();

  const pending = mode === 'edit' ? (task.pendingAdvance ?? null) : null;
  const cashOnly = mode === 'cashOnly';
  const remaining = resolveAdvanceRemaining(
    task.totalAmount,
    task.paidAmount,
    orderItemsForPricingCheck(task.items ?? []),
  );
  const unbounded = !(remaining > 0.01);

  const [lines, setLines] = useState<TenderLineData[]>([]);
  const [editAmount, setEditAmount] = useState('');
  const [editMethod, setEditMethod] = useState<Method>('cash');
  const [editReceipts, setEditReceipts] = useState<string[]>([]);
  // Kartaga o'tkazma — qaysi karta (web `CardPicker` bilan bir xil qoida).
  const [editCardPick, setEditCardPick] = useState<string | null>(null);
  const { data: cards = [] } = useActiveCards(visible && !!task.pendingAdvance);
  const editCard = editCardPick ?? (cards.length === 1 ? cards[0].id : null);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [validationAttempted, setValidationAttempted] = useState(false);
  const checkout = useOrderClickCheckout();
  const [channel, setChannel] = useState<AdvanceChannel>('cash');
  /** Onlayn: BITTA summa maydoni (web `AdvanceCollectFields` bilan bir xil). */
  const [amount, setAmount] = useState('');
  const [amountError, setAmountError] = useState<string | null>(null);
  /** Shu oynada yaratilgan havola — o'rnida QR bloki, tugma «Tayyor». */
  const [link, setLink] = useState<{
    paymentUrl: string;
    amount: string;
    paymentId: string;
  } | null>(null);

  useEffect(() => {
    if (!visible) return;
    setValidationAttempted(false);
    setChannel(mode === 'clickOnly' ? 'click' : 'cash');
    setAmount('');
    setAmountError(null);
    setLink(null);
    if (pending) {
      setEditAmount(pending.amount ?? '');
      setEditMethod((pending.paymentMethod as Method) ?? 'cash');
      setEditReceipts(pending.receiptUrl ? [pending.receiptUrl] : []);
      setEditCardPick(pending.placeId ?? null);
      setLines([]);
      return;
    }
    setLines(defaultAdvanceLines(onlineClick || mode !== 'full'));
  }, [visible, pending, onlineClick, mode]);

  const editValue = toNumberValue(editAmount) ?? 0;
  const editReceipt = editMethod !== 'cash' ? editReceipts[0] : undefined;
  const editReceiptMissing =
    validationAttempted &&
    editMethod !== 'cash' &&
    editValue > 0.01 &&
    !editReceipt?.trim();
  const tenderReceiptMissing =
    validationAttempted && nonCashTenderMissingReceipt(lines);
  const tenderSum = lines.reduce(
    (s, l) => s + (toNumberValue(l.amount) ?? 0),
    0,
  );
  const effectiveChannel: AdvanceChannel =
    mode === 'clickOnly' ? 'click' : mode === 'cashOnly' ? 'cash' : channel;
  // Yozilayotganda tekshiriladi — xato maydon tagida, bosishdan oldin.
  const amountValue = toNumberValue(amount) ?? 0;
  const overLimit =
    !unbounded && amount !== '' && amountValue > remaining + 0.01;
  const shownAmountError = overLimit
    ? t('payment.clickOnline.amountTooHigh', {
        remaining: formatMoney(String(remaining)),
      })
    : amountError;

  const paymentMethodOptions = onlineClick
    ? labels.paymentMethods.filter((m) => m.value === 'cash')
    : labels.paymentMethods;

  const sheetTitle = pending
    ? onlineClick
      ? t('tasks.driver.editCashAdvance')
      : t('tasks.driver.editAdvance')
    : cashOnly
      ? t('tasks.driver.addCashAdvanceTitle')
      : mode === 'clickOnly'
        ? t('tasks.driver.addClickAdvanceTitle')
        : t('tasks.driver.collectAdvance');

  const sheetSubtitle = cashOnly
    ? t('tasks.driver.addCashAdvanceDesc')
    : mode === 'clickOnly'
      ? t('tasks.driver.addClickAdvanceDesc')
      : t('tasks.driver.advanceDialogDescription');

  return (
    <>
      <Sheet
        visible={visible}
        onClose={onClose}
        title={sheetTitle}
        subtitle={sheetSubtitle}
        scrollable
      >
        {pending ? (
          <>
            <Select
              label={t('common.fields.paymentMethod')}
              value={editMethod}
              onChange={(v) => setEditMethod(v as Method)}
              options={paymentMethodOptions.map((m) => ({
                value: m.value as Method,
                label: m.label,
              }))}
            />
            <NumberField
              label={t('common.fields.paymentAmount')}
              value={editAmount}
              onChangeValue={setEditAmount}
            />
            {editMethod !== 'cash' && cards.length > 0 ? (
              <Select<string>
                label={t('payment.tender.card')}
                placeholder={t('payment.tender.cardPick')}
                value={editCard}
                onChange={setEditCardPick}
                options={cards.map((c) => ({
                  value: c.id,
                  label: c.userName
                    ? `${c.name} · ${c.userName}`
                    : (c.name ?? '—'),
                }))}
              />
            ) : null}
            {editMethod !== 'cash' ? (
              <>
                <ImagePickerField
                  label={t('tasks.driver.receiptLabel')}
                  hint={t('tasks.driver.receiptHint')}
                  value={editReceipts}
                  onChange={setEditReceipts}
                  max={1}
                />
                {editReceiptMissing ? (
                  <Text variant="caption" tone="destructive">
                    {t('payment.tender.receiptRequired')}
                  </Text>
                ) : null}
              </>
            ) : null}
          </>
        ) : onlineClick && link ? (
          <AdvanceClickPayPanel
            orderId={task.id}
            remaining={unbounded ? 0 : remaining}
            unbounded={unbounded}
            existingPaymentUrl={link.paymentUrl}
            existingAmount={link.amount}
            existingPaymentId={link.paymentId}
            embedded
            customerPhone={task.customer?.phoneNumber}
          />
        ) : onlineClick ? (
          // Web bilan bir xil: summa qatori → usul kartalari → BITTA summa →
          // tanlangan usul nima qilishini aytadigan izoh; pastda BITTA tugma.
          <View className="gap-4">
            {unbounded ? (
              <Callout
                tone="warning"
                title={t('tasks.driver.advanceUnknownTotalHint')}
              />
            ) : (
              <View className="flex-row items-center justify-between gap-3 rounded-xl bg-muted/50 px-3.5 py-3">
                <Text className="text-sm text-muted-foreground">
                  {mode === 'clickOnly'
                    ? t('tasks.driver.advanceSummaryRest')
                    : t('tasks.driver.advanceSummaryTotal')}
                </Text>
                <Text className="text-base font-semibold tabular-nums">
                  {formatMoney(String(remaining))}
                </Text>
              </View>
            )}
            {mode === 'full' ? (
              <View className="gap-2">
                <Text className="text-sm font-medium">
                  {t('tasks.driver.advanceChannelLabel')}
                </Text>
                <OutcomeOptionGrid<AdvanceChannel>
                  value={channel}
                  onChange={(v) => {
                    setChannel(v);
                    setAmountError(null);
                  }}
                  options={[
                    {
                      value: 'cash',
                      icon: Banknote,
                      tone: 'primary',
                      label: t('tasks.driver.advanceChannelCash'),
                    },
                    {
                      value: 'click',
                      icon: Smartphone,
                      tone: 'primary',
                      label: t('tasks.driver.advanceChannelClick'),
                    },
                  ]}
                />
              </View>
            ) : null}
            <NumberField
              label={t('tasks.driver.advanceAmountLabel')}
              value={amount}
              onChangeValue={(v) => {
                setAmount(v);
                setAmountError(null);
              }}
              error={shownAmountError ?? undefined}
            />
            {effectiveChannel === 'click' ? (
              <Callout
                tone="info"
                icon={Smartphone}
                title={t('tasks.driver.advanceClickNoteTitle')}
                description={t('tasks.driver.advanceClickNote')}
              />
            ) : (
              <Callout
                tone="info"
                icon={Banknote}
                title={t('tasks.driver.advanceCashNoteTitle')}
                description={t('tasks.driver.advanceCashNote')}
              />
            )}
          </View>
        ) : (
          <>
            {unbounded ? (
              <Text variant="caption" className="mb-2 text-muted-foreground">
                {t('tasks.driver.advanceUnknownTotalHint')}
              </Text>
            ) : null}
            <TenderLinesInput
              value={lines}
              onChange={setLines}
              remaining={unbounded ? 0 : remaining}
              unbounded={unbounded}
              disabled={collect.isPending}
              methods={['cash', 'click']}
              allowPartial
              prefillLeftoverOnAdd={false}
              showReceiptErrors={validationAttempted}
            />
          </>
        )}

        <Button
          className="mt-4"
          loading={collect.isPending || update.isPending || checkout.isPending}
          disabled={
            pending
              ? !(editValue > 0)
              : onlineClick
                ? !link && overLimit
                : !(tenderSum > 0.01)
          }
          onPress={async () => {
            setValidationAttempted(true);
            if (pending) {
              if (editReceiptMissing) return;
              await update.mutateAsync({
                paymentId: pending.id,
                amount: editValue,
                paymentMethod: editMethod,
                receiptUrl: editReceipt,
                placeId: editMethod === 'click' ? editCard : null,
              });
              onClose();
              return;
            }
            if (onlineClick) {
              if (link) {
                onClose();
                return;
              }
              if (!(amountValue > 0)) {
                setAmountError(t('tasks.driver.advanceAmountRequired'));
                return;
              }
              if (overLimit) return;
              if (effectiveChannel === 'click') {
                const res = await checkout.mutateAsync({
                  orderId: task.id,
                  amount: amountValue,
                  asAdvance: true,
                });
                setLink({
                  paymentUrl: res.paymentUrl,
                  amount: String(res.amount),
                  paymentId: res.paymentId,
                });
                return;
              }
              await collect.mutateAsync({
                orderId: task.id,
                lines: [{ paymentMethod: 'cash', amount: amountValue }],
              });
              onClose();
              return;
            }
            const payload = lines
              .map((l) => ({
                paymentMethod: l.paymentMethod,
                amount: toNumberValue(l.amount) ?? 0,
                receiptUrl:
                  l.paymentMethod !== 'cash'
                    ? l.receiptUrl || undefined
                    : undefined,
                placeId:
                  l.paymentMethod === 'click'
                    ? l.placeId || undefined
                    : undefined,
              }))
              .filter((l) => l.amount > 0.01);
            if (payload.length === 0) return;
            if (tenderReceiptMissing) return;
            await collect.mutateAsync({
              orderId: task.id,
              lines: payload,
            });
            onClose();
          }}
          label={
            pending
              ? t('common.actions.save')
              : !onlineClick
                ? t('tasks.driver.collectAdvance')
                : link
                  ? t('tasks.driver.advanceDone')
                  : effectiveChannel === 'click'
                    ? t('payment.clickOnline.createLink')
                    : cashOnly
                      ? t('tasks.driver.addCashAdvance')
                      : t('tasks.driver.saveCashAdvance')
          }
        />

        {pending ? (
          <Button
            variant="destructive"
            className="mt-2"
            onPress={() => setConfirmCancel(true)}
            label={
              onlineClick
                ? t('tasks.driver.cancelCashAdvance')
                : t('tasks.driver.cancelAdvance')
            }
          />
        ) : null}
      </Sheet>

      <ConfirmSheet
        visible={confirmCancel}
        onClose={() => setConfirmCancel(false)}
        title={
          onlineClick
            ? t('tasks.driver.cancelCashAdvanceTitle')
            : t('tasks.driver.cancelAdvanceTitle')
        }
        description={
          onlineClick
            ? t('tasks.driver.cancelCashAdvanceDesc')
            : t('tasks.driver.cancelAdvanceDesc')
        }
        confirmLabel={
          onlineClick
            ? t('tasks.driver.cancelCashAdvance')
            : t('tasks.driver.cancelAdvance')
        }
        destructive
        loading={cancel.isPending}
        onConfirm={async () => {
          if (!pending) return;
          await cancel.mutateAsync(pending.id);
          setConfirmCancel(false);
          onClose();
        }}
      />
    </>
  );
}
