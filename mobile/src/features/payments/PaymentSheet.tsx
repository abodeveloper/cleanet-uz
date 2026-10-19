import { useEffect, useRef, useState } from "react";
import { View } from "react-native";
import type { CompletePaymentFormData } from "@/modules/orders";
import type { WaiverTypeId } from "@/modules/reports/waiver-type-ids";
import { splitLeftover } from "@/modules/payments/utils/leftover-math";
import { useLeftoverWaiveUi } from "@/modules/payments/hooks/useLeftoverWaiveUi";
import { orderWaiveNeedsManualType } from "@/modules/payments/utils/waive-type-required";
import {
  useCompanyBranding,
  useWaiverSettings,
} from "@/modules/companies/hooks/useCompanyBranding";
import { clickLinkBlocksCollection } from "@/modules/payments/utils/click-link-state";
import { useTranslation, useLabels } from "~/i18n";
import { useActiveCards } from "@/modules/money";
import { formatMoney, toNumberValue } from "~/lib/format";
import {
  Button,
  ImagePickerField,
  Select,
  NumberField,
  SegmentedControl,
  Sheet,
  StatRow,
  Text,
} from "~/components/ui";
import { LeftoverWaiveSection } from "~/features/payments/LeftoverWaiveSection";
import { AdvanceClickPayPanel } from "~/features/payments/AdvanceClickPayPanel";

type Method = "cash" | "click";
type CollectMode = "collect" | "none";

export type ExistingOnlinePayment = {
  id: string;
  amount: string;
  paymentUrl?: string | null;
  createdAt?: string | null;
  inProgress?: boolean;
  byCustomer?: boolean;
};

/**
 * To'lov qabul qilish varag'i — yetkazishda ham, ofisda yopishda ham.
 * Onlayn Click: havola → kutish; kelgach yana Click / naqd / qarz.
 */
export function PaymentSheet({
  visible,
  onClose,
  onSubmit,
  amountDue,
  loading,
  title,
  orderId,
  existingOnlinePayment,
  customerPhone,
}: {
  visible: boolean;
  onClose: () => void;
  onSubmit: (data: CompletePaymentFormData) => void;
  amountDue: number;
  loading?: boolean;
  title?: string;
  orderId?: string;
  existingOnlinePayment?: ExistingOnlinePayment | null;
  /** Mijoz raqami — Click havolasini SMS bilan to'g'ridan-to'g'ri unga. */
  customerPhone?: string | null;
}) {
  const { t } = useTranslation();
  const labels = useLabels();
  const { autoLimit } = useWaiverSettings();
  const { data: branding } = useCompanyBranding();
  const onlineClick = Boolean(branding?.clickOnlineReady && orderId);

  const [method, setMethod] = useState<Method>("cash");
  const [mode, setMode] = useState<CollectMode>("collect");
  const [clickPending, setClickPending] = useState(
    Boolean(existingOnlinePayment?.paymentUrl),
  );
  const hadServerPending = useRef(Boolean(existingOnlinePayment?.paymentUrl));
  const wasWaitingRef = useRef(false);
  const [showAnotherClickHint, setShowAnotherClickHint] = useState(false);
  const [amount, setAmount] = useState("");
  const [waiveAmount, setWaiveAmount] = useState("");
  const [waiveType, setWaiveType] = useState<WaiverTypeId | "">("");
  const [waiveReason, setWaiveReason] = useState("");
  const [validationAttempted, setValidationAttempted] = useState(false);
  const [receipts, setReceipts] = useState<string[]>([]);
  // Kartaga o'tkazma — qaysi karta (web `TenderLinesInput` bilan bir xil).
  const [cardId, setCardId] = useState<string | null>(null);
  const { data: cards = [] } = useActiveCards(visible && !onlineClick);
  const card = cardId ?? (cards.length === 1 ? cards[0].id : null);
  const [debtDueAt, setDebtDueAt] = useState("");

  useEffect(() => {
    if (!visible) return;
    setMethod("cash");
    setMode("collect");
    const has = Boolean(existingOnlinePayment?.paymentUrl);
    setClickPending(has);
    hadServerPending.current = has;
    wasWaitingRef.current = has;
    setShowAnotherClickHint(false);
    setAmount(onlineClick ? "" : amountDue > 0 ? String(amountDue) : "");
    setWaiveAmount("");
    setWaiveType("");
    setWaiveReason("");
    setValidationAttempted(false);
    setReceipts([]);
    setCardId(null);
    setDebtDueAt("");
  }, [visible, amountDue, onlineClick]);

  useEffect(() => {
    const has = Boolean(existingOnlinePayment?.paymentUrl);
    if (has) {
      hadServerPending.current = true;
      setClickPending(true);
      return;
    }
    if (hadServerPending.current) {
      hadServerPending.current = false;
      setClickPending(false);
    }
  }, [existingOnlinePayment?.paymentUrl, existingOnlinePayment?.id]);

  // Web `PaymentCollectFields` bilan bir xil: qulf faqat mijoz HOZIR
  // to'layotganda. Ochiq havolani naqd yoki tasdiq o'zi moslaydi/yopadi.
  const waitForClick =
    onlineClick &&
    mode === "collect" &&
    amountDue > 0.01 &&
    clickLinkBlocksCollection(existingOnlinePayment);

  useEffect(() => {
    if (!waitForClick) return;
    setAmount("");
    setWaiveAmount("");
    setWaiveType("");
    setWaiveReason("");
    setDebtDueAt("");
  }, [waitForClick]);

  const paid = toNumberValue(amount) ?? 0;
  const reservedOnline = waitForClick
    ? Number(existingOnlinePayment?.amount ?? 0)
    : 0;
  const clickAvailable = Math.max(0, amountDue - paid);
  const waiveCap =
    mode === "none"
      ? Math.max(0, amountDue)
      : waitForClick
        ? 0
        : Math.max(
            0,
            paid > 0.01 ? amountDue - paid - reservedOnline : amountDue - paid,
          );

  useEffect(() => {
    if (waitForClick) {
      wasWaitingRef.current = true;
      setShowAnotherClickHint(false);
      return;
    }
    if (wasWaitingRef.current && clickAvailable > 0.01) {
      setShowAnotherClickHint(true);
      wasWaitingRef.current = false;
    }
  }, [waitForClick, clickAvailable]);

  const { waive: waived, debt: remaining } = splitLeftover(
    waiveCap,
    waiveAmount,
  );
  const ui = useLeftoverWaiveUi({
    leftover: waiveCap,
    waiveAmount,
    variant: "order",
  });
  const waiveNeedsType =
    orderWaiveNeedsManualType(waived, autoLimit) && !waiveType;
  const waiveNeedsReason =
    waived > 0.01 && waiveType === "other" && !waiveReason.trim();
  const waiveTooBig = ui.exceeds;
  const receiptMissing =
    validationAttempted &&
    !onlineClick &&
    method !== "cash" &&
    paid > 0.01 &&
    !receipts[0]?.trim();

  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title={title ?? t("tasks.onSite.paymentDialog.title")}
      subtitle={t("tasks.onSite.paymentDialog.description", {
        amount: formatMoney(amountDue),
      })}
      scrollable
    >
      {onlineClick && amountDue > 0.01 ? (
        <SegmentedControl<CollectMode>
          value={mode}
          onChange={(next) => {
            setMode(next);
            if (next === "none") {
              setAmount("");
              setWaiveAmount("");
            }
          }}
          options={[
            {
              value: "collect",
              label: t("payment.collect.modeCollect"),
            },
            {
              value: "none",
              label: t("payment.collect.modeNone"),
            },
          ]}
        />
      ) : null}

      {onlineClick && mode === "none" && amountDue > 0.01 ? (
        <View className="gap-2">
          <Text variant="caption" className="text-amber-900 dark:text-amber-100">
            {t("payment.collect.noneBanner", {
              amount: formatMoney(amountDue),
            })}
          </Text>
          {clickPending || reservedOnline > 0.01 ? (
            <Text variant="caption" tone="muted">
              {t("payment.collect.noneCancelsClick", {
                amount: formatMoney(
                  reservedOnline > 0.01
                  ? reservedOnline
                  : Number(existingOnlinePayment?.amount ?? amountDue),
                ),
              })}
            </Text>
          ) : null}
        </View>
      ) : null}

      {onlineClick && orderId && mode === "collect" ? (
        <View className="gap-3">
          <AdvanceClickPayPanel
            orderId={orderId}
            remaining={clickAvailable}
            asAdvance={false}
            existingPaymentUrl={existingOnlinePayment?.paymentUrl}
            existingAmount={existingOnlinePayment?.amount}
            existingPaymentId={existingOnlinePayment?.id}
            existingLinkState={existingOnlinePayment}
            embedded
            onPendingChange={setClickPending}
            customerPhone={customerPhone}
          />
          {waitForClick ? (
            <Text variant="caption" tone="muted">
              {t("payment.collect.waitForClick")}
            </Text>
          ) : (
            <>
              {clickPending ? (
                <Text variant="caption" tone="muted">
                  {t("payment.collect.openClickHint")}
                </Text>
              ) : showAnotherClickHint ? (
                <Text variant="caption" tone="muted">
                  {t("payment.collect.anotherClickHint", {
                    amount: formatMoney(clickAvailable),
                  })}
                </Text>
              ) : null}
              <NumberField
                label={t("payment.clickOnline.cashOptional")}
                value={amount}
                onChangeValue={setAmount}
                hint={t("tasks.onSite.cashHandoverHint")}
                placeholder={t("payment.tender.optionalCashPlaceholder")}
              />
            </>
          )}
        </View>
      ) : null}

      {!onlineClick ? (
        <>
          <SegmentedControl<Method>
            value={method}
            onChange={setMethod}
            options={[
              { value: "cash", label: labels.payment.cash },
              { value: "click", label: labels.payment.click },
            ]}
          />

          <NumberField
            label={t("common.fields.paymentAmount")}
            value={amount}
            onChangeValue={setAmount}
            hint={
              method === "cash" ? t("tasks.onSite.cashHandoverHint") : undefined
            }
          />

          {method !== "cash" && cards.length > 0 ? (
            <Select<string>
              label={t("payment.tender.card")}
              placeholder={t("payment.tender.cardPick")}
              value={card}
              onChange={setCardId}
              options={cards.map((c) => ({
                value: c.id,
                label: c.userName ? `${c.name} · ${c.userName}` : (c.name ?? "—"),
              }))}
            />
          ) : null}

          {method !== "cash" ? (
            <>
              <ImagePickerField
                label={t("tasks.driver.receiptLabel")}
                hint={t("tasks.driver.receiptHint")}
                value={receipts}
                onChange={setReceipts}
                max={1}
              />
              {receiptMissing ? (
                <Text variant="caption" tone="destructive">
                  {t("payment.tender.receiptRequired")}
                </Text>
              ) : null}
            </>
          ) : null}
        </>
      ) : null}

      {!waitForClick ? (
        <LeftoverWaiveSection
          variant="order"
          leftover={waiveCap}
          waiveAmount={waiveAmount}
          onWaiveAmountChange={setWaiveAmount}
          waiveType={waiveType}
          onWaiveTypeChange={setWaiveType}
          waiveReason={waiveReason}
          onWaiveReasonChange={setWaiveReason}
          debtDueAt={debtDueAt}
          onDebtDueAtChange={setDebtDueAt}
          showValidation={validationAttempted}
        />
      ) : null}

      <View className="rounded-xl bg-muted p-3">
        <StatRow
          label={t("tasks.onSite.amountDue")}
          value={formatMoney(amountDue)}
        />
        {mode === "none" && (clickPending || reservedOnline > 0.01) ? (
          <Text variant="caption" tone="muted">
            {t("payment.collect.noneCancelsClick", {
              amount: formatMoney(
                reservedOnline > 0.01
                  ? reservedOnline
                  : Number(existingOnlinePayment?.amount ?? amountDue),
              ),
            })}
          </Text>
        ) : null}
        {waitForClick && reservedOnline > 0.01 ? (
          <StatRow
            label={t("tasks.driver.onlineClickInProgress")}
            value={formatMoney(reservedOnline)}
          />
        ) : null}
        {!waitForClick ? (
          <StatRow label={t("common.fields.paid")} value={formatMoney(paid)} />
        ) : null}
        {!waitForClick && waived > 0 ? (
          <StatRow
            label={t("common.fields.waived")}
            value={formatMoney(waived)}
          />
        ) : null}
        {!waitForClick ? (
          <StatRow
            label={t("common.fields.remaining")}
            value={formatMoney(remaining)}
            tone={remaining > 0 ? "destructive" : "success"}
          />
        ) : null}
      </View>

      {!onlineClick ? (
        <Button
          label={t("orderDetail.paymentDialog.deferAll")}
          variant="ghost"
          onPress={() => {
            setAmount("");
            setWaiveAmount("");
          }}
        />
      ) : null}

      {!waitForClick && remaining > 0 ? (
        <Text variant="caption" tone="warning">
          {t("orderDetail.paymentDialog.willBeDebt", {
            amount: formatMoney(remaining),
          })}
        </Text>
      ) : null}

      {waitForClick ? (
        <Text variant="caption" tone="muted">
          {t("payment.collect.waitBlocksConfirm")}
        </Text>
      ) : null}

      <Button
        label={t("common.actions.confirm")}
        size="lg"
        fullWidth
        haptic="success"
        loading={loading}
        disabled={waiveTooBig || loading || waitForClick}
        onPress={() => {
          setValidationAttempted(true);
          if (waitForClick) return;
          if (
            waiveNeedsReason ||
            waiveNeedsType ||
            waiveTooBig ||
            receiptMissing
          )
            return;
          onSubmit({
            debtDueAt: debtDueAt || undefined,
            lines:
              mode !== "none" && paid > 0
                ? [
                    {
                      paymentMethod: onlineClick ? "cash" : method,
                      amount: String(paid),
                      receiptUrl:
                        !onlineClick && method !== "cash"
                          ? receipts[0]
                          : undefined,
                      placeId:
                        !onlineClick && method === "click" ? card : undefined,
                    },
                  ]
                : [],
            waiveAmount: waived > 0 ? String(waived) : undefined,
            waiveType:
              waived > 0.01 && waiveType !== "" && waiveType !== "threshold"
                ? waiveType
                : undefined,
            waiveReason: waiveReason.trim() || undefined,
          });
        }}
      />
    </Sheet>
  );
}
