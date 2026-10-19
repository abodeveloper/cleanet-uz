import { useEffect, useRef, useState } from "react";
import { Banknote, WalletCards } from "lucide-react";
import { useFormContext, useFormState } from "react-hook-form";
import { TenderLinesInput } from "@/components/orders/TenderLinesInput";
import { OrderClickPayPanel } from "@/components/orders/OrderClickPayPanel";
import { PaymentLeftoverChoiceForm } from "@/components/orders/PaymentLeftoverChoice";
import { useOnValueChange } from "@/hooks/useOnValueChange";
import type { CompletePaymentFormData, TenderLineData } from "@/modules/orders";
import { useTranslation } from "@/i18n";
import { cn, formatMoney } from "@/lib/utils";
import { useCompanyBranding } from "@/modules/companies";
import { InfoCallout } from "@/components/common";
import { clickLinkBlocksCollection } from "@/modules/payments/utils/click-link-state";

export type PaymentCollectMode = "collect" | "none";

/** Modal yopilib ochilganda QR qayta chiqishi uchun. */
export type ExistingOnlinePayment = {
  id: string;
  amount: string;
  paymentUrl?: string | null;
  createdAt?: string | null;
  inProgress?: boolean;
  byCustomer?: boolean;
};

type Props = {
  /** Buyurtma — onlayn Click havolasi uchun. */
  orderId?: string;
  /** To‘lanishi kerak bo‘lgan qoldiq. */
  remaining: number;
  /** Naqd olinganda kassa topshirish izohi. */
  cashHandoverHint?: string;
  disabled?: boolean;
  /** Dialog ochilganda boshlang‘ich rejim. */
  defaultMode?: PaymentCollectMode;
  /**
   * Dialog ochilishi / sessiyasi — o‘zgaganda rejim defaultga qaytadi
   * (masalan `paymentOpen`).
   */
  sessionKey?: string | number | boolean;
  /**
   * Allaqachon ochilgan yakuniy Click havolasi — modal yopilsa ham QR
   * qayta ko‘rinsin («havola yaratish» emas).
   */
  existingOnlinePayment?: ExistingOnlinePayment | null;
  /** Mijoz raqami — Click havolasini SMS bilan to'g'ridan-to'g'ri unga. */
  customerPhone?: string | null;
};

/** Onlayn Click yoqilganda naqd ixtiyoriy — bo‘sh qator. Aks holda naqd = qoldiq. */
export function defaultCollectTenderLines(
  remaining: number,
  onlineClick: boolean,
): TenderLineData[] {
  if (!(remaining > 0.01)) return [];
  if (onlineClick) return [];
  return [
    {
      paymentMethod: "cash",
      amount: String(remaining),
      receiptUrl: null,
    },
  ];
}

/**
 * Avans: jami ma'lum bo‘lsa — qoldiq; noma'lum (0) bo‘lsa — erkin summa.
 * Onlayn Click yoqilganda naqd ixtiyoriy — bo‘sh qator.
 */
export function defaultAdvanceTenderLines(
  _remaining: number,
  onlineClick = false,
): TenderLineData[] {
  if (onlineClick) return [];
  return [{ paymentMethod: "cash", amount: "", receiptUrl: null }];
}

/**
 * Mijozdan to‘lov: «Pul olindi» yoki «Pul olinmadi».
 * Onlayn Click: avval havola → kutish (naqd/qarz yopiq); yoki darrov «olinmadi».
 */
export function PaymentCollectFields({
  orderId,
  remaining,
  cashHandoverHint,
  disabled,
  defaultMode = "collect",
  sessionKey,
  existingOnlinePayment,
  customerPhone,
}: Props) {
  const { t } = useTranslation();
  const { data: branding } = useCompanyBranding();
  const { control, setValue, setError, clearErrors, watch } =
    useFormContext<CompletePaymentFormData>();
  const { submitCount } = useFormState({ control });
  const [mode, setMode] = useState<PaymentCollectMode>(defaultMode);
  const [clickPending, setClickPending] = useState(
    Boolean(existingOnlinePayment?.paymentUrl),
  );
  const hadServerPending = useRef(
    Boolean(existingOnlinePayment?.paymentUrl),
  );
  const wasWaitingRef = useRef(false);
  /** Bir Click kelib qoldiq qolganda — yana havola mumkinligini aytamiz. */
  const [showAnotherClickHint, setShowAnotherClickHint] = useState(false);
  const onlineClick = Boolean(branding?.clickOnlineReady);
  /**
   * Naqd/qarz faqat mijoz to'lovni AYNAN HOZIR tasdiqlayotganda qulflanadi
   * (`clickLinkBlocksCollection`). Shunchaki ochilgan havola (mijoz botda
   * bosib to'lamagan yoki haydovchi QR ko'rsatgan) qulflamaydi: naqd olinsa
   * yoki tasdiqlansa server havolani o'zi qoldiqqa moslaydi yoki yopadi.
   */
  const waitForClick =
    onlineClick &&
    mode === "collect" &&
    remaining > 0.01 &&
    clickLinkBlocksCollection(existingOnlinePayment);

  const lines = watch("lines") ?? [];
  const sumLines = lines.reduce((s, l) => s + (Number(l.amount) || 0), 0);
  /** Naqd dan keyin Click havolasi uchun qoldiq (ketma-ket Click ham shu). */
  const clickAvailable = Math.max(0, remaining - sumLines);
  /**
   * «Pul olindi»: ochiq Click band — qoldiq faqat Click’dan tashqari.
   * «Pul olinmadi»: to‘liq qarz/kechish; tasdiqda havola bekor qilinadi.
   */
  // Band summa — faqat hozir to'lanayotgan havola: ochiq havola tasdiqda
  // yopiladi, ya'ni uni «to'lanadi» deb sanash qarzni yashirardi.
  const reservedOnline = waitForClick
    ? Number(existingOnlinePayment?.amount ?? 0)
    : 0;
  const leftover =
    mode === "none"
      ? Math.max(0, remaining)
      : waitForClick
        ? 0
        : Math.max(0, clickAvailable - reservedOnline);
  const cashEntered = lines
    .filter((l) => l.paymentMethod === "cash")
    .reduce((s, l) => s + (Number(l.amount) || 0), 0);

  // Dialog qayta ochilganda tanlovni boshlang‘ichga qaytarish.
  useOnValueChange(sessionKey ?? true, () => {
    setMode(defaultMode);
    const has = Boolean(existingOnlinePayment?.paymentUrl);
    setClickPending(has);
    hadServerPending.current = has;
    wasWaitingRef.current = has;
    setShowAnotherClickHint(false);
  });

  // Server PENDING yo‘qolganda (to‘lov keldi) — kutishni yopib, yana Click uchun ochamiz.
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

  // Kutish tugadi + qoldiq bor → «yana Click» eslatmasi.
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

  // Kutishda tasdiqni to‘sish — FormDialog root xatosiga qarab tugmani o‘chiradi.
  useEffect(() => {
    if (waitForClick) {
      setError("root", {
        type: "clickWait",
        message: t("payment.collect.waitBlocksConfirm"),
      });
      return;
    }
    clearErrors("root");
  }, [waitForClick, setError, clearErrors, t]);

  // Havola ochilganda naqdni tozalash — orqada yashirin summa qolmasin.
  useEffect(() => {
    if (!waitForClick) return;
    setValue("lines", [], { shouldValidate: true });
    setValue("waiveAmount", "", { shouldValidate: true });
    setValue("waiveReason", "", { shouldValidate: true });
    setValue("waiveType", undefined, { shouldValidate: true });
    setValue("debtDueAt", "");
  }, [waitForClick, setValue]);

  const selectMode = (next: PaymentCollectMode) => {
    if (disabled) return;
    setMode(next);
    if (next === "none") {
      setValue("lines", [], { shouldValidate: true });
      return;
    }
    setValue("lines", defaultCollectTenderLines(remaining, onlineClick), {
      shouldValidate: true,
    });
    setValue("waiveAmount", "", { shouldValidate: true });
    setValue("waiveReason", "", { shouldValidate: true });
    setValue("waiveType", undefined, { shouldValidate: true });
    setValue("debtDueAt", "");
  };

  const options = [
    {
      id: "collect" as const,
      icon: Banknote,
      title: t("payment.collect.modeCollect"),
      note: onlineClick
        ? t("payment.collect.modeCollectHintOnline")
        : t("payment.collect.modeCollectHint"),
    },
    {
      id: "none" as const,
      icon: WalletCards,
      title: t("payment.collect.modeNone"),
      note: t("payment.collect.modeNoneHint", {
        amount: formatMoney(remaining),
      }),
    },
  ] as const;

  return (
    <div className="space-y-4">
      {remaining > 0.01 ? (
        <div className="grid gap-2.5 sm:grid-cols-2">
          {options.map(({ id, icon: Icon, title, note }) => {
            const active = mode === id;
            return (
              <button
                key={id}
                type="button"
                disabled={disabled}
                onClick={() => selectMode(id)}
                className={cn(
                  "flex items-start gap-3 rounded-2xl border p-4 text-left transition-all",
                  active
                    ? "border-primary bg-primary/6 shadow-sm ring-1 ring-primary"
                    : "border-border/70 hover:border-border hover:bg-muted/35",
                  disabled && "cursor-not-allowed opacity-50",
                )}
              >
                <span
                  className={cn(
                    "flex size-9 shrink-0 items-center justify-center rounded-xl",
                    active
                      ? "bg-primary text-primary-foreground"
                      : "bg-muted text-muted-foreground",
                  )}
                >
                  <Icon className="size-4" />
                </span>
                <span className="min-w-0 pt-0.5">
                  <span className="block text-sm font-semibold text-foreground">
                    {title}
                  </span>
                  <span className="mt-0.5 block text-[13px] leading-relaxed text-muted-foreground">
                    {note}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      ) : null}

      {mode === "none" && remaining > 0.01 ? (
        <div className="space-y-2">
          <InfoCallout tone="warning">
            {t("payment.collect.noneBanner", {
              amount: formatMoney(remaining),
            })}
          </InfoCallout>
          {clickPending || reservedOnline > 0.01 ? (
            <InfoCallout tone="primary">
              {t("payment.collect.noneCancelsClick", {
                amount: formatMoney(
                  String(
                    reservedOnline > 0.01
                      ? reservedOnline
                      : existingOnlinePayment?.amount ?? remaining,
                  ),
                ),
              })}
            </InfoCallout>
          ) : null}
        </div>
      ) : null}

      {mode === "collect" && remaining > 0.01 ? (
        <div className="space-y-3">
          {onlineClick && orderId ? (
            <OrderClickPayPanel
              orderId={orderId}
              remaining={clickAvailable}
              disabled={disabled}
              existingPaymentUrl={existingOnlinePayment?.paymentUrl}
              existingAmount={existingOnlinePayment?.amount}
              existingPaymentId={existingOnlinePayment?.id}
              existingLinkState={existingOnlinePayment}
              onPendingChange={setClickPending}
              customerPhone={customerPhone}
            />
          ) : null}

          {waitForClick ? (
            <InfoCallout tone="primary">
              {t("payment.collect.waitForClick")}
            </InfoCallout>
          ) : (
            <>
              {clickPending ? (
                <InfoCallout tone="info">
                  {t("payment.collect.openClickHint")}
                </InfoCallout>
              ) : showAnotherClickHint ? (
                <InfoCallout tone="info">
                  {t("payment.collect.anotherClickHint", {
                    amount: formatMoney(clickAvailable),
                  })}
                </InfoCallout>
              ) : null}
              <div className="space-y-1.5">
                <label className="text-sm font-medium">
                  {onlineClick
                    ? t("payment.clickOnline.cashOptional")
                    : t("common.fields.paymentMethod")}
                </label>
                <TenderLinesInput
                  value={lines}
                  onChange={(next) =>
                    setValue("lines", next, { shouldValidate: true })
                  }
                  remaining={remaining}
                  disabled={disabled}
                  layout={onlineClick ? "optionalCash" : "default"}
                  methods={onlineClick ? (["cash"] as const) : undefined}
                  showReceiptErrors={submitCount > 0}
                />
              </div>
            </>
          )}
        </div>
      ) : null}

      {!waitForClick ? (
        <PaymentLeftoverChoiceForm leftover={leftover} disabled={disabled} />
      ) : null}

      {mode === "collect" &&
      !waitForClick &&
      cashEntered > 0.01 &&
      cashHandoverHint ? (
        <p className="text-xs text-muted-foreground">{cashHandoverHint}</p>
      ) : null}
    </div>
  );
}
