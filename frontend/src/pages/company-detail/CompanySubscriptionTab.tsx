import { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm, useWatch } from "react-hook-form";
import {
  ArchiveRestore,
  Banknote,
  Calendar,
  CalendarClock,
  CalendarDays,
  CalendarRange,
  CalendarPlus,
  CreditCard,
  FileText,
  Hourglass,
  Landmark,
  NotebookPen,
  Pencil,
  Receipt,
  Smartphone,
  Star,
  Undo2,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import {
  ConfirmDialog,
  DetailSection,
  IconActionButton,
} from "@/components/common";
import { FormDialog, FormInput, FormSelect } from "@/components/forms";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  RENEW_DAY_PRESETS,
  RENEW_MONTH_PRESETS,
  billingSettingsSchema,
  editInvoiceSchema,
  renewSubscriptionSchema,
  useCancelInvoice,
  useUpdateInvoice,
  useRenewSubscription,
  useResumeSubscription,
  useUpdateSubscription,
  type BillingSettingsFormData,
  type EditInvoiceFormData,
  type PeriodPreset,
  type RenewSubscriptionFormData,
  type SubscriptionInvoice,
  type CompanySubscription,
} from "@/modules/subscription";
import { useRestoreCompany } from "@/modules/companies";
import type { CompanyPlan } from "@/modules/entitlements";
import { useFormatDate, useTranslation } from "@/i18n";
import { formatMoney } from "@/lib/number-format";
import { cn } from "@/lib/utils";
import { ChangePlanDialog } from "./ChangePlanDialog";
import { FactTile } from "./FactTile";
import { CompanySmsBalanceSection } from "./CompanySmsBalanceSection";

/** To'lov usuli ikonkasi — jadvalda usulni o'qimasdan tanish uchun. */
const METHOD_ICON: Record<string, LucideIcon> = {
  cash: Banknote,
  card: CreditCard,
  bank_transfer: Landmark,
  payme: Smartphone,
  click: Smartphone,
  other: Wallet,
};

type PendingAction = "restore" | "resume" | null;

function previewDate(from: Date, unit: "day" | "month", count: number): Date {
  const result = new Date(from.getTime());
  if (unit === "day") {
    result.setDate(result.getDate() + count);
    return result;
  }
  const day = result.getDate();
  result.setDate(1);
  result.setMonth(result.getMonth() + count);
  const lastDay = new Date(
    result.getFullYear(),
    result.getMonth() + 1,
    0,
  ).getDate();
  result.setDate(Math.min(day, lastDay));
  return result;
}

export function CompanySubscriptionTab({
  id,
  data,
  platformGraceDays,
  planCode,
  plans,
  timeOpen,
  onTimeOpenChange,
}: {
  id: string;
  data: CompanySubscription;
  platformGraceDays?: number;
  planCode: string | null;
  plans: CompanyPlan[] | undefined;
  /** Cheksiz rejimda muddat tugmalari ochiqmi («Amallar»dan ham ochiladi). */
  timeOpen: boolean;
  onTimeOpenChange: (open: boolean) => void;
}) {
  const { t } = useTranslation();
  const { formatDate, formatDateTime } = useFormatDate();

  const renew = useRenewSubscription(id);
  const update = useUpdateSubscription(id);
  const resume = useResumeSubscription(id);
  const updateInvoice = useUpdateInvoice(id);
  const cancelInvoice = useCancelInvoice(id);
  const restoreCompany = useRestoreCompany(id);

  const [renewOpen, setRenewOpen] = useState(false);
  const [billingOpen, setBillingOpen] = useState(false);
  const [planOpen, setPlanOpen] = useState(false);
  const [pending, setPending] = useState<PendingAction>(null);
  const [editingInvoice, setEditingInvoice] =
    useState<SubscriptionInvoice | null>(null);
  const [cancellingInvoice, setCancellingInvoice] =
    useState<SubscriptionInvoice | null>(null);

  const renewForm = useForm<RenewSubscriptionFormData>({
    resolver: zodResolver(renewSubscriptionSchema),
    defaultValues: {
      mode: "period",
      unit: "month",
      count: "1",
      expiresAt: "",
      amount: "",
      method: "cash",
      note: "",
    },
  });

  const invoiceForm = useForm<EditInvoiceFormData>({
    resolver: zodResolver(editInvoiceSchema),
    defaultValues: { amount: "", method: "cash", paidAt: "", note: "" },
  });

  const billingForm = useForm<BillingSettingsFormData>({
    resolver: zodResolver(billingSettingsSchema),
    defaultValues: { monthlyFee: "", graceDays: "", billingNote: "" },
  });

  const mode = useWatch({ control: renewForm.control, name: "mode" });
  const unit = useWatch({ control: renewForm.control, name: "unit" });
  const count = Number(
    useWatch({ control: renewForm.control, name: "count" }) || 1,
  );

  const { snapshot } = data;
  const isUnlimited = snapshot.isUnlimited;
  const isCancelled = data.status === "cancelled";
  const isArchived = !data.isActive;

  const renewBase =
    data.expiresAt && new Date(data.expiresAt) > new Date()
      ? new Date(data.expiresAt)
      : new Date();

  const lastPaidInvoiceId =
    data.invoices.find((invoice) => invoice.status === "paid")?.id ?? null;

  const graceDays = data.graceDays ?? platformGraceDays ?? null;

  const openRenew = (preset: PeriodPreset) => {
    const fee = data.monthlyFee ? Number(data.monthlyFee) : 0;
    const suggested =
      preset.unit === "month"
        ? fee * preset.count
        : Math.round((fee / 30) * preset.count);

    renewForm.reset({
      mode: "period",
      unit: preset.unit,
      count: String(preset.count),
      expiresAt: "",
      amount: fee ? String(suggested) : "",
      method: "cash",
      note: "",
    });
    setRenewOpen(true);
  };

  const openRenewCustom = () => {
    renewForm.reset({
      mode: "date",
      unit: "month",
      count: "1",
      expiresAt: "",
      amount: data.monthlyFee ? String(Number(data.monthlyFee)) : "",
      method: "cash",
      note: "",
    });
    setRenewOpen(true);
  };

  const openInvoiceEdit = (invoice: SubscriptionInvoice) => {
    invoiceForm.reset({
      amount: String(Number(invoice.amount)),
      method: invoice.method,
      paidAt: invoice.paidAt ? invoice.paidAt.slice(0, 10) : "",
      note: invoice.note ?? "",
    });
    setEditingInvoice(invoice);
  };

  const handleInvoiceSave = async (values: EditInvoiceFormData) => {
    if (!editingInvoice) return;
    await updateInvoice.mutateAsync({
      invoiceId: editingInvoice.id,
      data: values,
    });
    setEditingInvoice(null);
  };

  const openBillingEdit = () => {
    billingForm.reset({
      monthlyFee: data.monthlyFee ? String(Number(data.monthlyFee)) : "",
      graceDays: data.graceDays != null ? String(data.graceDays) : "",
      billingNote: data.billingNote ?? "",
    });
    setBillingOpen(true);
  };

  const handleBillingSave = async (values: BillingSettingsFormData) => {
    await update.mutateAsync({
      // Bo'sh maydon = «kelishilmagan / platforma defaulti» — shuning uchun
      // null yuboriladi, 0 emas.
      monthlyFee: values.monthlyFee.trim() ? Number(values.monthlyFee) : null,
      graceDays: values.graceDays.trim() ? Number(values.graceDays) : null,
      billingNote: values.billingNote.trim(),
    });
    setBillingOpen(false);
  };

  const handleRenew = async (values: RenewSubscriptionFormData) => {
    await renew.mutateAsync(values);
    setRenewOpen(false);
  };

  const runPending = async () => {
    if (pending === "resume") await resume.mutateAsync(undefined);
    if (pending === "restore") await restoreCompany.mutateAsync(undefined);
    setPending(null);
  };

  const confirmCopy =
    pending === "restore"
      ? {
          title: t("companies.confirm.restore.title", { name: data.companyName }),
          description: t("companies.confirm.restore.description", { name: data.companyName }),
          confirm: t("companies.confirm.restore.confirm"),
        }
      : {
          title: t("subscription.confirm.resume.title", { name: data.companyName }),
          description: t("subscription.confirm.resume.description", { name: data.companyName }),
          confirm: t("subscription.confirm.resume.confirm"),
        };

  const planName = planCode
    ? (plans?.find((p) => p.code === planCode)?.name ?? planCode)
    : "—";

  return (
    <div className="space-y-6">
      {/* Shartlar — tarif, oylik to'lov, imtiyozli muhlat bitta kartada
          (2026-12-05): ilgari tarif «Imkoniyatlar»da, muhlat «Sozlamalar»da
          ham turardi. Tahrir tugmalari ikkita, chunki tarif imkoniyatlarni
          ham o'zgartiradi — alohida qaror. */}
      <DetailSection
        icon={FileText}
        tone="primary"
        title={t("companies.detail.billingTitle")}
        action={
          <div className="flex flex-wrap justify-end gap-2">
            {plans && planCode && (
              <Button variant="outline" size="sm" onClick={() => setPlanOpen(true)}>
                {t("entitlements.actions.changePlan")}
              </Button>
            )}
            <Button variant="outline" size="sm" onClick={openBillingEdit}>
              <Pencil size={15} />
              {t("common.actions.edit")}
            </Button>
          </div>
        }
      >
        {/* Kartochkalar «Umumiy»dagi faollik bilan bir xil (2026-12-05, egasi:
            «hammasi bir xil oq va qora»). Izoh uzun bo'lishi mumkin — keng. */}
        <dl className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <FactTile icon={Star} tone="violet" label={t("companies.detail.summary.plan")} value={planName} />
          <FactTile
            icon={Banknote}
            tone="emerald"
            label={t("subscription.fields.monthlyFee")}
            value={data.monthlyFee ? formatMoney(data.monthlyFee) : t("common.notSet")}
            empty={!data.monthlyFee}
          />
          <FactTile
            icon={Hourglass}
            tone="amber"
            label={t("companies.overview.graceDays")}
            value={
              graceDays != null
                ? t("companies.overview.retentionDays", { days: graceDays })
                : "—"
            }
            empty={graceDays == null}
          />
          <FactTile
            icon={CalendarDays}
            tone="sky"
            label={t("subscription.fields.startedAt")}
            value={data.startedAt ? formatDate(data.startedAt) : t("common.notSet")}
            empty={!data.startedAt}
          />
          {data.billingNote ? (
            <FactTile
              icon={NotebookPen}
              tone="slate"
              label={t("companies.detail.billingNote")}
              value={<span className="whitespace-normal">{data.billingNote}</span>}
              className="sm:col-span-2 xl:col-span-4"
            />
          ) : null}
        </dl>
      </DetailSection>

      <DetailSection
        icon={isArchived ? ArchiveRestore : CalendarClock}
        tone="info"
        title={
          isArchived
            ? t("companies.actions.restore")
            : isCancelled
              ? t("subscription.actions.resume")
              : isUnlimited
                ? t("subscription.detail.setTime")
                : t("subscription.detail.addTime")
        }
        description={
          isArchived || isCancelled
            ? undefined
            : isUnlimited
              ? t("subscription.detail.setTimeHint")
              : t("subscription.detail.addTimeHint")
        }
        action={
          isArchived ? (
            <Button size="sm" onClick={() => setPending("restore")}>
              <ArchiveRestore size={15} />
              {t("companies.actions.restore")}
            </Button>
          ) : isCancelled ? (
            <Button size="sm" onClick={() => setPending("resume")}>
              {t("subscription.actions.resume")}
            </Button>
          ) : isUnlimited && !timeOpen ? (
            // Muddatsiz korxonada tugmalar qatori yopiq: ular kamdan-kam
            // kerak (cheksizlikni sanasiz bekor qilish), doim ochiq tursa
            // ekranning yarmini band qilardi.
            <Button variant="outline" size="sm" onClick={() => onTimeOpenChange(true)}>
              <Calendar size={15} />
              {t("subscription.detail.setTime")}
            </Button>
          ) : null
        }
      >
        {!isArchived && !isCancelled && (!isUnlimited || timeOpen) ? (
          <div className="space-y-3">
              {[
                {
                  label: t("subscription.renew.daysRow"),
                  presets: RENEW_DAY_PRESETS,
                  icon: CalendarPlus,
                  tone: "text-sky-600 dark:text-sky-300",
                },
                {
                  label: t("subscription.renew.monthsRow"),
                  presets: RENEW_MONTH_PRESETS,
                  icon: CalendarRange,
                  tone: "text-violet-600 dark:text-violet-300",
                },
              ].map((row) => (
                <div
                  key={row.label}
                  className="flex flex-wrap items-center gap-2 rounded-xl bg-muted/40 p-2.5"
                >
                  <span className="inline-flex w-20 shrink-0 items-center gap-1.5 text-xs font-medium text-muted-foreground">
                    <row.icon className={cn("size-4", row.tone)} aria-hidden />
                    {row.label}
                  </span>
                  {row.presets.map((preset) => (
                    <Button
                      key={`${preset.unit}-${preset.count}`}
                      variant="outline"
                      size="sm"
                      className="bg-card tabular-nums"
                      onClick={() => openRenew(preset)}
                    >
                      {t(`subscription.renew.plus_${preset.unit}`, {
                        count: preset.count,
                      })}
                    </Button>
                  ))}
                </div>
              ))}
              <Button variant="ghost" size="sm" onClick={openRenewCustom}>
                <Calendar size={15} />
                {t("subscription.renew.customDate")}
              </Button>
          </div>
        ) : null}
      </DetailSection>

      <DetailSection
        icon={Receipt}
        tone="amber"
        title={t("subscription.detail.invoices")}
        action={
          data.invoices.length > 0 ? (
            <Badge variant="success" className="tabular-nums">
              {t("subscription.fields.totalPaid")}: {formatMoney(data.totalPaid)}
            </Badge>
          ) : null
        }
      >
        <div className="-mx-4 -mb-4 sm:-mx-5 sm:-mb-5">
          {data.invoices.length === 0 ? (
            <div className="flex flex-col items-center gap-2 px-4 pb-6 pt-2 text-center text-sm text-muted-foreground">
              <span className="flex size-10 items-center justify-center rounded-xl bg-muted">
                <Receipt className="size-5" aria-hidden />
              </span>
              {t("subscription.detail.noInvoices")}
            </div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{t("subscription.fields.period")}</TableHead>
                  <TableHead>{t("subscription.fields.amount")}</TableHead>
                  <TableHead>{t("common.fields.paymentMethod")}</TableHead>
                  <TableHead>{t("subscription.fields.paidAt")}</TableHead>
                  <TableHead>{t("common.fields.notes")}</TableHead>
                  <TableHead className="text-right">
                    {t("common.fields.actions")}
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.invoices.map((invoice) => {
                  const isCancelledInvoice = invoice.status === "cancelled";
                  return (
                    <TableRow
                      key={invoice.id}
                      className={cn(isCancelledInvoice && "opacity-55")}
                    >
                      <TableCell className="whitespace-nowrap">
                        <div className="flex items-center gap-2.5">
                          <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-sky-500/10 text-sky-600 dark:text-sky-300">
                            <CalendarDays className="size-4" aria-hidden />
                          </span>
                          <span>
                            {formatDate(invoice.periodStart)} —{" "}
                            {formatDate(invoice.periodEnd)}
                          </span>
                          {isCancelledInvoice && (
                            <Badge variant="danger">
                              {t("subscription.invoice.cancelled")}
                            </Badge>
                          )}
                        </div>
                      </TableCell>
                      <TableCell
                        className={cn(
                          "font-semibold tabular-nums",
                          isCancelledInvoice
                            ? "line-through"
                            : "text-emerald-700 dark:text-emerald-300",
                        )}
                      >
                        {formatMoney(invoice.amount)}
                      </TableCell>
                      <TableCell>
                        {/* Usul bekor qilingan yozuvda ham ko'rinadi:
                            «qaysi kanal orqali tushgan edi» degan savol
                            pulni qaytarishda kerak bo'ladi. */}
                        <Badge variant="muted" className="gap-1">
                          {(() => {
                            const MethodIcon = METHOD_ICON[invoice.method] ?? Wallet;
                            return <MethodIcon className="size-3" aria-hidden />;
                          })()}
                          {t(`subscription.methods.${invoice.method}`)}
                        </Badge>
                      </TableCell>
                      <TableCell className="whitespace-nowrap text-sm text-muted-foreground">
                        {invoice.paidAt ? formatDateTime(invoice.paidAt) : "—"}
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {invoice.note || "—"}
                      </TableCell>
                      <TableCell className="text-right">
                        {!isCancelledInvoice && (
                          <div className="flex justify-end gap-1">
                            <IconActionButton
                              label={t("subscription.invoice.edit")}
                              onClick={() => openInvoiceEdit(invoice)}
                            >
                              <Pencil className="size-4" />
                            </IconActionButton>
                            {invoice.id === lastPaidInvoiceId && (
                              <IconActionButton
                                label={t("subscription.invoice.cancel")}
                                onClick={() => setCancellingInvoice(invoice)}
                              >
                                <Undo2 className="size-4" />
                              </IconActionButton>
                            )}
                          </div>
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </div>
      </DetailSection>

      {/* SMS balansi — Cleanet'ga to'lov, hisob-fakturalar yonida (2026-12-05). */}
      <CompanySmsBalanceSection id={id} />

      <FormDialog
        open={renewOpen}
        onOpenChange={setRenewOpen}
        title={t("subscription.actions.renew")}
        description={data.companyName}
        form={renewForm}
        onSubmit={handleRenew}
        isSubmitting={renew.isPending}
        submitLabel={t("subscription.actions.confirmRenew")}
      >
        {mode === "period" ? (
          <div className="rounded-md bg-muted/60 px-3 py-2.5 text-sm">
            <p className="font-medium">
              {t("subscription.renew.newDate", {
                date: formatDate(
                  previewDate(renewBase, unit, count).toISOString(),
                ),
              })}
            </p>
            {data.expiresAt && (
              <p className="mt-0.5 text-xs text-muted-foreground">
                {t("subscription.renew.currentDate", {
                  date: formatDate(data.expiresAt),
                })}
              </p>
            )}
          </div>
        ) : (
          <FormInput<RenewSubscriptionFormData>
            name="expiresAt"
            label={t("subscription.fields.expiresAt")}
            type="date"
          />
        )}
        <FormInput<RenewSubscriptionFormData>
          name="amount"
          label={t("subscription.fields.amount")}
          money
        />
        <FormSelect<RenewSubscriptionFormData>
          name="method"
          label={t("common.fields.paymentMethod")}
          options={[
            { value: "cash", label: t("subscription.methods.cash") },
            { value: "card", label: t("subscription.methods.card") },
            {
              value: "bank_transfer",
              label: t("subscription.methods.bank_transfer"),
            },
            { value: "payme", label: t("subscription.methods.payme") },
            { value: "click", label: t("subscription.methods.click") },
            { value: "other", label: t("subscription.methods.other") },
          ]}
        />
        <FormInput<RenewSubscriptionFormData>
          name="note"
          label={t("common.fields.notes")}
        />
      </FormDialog>

      <FormDialog
        open={billingOpen}
        onOpenChange={setBillingOpen}
        title={t("companies.detail.billingEditTitle")}
        description={t("companies.detail.billingEditHint")}
        form={billingForm}
        onSubmit={handleBillingSave}
        isSubmitting={update.isPending}
        submitLabel={t("common.actions.save")}
      >
        <FormInput<BillingSettingsFormData>
          name="monthlyFee"
          label={t("subscription.fields.monthlyFee")}
          money
        />
        <FormInput<BillingSettingsFormData>
          name="graceDays"
          label={t("companies.overview.graceDays")}
          type="number"
          placeholder={String(platformGraceDays ?? "")}
        />
        <FormInput<BillingSettingsFormData>
          name="billingNote"
          label={t("companies.detail.billingNote")}
          placeholder={t("companies.detail.billingNoteHint")}
        />
      </FormDialog>

      <FormDialog
        open={editingInvoice !== null}
        onOpenChange={(open) => !open && setEditingInvoice(null)}
        title={t("subscription.invoice.editTitle")}
        description={
          editingInvoice
            ? `${formatDate(editingInvoice.periodStart)} — ${formatDate(editingInvoice.periodEnd)}`
            : undefined
        }
        form={invoiceForm}
        onSubmit={handleInvoiceSave}
        isSubmitting={updateInvoice.isPending}
        submitLabel={t("common.actions.save")}
      >
        <p className="rounded-md bg-muted/60 px-3 py-2 text-xs text-muted-foreground">
          {t("subscription.invoice.periodLocked")}
        </p>
        <FormInput<EditInvoiceFormData>
          name="amount"
          label={t("subscription.fields.amount")}
          money
        />
        <FormSelect<EditInvoiceFormData>
          name="method"
          label={t("common.fields.paymentMethod")}
          options={[
            { value: "cash", label: t("subscription.methods.cash") },
            { value: "card", label: t("subscription.methods.card") },
            {
              value: "bank_transfer",
              label: t("subscription.methods.bank_transfer"),
            },
            { value: "payme", label: t("subscription.methods.payme") },
            { value: "click", label: t("subscription.methods.click") },
            { value: "other", label: t("subscription.methods.other") },
          ]}
        />
        <FormInput<EditInvoiceFormData>
          name="paidAt"
          label={t("subscription.fields.paidAt")}
          type="date"
        />
        <FormInput<EditInvoiceFormData>
          name="note"
          label={t("common.fields.notes")}
        />
      </FormDialog>

      <ConfirmDialog
        open={cancellingInvoice !== null}
        onOpenChange={(open) => !open && setCancellingInvoice(null)}
        title={t("subscription.invoice.cancelTitle")}
        description={
          cancellingInvoice
            ? t("subscription.invoice.cancelDescription", {
                amount: formatMoney(cancellingInvoice.amount),
                date: formatDate(cancellingInvoice.periodStart),
              })
            : ""
        }
        confirmLabel={t("subscription.invoice.cancelConfirm")}
        confirmVariant="destructive"
        isLoading={cancelInvoice.isPending}
        onConfirm={async () => {
          if (!cancellingInvoice) return;
          await cancelInvoice.mutateAsync(cancellingInvoice.id);
          setCancellingInvoice(null);
        }}
      />

      <ConfirmDialog
        open={pending !== null}
        onOpenChange={(open) => !open && setPending(null)}
        title={confirmCopy.title}
        description={confirmCopy.description}
        onConfirm={runPending}
        confirmLabel={confirmCopy.confirm}
        isLoading={resume.isPending || restoreCompany.isPending}
      />

      {plans && planCode && (
        <ChangePlanDialog
          key={planOpen ? "open" : "closed"}
          id={id}
          open={planOpen}
          onOpenChange={setPlanOpen}
          plans={plans}
          current={planCode}
          currentFee={data.monthlyFee}
        />
      )}
    </div>
  );
}
