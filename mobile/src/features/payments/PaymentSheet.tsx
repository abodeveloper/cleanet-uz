import { useEffect, useState } from "react";
import { View } from "react-native";
import type { CompletePaymentFormData } from "@/modules/orders";
import type { WaiverTypeId } from "@/modules/reports/waiver-type-ids";
import { splitLeftover } from "@/modules/payments/utils/leftover-math";
import { useLeftoverWaiveUi } from "@/modules/payments/hooks/useLeftoverWaiveUi";
import { orderWaiveNeedsManualType } from "@/modules/payments/utils/waive-type-required";
import { useWaiverSettings } from "@/modules/companies/hooks/useCompanyBranding";
import { useTranslation, useLabels } from "~/i18n";
import { formatMoney, toNumberValue } from "~/lib/format";
import {
  Button,
  ImagePickerField,
  NumberField,
  SegmentedControl,
  Sheet,
  StatRow,
  Text,
} from "~/components/ui";
import { LeftoverWaiveSection } from "~/features/payments/LeftoverWaiveSection";

type Method = "cash" | "click" | "terminal";

/**
 * To'lov qabul qilish varag'i — yetkazishda ham, ofisda yopishda ham.
 */
export function PaymentSheet({
  visible,
  onClose,
  onSubmit,
  amountDue,
  loading,
  title,
}: {
  visible: boolean;
  onClose: () => void;
  onSubmit: (data: CompletePaymentFormData) => void;
  amountDue: number;
  loading?: boolean;
  title?: string;
}) {
  const { t } = useTranslation();
  const labels = useLabels();
  const { autoLimit } = useWaiverSettings();

  const [method, setMethod] = useState<Method>("cash");
  const [amount, setAmount] = useState("");
  const [waiveAmount, setWaiveAmount] = useState("");
  const [waiveType, setWaiveType] = useState<WaiverTypeId | "">("");
  const [waiveReason, setWaiveReason] = useState("");
  const [validationAttempted, setValidationAttempted] = useState(false);
  const [receipts, setReceipts] = useState<string[]>([]);
  const [debtDueAt, setDebtDueAt] = useState("");

  useEffect(() => {
    if (!visible) return;
    setMethod("cash");
    setAmount(amountDue > 0 ? String(amountDue) : "");
    setWaiveAmount("");
    setWaiveType("");
    setWaiveReason("");
    setValidationAttempted(false);
    setReceipts([]);
    setDebtDueAt("");
  }, [visible, amountDue]);

  const paid = toNumberValue(amount) ?? 0;
  const waiveCap = Math.max(0, amountDue - paid);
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
      <SegmentedControl<Method>
        value={method}
        onChange={setMethod}
        options={[
          { value: "cash", label: labels.payment.cash },
          { value: "click", label: labels.payment.click },
          { value: "terminal", label: labels.payment.terminal },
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

      {method !== "cash" ? (
        <ImagePickerField
          label={t("tasks.driver.receiptLabel")}
          hint={t("tasks.driver.receiptHint")}
          value={receipts}
          onChange={setReceipts}
          max={1}
        />
      ) : null}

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

      <View className="rounded-xl bg-muted p-3">
        <StatRow
          label={t("tasks.onSite.amountDue")}
          value={formatMoney(amountDue)}
        />
        <StatRow label={t("common.fields.paid")} value={formatMoney(paid)} />
        {waived > 0 ? (
          <StatRow
            label={t("common.fields.waived")}
            value={formatMoney(waived)}
          />
        ) : null}
        <StatRow
          label={t("common.fields.remaining")}
          value={formatMoney(remaining)}
          tone={remaining > 0 ? "destructive" : "success"}
        />
      </View>

      <Button
        label={t("orderDetail.paymentDialog.deferAll")}
        variant="ghost"
        onPress={() => {
          setAmount("");
          setWaiveAmount("");
        }}
      />

      {remaining > 0 ? (
        <Text variant="caption" tone="warning">
          {t("orderDetail.paymentDialog.willBeDebt", {
            amount: formatMoney(remaining),
          })}
        </Text>
      ) : null}

      <Button
        label={t("common.actions.confirm")}
        size="lg"
        fullWidth
        haptic="success"
        loading={loading}
        disabled={waiveTooBig || loading}
        onPress={() => {
          setValidationAttempted(true);
          if (waiveNeedsReason || waiveNeedsType || waiveTooBig) return;
          onSubmit({
            debtDueAt: debtDueAt || undefined,
            lines:
              paid > 0
                ? [
                    {
                      paymentMethod: method,
                      amount: String(paid),
                      receiptUrl: method !== "cash" ? receipts[0] : undefined,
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
