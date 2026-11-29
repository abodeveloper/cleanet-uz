import { useState, type ReactNode } from "react";
import { useNavigate } from "react-router-dom";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm, useWatch } from "react-hook-form";
import {
  Archive,
  ArchiveRestore,
  Ban,
  Calendar,
  CreditCard,
  Download,
  FlaskConical,
  Infinity as InfinityIcon,
  Pause,
  Play,
  FileText,
  Pencil,
  Timer,
  Trash2,
  Undo2,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import {
  ConfirmDialog,
  IconActionButton,
} from "@/components/common";
import { FormDialog, FormInput, FormSelect } from "@/components/forms";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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
  useCancelSubscription,
  useUpdateInvoice,
  useRenewSubscription,
  useResumeSubscription,
  useSuspendSubscription,
  useUpdateSubscription,
  type BillingSettingsFormData,
  type EditInvoiceFormData,
  type PeriodPreset,
  type RenewSubscriptionFormData,
  type SubscriptionInvoice,
  type CompanySubscription,
} from "@/modules/subscription";
import {
  useArchiveCompany,
  useDeleteCompany,
  useSetCompanyDemo,
  useRestoreCompany,
  type CompanyUsage,
} from "@/modules/companies";
import { companiesApi } from "@/modules/companies/api/companies.api";
import { appToast } from "@/lib/app-toast";
import { useFormatDate, useTranslation } from "@/i18n";
import { formatMoney } from "@/lib/number-format";
import { cn } from "@/lib/utils";
import { OverviewSection, SettingTile } from "./shared";
import { CompanyAiCard } from "./CompanyAiCard";
import { CompanySmsCard } from "./CompanySmsCard";
import { CompanySmsBalanceCard } from "./CompanySmsBalanceCard";

type PendingAction =
  | "archive"
  | "restore"
  | "delete"
  | "suspend"
  | "resume"
  | "cancel"
  | "unlimited"
  | "limited"
  | null;

/** Sabab so'raladigan amallar — u jurnalga ham, korxonaga ketadigan
 *  bildirishnomaga ham tushadi. */
const REASON_ACTIONS: PendingAction[] = ["suspend", "cancel"];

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

/** Bitta amal: nima ekani, nimaga olib kelishi va tugmasi — bir qatorda. */
function ManageRow({
  icon: Icon,
  title,
  hint,
  children,
}: {
  icon: LucideIcon;
  title: string;
  hint: string;
  children: ReactNode;
}) {
  return (
    <div className="flex flex-col gap-3 border-t border-border/60 px-5 py-3.5 first:border-t-0 sm:flex-row sm:items-center sm:justify-between">
      <div className="flex min-w-0 items-start gap-3">
        <Icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
        <div className="min-w-0">
          <p className="text-sm font-medium">{title}</p>
          <p className="text-xs leading-relaxed text-muted-foreground">
            {hint}
          </p>
        </div>
      </div>
      <div className="shrink-0 sm:pl-4">{children}</div>
    </div>
  );
}

export function CompanySubscriptionTab({
  id,
  data,
  usage,
  platformGraceDays,
  ai,
}: {
  id: string;
  data: CompanySubscription;
  /** AI yordamchi holati (kartochka so'rovidan). */
  ai?: {
    enabled: boolean;
    monthlyUsd: number | null;
    dailyUser: number | null;
    ownKey: boolean;
  };
  /** Kartochka so'roviningki — alohida so'rov eskirib qolmasin uchun. */
  usage?: CompanyUsage;
  platformGraceDays?: number;
}) {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const { formatDate, formatDateTime } = useFormatDate();

  const renew = useRenewSubscription(id);
  const update = useUpdateSubscription(id);
  const suspend = useSuspendSubscription(id);
  const resume = useResumeSubscription(id);
  const cancelSubscription = useCancelSubscription(id);
  const updateInvoice = useUpdateInvoice(id);
  const cancelInvoice = useCancelInvoice(id);
  const archiveCompany = useArchiveCompany(id);
  const restoreCompany = useRestoreCompany(id);
  const deleteCompany = useDeleteCompany(id);
  const setDemo = useSetCompanyDemo(id);

  const [renewOpen, setRenewOpen] = useState(false);
  const [billingOpen, setBillingOpen] = useState(false);
  const [pending, setPending] = useState<PendingAction>(null);
  const [deleteConfirmName, setDeleteConfirmName] = useState("");
  const [actionReason, setActionReason] = useState("");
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
  const paidThroughAt = data.expiresAt ?? data.paidThroughAt;
  const isCancelled = data.status === "cancelled";
  const isArchived = !data.isActive;
  const isEmptyCompany = usage ? !usage.hasBusinessData : false;
  const canPurge = usage?.canPurge ?? false;
  const isDemo = usage?.isDemo ?? false;
  const canDelete = isEmptyCompany || canPurge;
  const needsNameConfirm = canDelete && !isEmptyCompany;

  const renewBase =
    data.expiresAt && new Date(data.expiresAt) > new Date()
      ? new Date(data.expiresAt)
      : new Date();

  const lastPaidInvoiceId =
    data.invoices.find((invoice) => invoice.status === "paid")?.id ?? null;

  const graceDays = data.graceDays ?? platformGraceDays ?? null;

  const handleExport = async () => {
    try {
      const blob = await companiesApi.exportData(id);
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `${data.companyName}-${new Date()
        .toISOString()
        .slice(0, 10)}.json`;
      link.click();
      URL.revokeObjectURL(url);
    } catch (error) {
      appToast.fromError(error);
    }
  };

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
    const reason = actionReason.trim() || undefined;
    if (pending === "suspend") await suspend.mutateAsync(reason);
    if (pending === "cancel") await cancelSubscription.mutateAsync(reason);
    if (pending === "resume") await resume.mutateAsync(undefined);
    if (pending === "archive") await archiveCompany.mutateAsync(undefined);
    if (pending === "restore") await restoreCompany.mutateAsync(undefined);
    if (pending === "delete") {
      await deleteCompany.mutateAsync(
        needsNameConfirm ? deleteConfirmName : undefined,
      );
      navigate("/companies");
      return;
    }
    if (pending === "unlimited") await update.mutateAsync({ unlimited: true });
    if (pending === "limited") await update.mutateAsync({ unlimited: false });
    setPending(null);
    setActionReason("");
  };

  const confirmCopy = (() => {
    const action = pending ?? "suspend";
    const companyActions = ["archive", "restore", "delete"];
    const ns = companyActions.includes(action) ? "companies" : "subscription";

    const description =
      action === "limited" && paidThroughAt
        ? t("subscription.confirm.limited.descriptionWithDate", {
            date: formatDate(paidThroughAt),
          })
        : t(`${ns}.confirm.${action}.description`, {
            name: data.companyName,
          });

    return {
      title: t(`${ns}.confirm.${action}.title`, { name: data.companyName }),
      description,
      confirm: t(`${ns}.confirm.${action}.confirm`),
    };
  })();

  return (
    <div className="space-y-6">
      <OverviewSection
        icon={CreditCard}
        eyebrow={t("subscription.tab")}
        title={t("companies.detail.billingTitle")}
        tone="teal"
        action={
          <Button variant="outline" size="sm" onClick={openBillingEdit}>
            <Pencil size={15} />
            {t("common.actions.edit")}
          </Button>
        }
      >
        <div className="grid gap-2.5 sm:grid-cols-2">
          <SettingTile
            icon={Calendar}
            label={t("subscription.fields.startedAt")}
            value={data.startedAt ? formatDate(data.startedAt) : "—"}
            tone="blue"
          />
          {/* Kelishilgan oylik narx: uzaytirish summasi shundan taklif
              qilinadi, shuning uchun u ko'rinib turishi kerak. */}
          <SettingTile
            icon={Wallet}
            label={t("subscription.fields.monthlyFee")}
            value={
              data.monthlyFee ? formatMoney(data.monthlyFee) : t("common.notSet")
            }
            tone={data.monthlyFee ? "green" : "default"}
          />
          <SettingTile
            icon={Timer}
            label={t("companies.overview.graceDays")}
            value={
              graceDays != null
                ? t("companies.overview.retentionDays", { days: graceDays })
                : "—"
            }
            tone="amber"
          />
          <SettingTile
            icon={FileText}
            label={t("companies.detail.billingNote")}
            value={data.billingNote || t("common.notSet")}
            tone={data.billingNote ? "violet" : "default"}
          />
        </div>
      </OverviewSection>

      <Card>
        <CardContent className="space-y-4 p-5">
          {isArchived ? (
            <Button onClick={() => setPending("restore")}>
              <ArchiveRestore size={16} />
              {t("companies.actions.restore")}
            </Button>
          ) : isCancelled ? (
            <Button onClick={() => setPending("resume")}>
              {t("subscription.actions.resume")}
            </Button>
          ) : (
            <div className="space-y-3">
              <div>
                <p className="text-sm font-medium">
                  {isUnlimited
                    ? t("subscription.detail.setTime")
                    : t("subscription.detail.addTime")}
                </p>
                <p className="text-xs text-muted-foreground">
                  {isUnlimited
                    ? t("subscription.detail.setTimeHint")
                    : t("subscription.detail.addTimeHint")}
                </p>
              </div>

              {[
                {
                  label: t("subscription.renew.daysRow"),
                  presets: RENEW_DAY_PRESETS,
                },
                {
                  label: t("subscription.renew.monthsRow"),
                  presets: RENEW_MONTH_PRESETS,
                },
              ].map((row) => (
                <div
                  key={row.label}
                  className="flex flex-wrap items-center gap-2"
                >
                  <span className="w-14 shrink-0 text-xs text-muted-foreground">
                    {row.label}
                  </span>
                  {row.presets.map((preset) => (
                    <Button
                      key={`${preset.unit}-${preset.count}`}
                      variant="outline"
                      size="sm"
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
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex-row items-center justify-between gap-3">
          <CardTitle>{t("subscription.detail.invoices")}</CardTitle>
          {data.invoices.length > 0 && (
            <Badge variant="muted">
              {t("subscription.fields.totalPaid")}:{" "}
              {formatMoney(data.totalPaid)}
            </Badge>
          )}
        </CardHeader>
        <CardContent className="p-0">
          {data.invoices.length === 0 ? (
            <p className="px-4 py-6 text-center text-sm text-muted-foreground">
              {t("subscription.detail.noInvoices")}
            </p>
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
                        <div className="flex items-center gap-2">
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
                          isCancelledInvoice && "line-through",
                        )}
                      >
                        {formatMoney(invoice.amount)}
                      </TableCell>
                      <TableCell>
                        {/* Usul bekor qilingan yozuvda ham ko'rinadi:
                            «qaysi kanal orqali tushgan edi» degan savol
                            pulni qaytarishda kerak bo'ladi. */}
                        <Badge variant="muted">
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
        </CardContent>
      </Card>

      {/* Amallar izohsiz tugmalar qatori edi: yettita tugma yonma-yon turar,
          qaysi biri nimaga olib kelishi faqat bosgandan keyin bilinardi,
          «O'chirish» esa mumkin bo'lmaganda sababsiz yo'qolib qolardi. */}
      {ai && (
        <CompanyAiCard
          id={id}
          enabled={ai.enabled}
          monthlyUsd={ai.monthlyUsd}
          dailyUser={ai.dailyUser}
          ownKey={ai.ownKey}
        />
      )}

      <CompanySmsCard id={id} />
      <CompanySmsBalanceCard id={id} />

      <Card>
        <CardHeader>
          <CardTitle>{t("companies.manage.title")}</CardTitle>
        </CardHeader>
        <CardContent className="p-0">
          {!isCancelled && !isArchived && (
            <ManageRow
              icon={InfinityIcon}
              title={t("companies.manage.unlimited.title")}
              hint={t(
                isUnlimited
                  ? "companies.manage.unlimited.hintOn"
                  : "companies.manage.unlimited.hintOff",
              )}
            >
              <Button
                variant="outline"
                size="sm"
                onClick={() => {
                  if (!isUnlimited) {
                    setPending("unlimited");
                    return;
                  }
                  if (paidThroughAt) setPending("limited");
                  else openRenewCustom();
                }}
              >
                {isUnlimited
                  ? t("subscription.actions.revokeUnlimited")
                  : t("subscription.actions.makeUnlimited")}
              </Button>
            </ManageRow>
          )}
          {!isCancelled &&
            !isArchived &&
            (data.status === "suspended" ? (
              <ManageRow
                icon={Play}
                title={t("subscription.actions.resume")}
                hint={t("companies.manage.resume.hint")}
              >
                <Button size="sm" onClick={() => setPending("resume")}>
                  {t("subscription.actions.resume")}
                </Button>
              </ManageRow>
            ) : (
              <ManageRow
                icon={Pause}
                title={t("companies.manage.suspend.title")}
                hint={t("companies.manage.suspend.hint")}
              >
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setPending("suspend")}
                >
                  {t("subscription.actions.suspend")}
                </Button>
              </ManageRow>
            ))}
          <ManageRow
            icon={Download}
            title={t("companies.actions.export")}
            hint={t("companies.manage.export.hint")}
          >
            <Button variant="outline" size="sm" onClick={handleExport}>
              {t("companies.manage.export.action")}
            </Button>
          </ManageRow>
          {usage && (
            <ManageRow
              icon={FlaskConical}
              title={t("companies.manage.demo.title")}
              hint={t(
                isDemo ? "companies.demo.hint" : "companies.manage.demo.hintOff",
              )}
            >
              <Button
                variant="outline"
                size="sm"
                disabled={setDemo.isPending}
                onClick={() => setDemo.mutate(!isDemo)}
              >
                {t(
                  isDemo
                    ? "companies.actions.unmarkDemo"
                    : "companies.actions.markDemo",
                )}
              </Button>
            </ManageRow>
          )}

          <p className="border-t border-border/60 bg-muted/30 px-5 py-2 text-xs font-medium uppercase tracking-wide text-muted-foreground">
            {t("companies.manage.dangerTitle")}
          </p>
          {/* Shartnomani bekor qilish — terminal holat. Tiklash yuqoridagi
              tugma bilan mumkin. */}
          {!isCancelled && !isArchived && (
            <ManageRow
              icon={Ban}
              title={t("subscription.actions.cancel")}
              hint={t("companies.manage.cancel.hint")}
            >
              <Button
                variant="outline"
                size="sm"
                className="text-red-600 dark:text-red-400"
                onClick={() => setPending("cancel")}
              >
                {t("subscription.actions.cancel")}
              </Button>
            </ManageRow>
          )}
          {!isArchived && (
            <ManageRow
              icon={Archive}
              title={t("companies.actions.archive")}
              hint={t("companies.manage.archive.hint")}
            >
              <Button
                variant="outline"
                size="sm"
                onClick={() => setPending("archive")}
              >
                {t("companies.actions.archive")}
              </Button>
            </ManageRow>
          )}
          {/* O'chirish DOIM ko'rinadi: mumkin bo'lmasa sababi yoziladi. */}
          {usage && (
            <ManageRow
              icon={Trash2}
              title={t("companies.manage.delete.title")}
              hint={
                isEmptyCompany
                  ? t("companies.manage.delete.hintEmpty")
                  : canPurge
                    ? t("companies.manage.delete.hintReady")
                    : (usage.purgeBlockedReason ??
                      t("companies.manage.delete.hintReady"))
              }
            >
              <Button
                variant="outline"
                size="sm"
                className="text-red-600 dark:text-red-400"
                disabled={!canDelete}
                onClick={() => setPending("delete")}
              >
                {t("companies.actions.delete")}
              </Button>
            </ManageRow>
          )}
        </CardContent>
      </Card>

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
        onOpenChange={(open) => {
          if (!open) {
            setPending(null);
            setDeleteConfirmName("");
            setActionReason("");
          }
        }}
        title={confirmCopy.title}
        description={confirmCopy.description}
        onConfirm={runPending}
        confirmLabel={confirmCopy.confirm}
        confirmVariant={pending === "delete" ? "destructive" : "default"}
        confirmDisabled={
          pending === "delete" &&
          needsNameConfirm &&
          deleteConfirmName.trim() !== data.companyName
        }
        isLoading={
          suspend.isPending ||
          cancelSubscription.isPending ||
          resume.isPending ||
          update.isPending ||
          archiveCompany.isPending ||
          restoreCompany.isPending ||
          deleteCompany.isPending
        }
      >
        {REASON_ACTIONS.includes(pending) && (
          <div className="space-y-1.5">
            <p className="text-sm text-muted-foreground">
              {t("subscription.confirm.reasonLabel")}
            </p>
            <Input
              value={actionReason}
              onChange={(e) => setActionReason(e.target.value)}
              placeholder={t("subscription.confirm.reasonPlaceholder")}
              autoFocus
            />
          </div>
        )}
        {pending === "delete" && needsNameConfirm && (
          <div className="space-y-1.5">
            <p className="text-sm text-muted-foreground">
              {t("companies.confirm.delete.typeName", {
                name: data.companyName,
              })}
            </p>
            <Input
              value={deleteConfirmName}
              onChange={(e) => setDeleteConfirmName(e.target.value)}
              placeholder={data.companyName}
              autoFocus
            />
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleExport}
            >
              <Download size={15} />
              {t("companies.confirm.delete.exportFirst")}
            </Button>
          </div>
        )}
      </ConfirmDialog>
    </div>
  );
}
