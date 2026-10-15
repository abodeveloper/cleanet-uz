import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { Banknote, Smartphone } from 'lucide-react-native';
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
import { OutcomeOptionGrid } from '~/features/follow-ups/OutcomeOptionGrid';
import {
  Button,
  ConfirmSheet,
  ImagePickerField,
  NumberField,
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
  const [channel, setChannel] = useState<AdvanceChannel>('cash');
  /** Havola yaratildi — tanlov yopiladi, havola ko'rinib turadi. */
  const [linkOpen, setLinkOpen] = useState(false);

  useEffect(() => {
    if (!visible) return;
    setValidationAttempted(false);
    setChannel('cash');
    setLinkOpen(false);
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
  const chooseChannel = (next: AdvanceChannel) => {
    setChannel(next);
    // Click tanlansa naqd summasi tozalanadi — «Tayyor» uni yozib yubormasin.
    if (next === 'click') setLines([]);
  };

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

  const clickSection = (
    <View className="gap-2">
      <Text variant="caption" className="text-muted-foreground">
        {t('tasks.driver.advanceChannelClickHint')}
      </Text>
      <AdvanceClickPayPanel
        orderId={task.id}
        remaining={unbounded ? 0 : remaining}
        unbounded={unbounded}
        disabled={collect.isPending}
        embedded
        onPendingChange={setLinkOpen}
        customerPhone={task.customer?.phoneNumber}
      />
    </View>
  );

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
        ) : onlineClick && cashOnly ? (
          <View className="gap-2">
            <TenderLinesInput
              value={lines}
              onChange={setLines}
              remaining={unbounded ? 0 : remaining}
              unbounded={unbounded}
              disabled={collect.isPending}
              layout="optionalCash"
              showReceiptErrors={validationAttempted}
            />
            <Text variant="caption" className="text-muted-foreground">
              {t('tasks.driver.advanceChannelCashHint')}
            </Text>
          </View>
        ) : onlineClick && mode === 'clickOnly' ? (
          <View className="gap-4">
            <Text variant="caption" className="text-muted-foreground">
              {unbounded
                ? t('tasks.driver.advanceUnknownTotalHint')
                : t('tasks.driver.advanceRestViaClick', {
                    remaining: formatMoney(String(remaining)),
                  })}
            </Text>
            {clickSection}
          </View>
        ) : onlineClick ? (
          // BITTA savol: «Avans qanday olinadi?» → tanlangan usul bo'limi.
          <View className="gap-4">
            <Text variant="caption" className="text-muted-foreground">
              {unbounded
                ? t('tasks.driver.advanceUnknownTotalHint')
                : t('tasks.driver.advanceOrderTotal', {
                    remaining: formatMoney(String(remaining)),
                  })}
            </Text>
            {linkOpen ? null : (
              <View className="gap-2">
                <Text className="text-sm font-medium">
                  {t('tasks.driver.advanceChannelLabel')}
                </Text>
                <OutcomeOptionGrid<AdvanceChannel>
                  value={channel}
                  onChange={chooseChannel}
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
            )}
            {channel === 'cash' ? (
              <View className="gap-2">
                <TenderLinesInput
                  value={lines}
                  onChange={setLines}
                  remaining={unbounded ? 0 : remaining}
                  unbounded={unbounded}
                  disabled={collect.isPending}
                  layout="optionalCash"
                  showReceiptErrors={validationAttempted}
                />
                <Text variant="caption" className="text-muted-foreground">
                  {t('tasks.driver.advanceChannelCashHint')}
                </Text>
              </View>
            ) : (
              clickSection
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
          loading={collect.isPending || update.isPending}
          disabled={
            pending
              ? !(editValue > 0)
              : cashOnly
                ? !(tenderSum > 0.01)
                : !onlineClick && !(tenderSum > 0.01)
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
            if (payload.length === 0) {
              if (onlineClick && !cashOnly) {
                onClose();
              }
              return;
            }
            if (!onlineClick && tenderReceiptMissing) return;
            await collect.mutateAsync({
              orderId: task.id,
              lines: payload,
            });
            onClose();
          }}
          label={
            pending
              ? t('common.actions.save')
              : cashOnly
                ? t('tasks.driver.addCashAdvance')
                : onlineClick && !(tenderSum > 0.01)
                  ? t('tasks.driver.advanceDone')
                  : t('tasks.driver.collectAdvance')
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
