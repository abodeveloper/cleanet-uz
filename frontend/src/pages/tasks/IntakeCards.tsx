import { useState, useMemo, type ReactNode } from "react";
import { HintTooltip } from "@/components/common/HintTooltip";
import {
  Check,
  Inbox,
  RefreshCw,
  Truck,
  PackageCheck,
  StickyNote,
  Pencil,
  Package,
  Camera,
  PackageX,
  PackagePlus,
  Banknote,
  Smartphone,
  XCircle,
} from "lucide-react";
import {
  type IntakeOrder,
  suggestExpressSlot,
  useIntakeLocations,
  useConfirmIntake,
  useReportItemNotArrived,
  useAddItemsAtIntake,
  useReceiveCustomerIntake,
  useSetPickupItemEvidence,
  useOrderFormData,
} from "@/modules/orders";
import {
  useCollectAdvance,
  useUpdateAdvance,
  useCancelAdvance,
  useUploadPaymentReceipt,
  resolveAdvanceActions,
  type AdvanceDialogMode,
} from "@/modules/payments";
import { nonCashTenderMissingReceipt } from "@/modules/payments/utils/tender-receipt";
import { ConfirmDialog, MultiImageUpload, ImageUpload } from "@/components/common";
import {
  ItemLabelChecklist,
  ItemLabelRowControls,
} from "@/components/item-labels/ItemLabelChecklist";
import {
  useLabels as useItemLabels,
  useLabelsActive,
  useLabelsBlocked,
  useScannedItemIds,
} from "@/components/item-labels/use-item-labels";
import { FormDialog, FormInput, FormSelect } from "@/components/forms";
import { useForm, useFormState, useWatch } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui/badge";
import { Card, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { RewashCategoryFields } from "@/components/orders/RewashCategoryFields";
import { CardPicker } from "@/components/orders/CardPicker";
import { canSubmitRewash } from "@/components/orders/rewash-submit";
import { liveItems } from "@/modules/orders/utils/terminal-item";
import { catalogForFulfillment } from "@/modules/services";
import {
  hasWarehouseOrigin,
  warehouseOriginSlot,
} from "@/modules/orders/utils/warehouse-origin";
import type { RewashCategory } from "@/modules/orders/rewash-categories";
import { IntakeIntentBadge } from "@/components/orders/IntakeIntentBadge";
import { resolveIntakeIntent } from "@/components/orders/intake-intent";
import { OrderHighlightStrip } from "@/components/orders/OrderHighlightStrip";
import {
  IntakeLocationPicker,
  RackPicker,
  WarehouseLocationPicker,
} from "@/components/orders/SlotPicker";
import { DeadlineBadge } from "@/components/orders/DeadlineBadge";
import { CustomerLocationLinks } from "@/components/customers/CustomerLocationLinks";
import {
  TaskCardOrderRef,
  TaskCardPhoneRow,
  InfoPanel,
  InfoRow,
  IntakeItemsSummary,
  OrderBadges,
  TaskCardPricingFooter,
} from "./taskCardParts";
import {
  TaskCardFooter,
  type TaskCardSecondaryAction,
} from "./TaskCardFooter";
import { PickupLinesEditor } from "./PickupLinesEditor";
import {
  buildPickupPayload,
  buildPickupPayloadKeepingItems,
  createPickupLine,
  pickupLinesFromItems,
  voidedLabelItemIds,
} from "./pickup-lines";
import { toDatetimeLocalValue } from "@/lib/format-date";
import { canCollectOrderAdvance } from "@/lib/role-access";
import { useAuthStore } from "@/stores/auth-store";
import { orderCardHighlightClass, cn, formatMoney } from "@/lib/utils";
import { clickLinkLabelKey } from "@/modules/payments/utils/click-link-state";
import { useTranslation } from "@/i18n";
import { useCompanyBranding, useCompanyFieldRules } from "@/modules/companies";
import { defaultAdvanceTenderLines } from "@/components/orders/PaymentCollectFields";
import {
  AdvanceCollectFields,
  type AdvanceCollectFormData,
} from "@/components/orders/AdvanceCollectFields";
import { useOnlineAdvance } from "@/components/orders/use-online-advance";
import { PendingClickPayTrigger } from "@/components/orders/ClickPayLinkBlock";
import {
  COMPANY_FIELDS,
  isFieldRequired,
  isFieldVisible,
} from "@/lib/field-rules";
import { useLabels } from "@/i18n/useLabels";
import { toNumberValue } from "@/lib/number-format";
import {
  isOrderPricingIncomplete,
  orderItemsForPricingCheck,
  resolveAdvanceRemaining,
} from "@/lib/order-pricing";

type Disposition = "storage" | "rewash" | "reschedule";

type AdvanceFormData = AdvanceCollectFormData & {
  amount: string;
  paymentMethod: string;
};

function isCustomerWaiting(order: IntakeOrder) {
  return order.status === "pending" && order.pickupMode === "customer";
}

function isCustomerPendingIntake(order: IntakeOrder) {
  return (
    order.status === "pending_intake" &&
    order.pickupMode === "customer" &&
    order.intakeReason === "pickup"
  );
}

/**
 * «Oldingi joy: A-3» — bir bosishda maydonga yoziladi.
 *
 * Ikkita katta tugma («oldingi joy» / «yangi joy») qo'yilgan edi va ular
 * matn maydoniga o'xshab ketardi: ekranda uchta bir xil quti turib,
 * qaysinisi kiritish maydoni ekani bilinmasdi. Maydon BITTA, oldingi joy
 * esa uning ostidagi taklif — bo'lmasa umuman chizilmaydi.
 */

/**
 * Taqdir kartasi ichidagi maydon — yorliq va majburiylik belgisi bir
 * xil ko'rinishda bo'lsin. Ilgari har maydon o'z yorlig'ini o'zicha
 * yozardi va ular bir-biriga o'xshamasdi.
 */
function DispositionField({
  label,
  required,
  children,
}: {
  label: string;
  required?: boolean;
  children: ReactNode;
}) {
  return (
    <div className="space-y-1.5">
      <p className="text-xs font-medium text-muted-foreground">
        {label}
        {required ? <span className="text-destructive"> *</span> : null}
      </p>
      {children}
    </div>
  );
}

export function IntakeCard({ order }: { order: IntakeOrder }) {
  const { t } = useTranslation();
  const { orderStatus, rewashCategories, paymentMethods } = useLabels();
  const { data: branding } = useCompanyBranding();
  const onlineClick = Boolean(branding?.clickOnlineReady);

  const role = useAuthStore((s) => s.user?.role);
  const confirmIntake = useConfirmIntake();
  const receiveCustomer = useReceiveCustomerIntake();
  const labelsBlocked = useLabelsBlocked(order.id);
  const itemLabels = useItemLabels(order.id);
  const [confirmVoidLabels, setConfirmVoidLabels] = useState(false);
  const scannedItemIds = useScannedItemIds(order.id);
  const labelsActive = useLabelsActive(order.id);
  const setPickupEvidence = useSetPickupItemEvidence();
  const collectAdvance = useCollectAdvance();
  const updateAdvance = useUpdateAdvance();
  const cancelAdvance = useCancelAdvance();
  const uploadReceipt = useUploadPaymentReceipt();
  const { data: formData } = useOrderFormData();
  const catalogServices = useMemo(
    () =>
      catalogForFulfillment(
        formData?.services ?? [],
        "workshop",
        order.orderType === "express" ? "express" : "standard",
      ),
    [formData?.services, order.orderType],
  );
  const fieldRules = useCompanyFieldRules();
  const locationVisible = isFieldVisible(
    COMPANY_FIELDS.INTAKE_LOCATION,
    fieldRules,
  );
  const locationRequired = isFieldRequired(
    COMPANY_FIELDS.INTAKE_LOCATION,
    fieldRules,
  );
  // Qayta yetkazishda javon — «qadoqlash javoni» sozlamasi bo'yicha.
  const rackVisible = isFieldVisible(COMPANY_FIELDS.PACKAGING_RACK, fieldRules);
  const rackRequired = isFieldRequired(
    COMPANY_FIELDS.PACKAGING_RACK,
    fieldRules,
  );
  // Omborga qo'yishda joy — «ombor joyi» sozlamasi bo'yicha.
  const whVisible = isFieldVisible(
    COMPANY_FIELDS.WAREHOUSE_LOCATION,
    fieldRules,
  );
  const whRequired = isFieldRequired(
    COMPANY_FIELDS.WAREHOUSE_LOCATION,
    fieldRules,
  );

  const customerWaiting = isCustomerWaiting(order);
  const customerIntake = isCustomerPendingIntake(order);
  const canAddDefect = customerWaiting || customerIntake;
  // «Kelmadi» — faqat HAYDOVCHI olib kelgan buyurtmada va faqat qabul
  // kutayotgan buyumda. Mijoz o'zi keltirganda nomuvofiqlik bo'lishi mumkin
  // emas: buyumlarni qabul qiluvchining o'zi yozadi.
  const notArrived = useReportItemNotArrived();
  const [notArrivedItem, setNotArrivedItem] = useState<{
    id: string;
    shortId: string;
  } | null>(null);
  // «Kelmadi» ning ko'zgusi: haydovchi KAM yozgan bo'lsa qabul qiluvchi
  // qatorni o'zi qo'shadi. Bu yerda XABAR bilan cheklanmaymiz — gilam
  // jismonan sexda turibdi va ro'yxatga kirmasa umuman kuzatilmaydi.
  const addExtra = useAddItemsAtIntake(order.id);
  const [extraOpen, setExtraOpen] = useState(false);
  const [extraLines, setExtraLines] = useState([createPickupLine()]);
  const [extraNote, setExtraNote] = useState("");
  const hasItems = (order.items?.length ?? 0) > 0;
  const reason = order.intakeReason;
  const intakeIntent = resolveIntakeIntent(reason, order.intakeDisposition, {
    status: order.status,
    pickupMode: order.pickupMode,
  });
  const [simpleConfirmOpen, setSimpleConfirmOpen] = useState(false);
  const [customerItemsOpen, setCustomerItemsOpen] = useState(false);
  const [dispositionOpen, setDispositionOpen] = useState(false);
  const [dispositionConfirmOpen, setDispositionConfirmOpen] = useState(false);
  /*
   * ODATIY TAQDIR — buyum QAYERDAN chiqqaniga qarab.
   *
   * Ombordan chiqqan bo'lsa omborga qaytadi, qadoqlashdan chiqqan bo'lsa
   * javoniga (qayta yetkazishga). Ilgari har doim «ombor» edi va qabul
   * qiluvchi to'rtta bo'sh variantdan o'zi topishi kerak edi.
   * Joy kodi bo'sh bo'lsa ham `*` belgisi «ombordan kelgan»ni aytadi.
   */
  const cameFromWarehouse = hasWarehouseOrigin(order.previousWarehouseLocation);
  const [disposition, setDisposition] = useState<Disposition>(
    cameFromWarehouse ? "storage" : "reschedule",
  );
  /**
   * Qayta yetkazishda buyum qaysi javonga qo'yildi. Eski javon band
   * bo'lishi mumkin, shuning uchun «oldingi joy» va «yangi joy» ikki
   * alohida tanlov.
   */
  /*
    Buyumlar BIR NECHTA javonda turgan bo'lishi mumkin (A1 to'lib, qolgani
    A2 ga qo'yilgan). Ilgari birinchisi «oldingi joy» deb taklif qilinardi
    va bu chalkashtirardi: qolgan javonlar haqida hech narsa aytilmasdi.
    Endi taklif faqat HAMMASI bitta joyda bo'lganda beriladi; bir nechta
    bo'lsa ular sanab o'tiladi va odam o'zi tanlaydi (qabulda buyurtmaga
    BITTA javon yoziladi). Bekor qilingan/yo'qolgan buyum hisobga
    olinmaydi — uning javoni taklifni buzmasligi kerak.
  */
  const previousRacks = [
    ...new Set(
      liveItems(order.items ?? [])
        .map((item) => item.rackNumber?.trim())
        .filter((rack): rack is string => Boolean(rack)),
    ),
  ].sort();
  const previousRack = previousRacks.length === 1 ? previousRacks[0] : "";
  const [rackNumber, setRackNumber] = useState("");
  const effectiveRack = rackNumber.trim();

  /**
   * Omborga qo'yishda joy. Buyum ombordan chiqib qaytgan bo'lsa oldingi
   * joyi taklif qilinadi — u band bo'lishi mumkin, shuning uchun «yangi
   * joy» ham bir bosishda.
   */
  const previousWarehouse = warehouseOriginSlot(
    order.previousWarehouseLocation,
  );
  const [warehouseLocation, setWarehouseLocation] = useState("");
  const effectiveWarehouse = warehouseLocation.trim();
  const [note, setNote] = useState("");
  const [category, setCategory] = useState<RewashCategory | "">("");
  const [extraCategories, setExtraCategories] = useState<RewashCategory[]>([]);
  const [expectedAt, setExpectedAt] = useState("");
  const [advanceOpen, setAdvanceOpen] = useState(false);
  const [editingAdvanceId, setEditingAdvanceId] = useState<string | null>(null);
  const [advanceMode, setAdvanceMode] = useState<AdvanceDialogMode>("full");
  const [cancelAdvanceOpen, setCancelAdvanceOpen] = useState<
    null | "cash" | "online"
  >(null);
  const [receiptUrl, setReceiptUrl] = useState<string | null>(null);
  /** Avansni tahrirlashda — kartaga o'tkazma qaysi kartaga. */
  const [advanceCardId, setAdvanceCardId] = useState<string | null>(null);
  const advanceForm = useForm<AdvanceFormData>({
    defaultValues: {
      lines: [],
      amount: "",
      paymentMethod: "cash",
    },
  });
  const advancePaymentMethod = useWatch({
    control: advanceForm.control,
    name: "paymentMethod",
  });
  const { submitCount: advanceSubmitCount } = useFormState({
    control: advanceForm.control,
  });
  const advanceRemaining = resolveAdvanceRemaining(
    order.totalAmount,
    order.paidAmount,
    orderItemsForPricingCheck(order.items ?? []),
  );
  // Onlayn Click: oynaning BITTA asosiy tugmasi (naqdni saqlash / havola).
  const onlineAdvance = useOnlineAdvance(order.id, advanceRemaining);
  const advanceChannel = useWatch({ control: advanceForm.control, name: "channel" });
  const advanceWindow = customerWaiting || customerIntake;
  // Qaysi avans tugmasi chiqishi — web/mobil, haydovchi/sex uchun bitta qoida.
  const advanceActions = resolveAdvanceActions({
    onlineClick,
    window: canCollectOrderAdvance(role) && advanceWindow && hasItems,
    hasAdvance: !!order.hasAdvance,
    pendingAdvance: !!order.pendingAdvance,
    pendingOnlineAdvance: !!order.pendingOnlineAdvance,
    remaining: advanceRemaining,
    pricingIncomplete: isOrderPricingIncomplete(
      orderItemsForPricingCheck(order.items ?? []),
    ),
  });
  const canEditAdvance = advanceActions.edit;
  /**
   * Sexdagi joy. `null` = odam hali tanlamagan — bunda tezkor/shoshilinch
   * buyurtmaga «tezkor uchun» ajratilgan joylardan eng bo'shi taklif
   * qilinadi. Majburiy emas: boshqa joyni tanlasa ham bo'ladi.
   */
  const [intakeLocation, setIntakeLocation] = useState<string | null>(null);
  const { data: intakeMap } = useIntakeLocations();
  const needsFastIntake = order.orderType === "express" || order.isUrgent;
  const intakeSuggestion = needsFastIntake
    ? suggestExpressSlot(intakeMap)
    : "";
  const effectiveIntakeLocation = intakeLocation ?? intakeSuggestion ?? "";
  const [lines, setLines] = useState([createPickupLine()]);
  const [evidenceItem, setEvidenceItem] = useState<
    NonNullable<IntakeOrder["items"]>[number] | null
  >(null);
  const [defectPhotos, setDefectPhotos] = useState<string[]>([]);
  const [defectNote, setDefectNote] = useState("");

  /*
   * Joy QABUL HUDUDI bo‘yicha so‘raladi, bo‘lim bo‘yicha emas: gilam va parda
   * bitta umumiy qabul joyida bo‘lsa — bitta maydon. Bo‘limlarning qabul
   * hududi turlicha (yoki o‘z hududi) bo‘lsagina — har hududga alohida.
   * «So‘ralmaydi» bo‘limning buyumi maydon chiqarmaydi.
   */
  const areaGroups = useMemo(() => {
    const groups = new Map<
      string,
      { id: string; name: string | null; mode: string; count: number }
    >();
    for (const item of order.items ?? []) {
      if (item.itemStatus !== "pending_intake" && item.itemStatus !== "pending")
        continue;
      // Eski javob (hudud yo‘q) — «Umumiy», rejim korxona sozlamasidan.
      const area =
        item.intakeArea === undefined
          ? { id: "default", name: null, mode: "inherit" }
          : item.intakeArea;
      if (!area) continue;
      const prev = groups.get(area.id);
      groups.set(area.id, {
        id: area.id,
        name: area.id === "default" ? null : area.name,
        mode: area.mode,
        count: (prev?.count ?? 0) + 1,
      });
    }
    return [...groups.values()].filter((g) => g.mode !== "off");
  }, [order.items]);
  const splitByArea =
    areaGroups.length > 1 ||
    (areaGroups.length === 1 && areaGroups[0].id !== "default");
  const groupRequired = (g: (typeof areaGroups)[number]) =>
    g.mode === "inherit" ? locationRequired : g.mode === "required";
  const [areaLocations, setAreaLocations] = useState<Record<string, string>>(
    {},
  );

  const locationMissing = splitByArea
    ? areaGroups.some(
        (g) => groupRequired(g) && !(areaLocations[g.id] ?? "").trim(),
      )
    : locationRequired && !effectiveIntakeLocation.trim();

  /*
   * «Sexdagi joy» faqat buyum SEXDA qoladigan taqdirda so'raladi:
   *
   *   • qayta yuvishga  → buyum yuvish navbatida sexda turadi ✓
   *   • omborga qo'yish → joyni keyinroq OMBOR xodimi kiritadi, bu yerda
   *     «Sexdagi joy» so'rash chalkashtiradi (tanlov «Omborga qo'yish»
   *     bo'lsa-yu, savol sex haqida bo'lsa) ✗
   *   • qayta yetkazish → javon alohida so'raladi (yuqoridagi tanlov) ✗
   *
   * MAJBURIYLIK ham shu qoidaga ergashadi: ko'rinmaydigan maydon tugmani
   * o'chirib qo'ysa, sabab ekranda ko'rinmay qolardi.
   */
  const dispositionLocationVisible = locationVisible && disposition === "rewash";
  const dispositionLocationMissing =
    dispositionLocationVisible && locationRequired && !effectiveIntakeLocation.trim();
  const rackMissing =
    disposition === "reschedule" &&
    rackVisible &&
    rackRequired &&
    !effectiveRack;
  const warehouseMissing =
    disposition === "storage" && whVisible && whRequired && !effectiveWarehouse;
  const pickupPayload = buildPickupPayloadKeepingItems(lines);
  const canSaveItems = pickupPayload.length > 0;
  // Yopishtirilgan yorlig'i bekor bo'ladigan buyumlar — saqlashdan oldin aytiladi.
  const voidedLabelCount = useMemo(() => {
    const printed = new Set(
      itemLabels?.items.filter((i) => i.printed).map((i) => i.id) ?? [],
    );
    return voidedLabelItemIds(lines, order.items ?? [], printed).length;
  }, [itemLabels, lines, order.items]);

  const handleAccept = async () => {
    if (locationMissing) return;
    // Mijoz kutilmoqda: avval sexga topshirish, keyin joy + qabul
    // (haydovchi «Sexga topshirish» + sex «Qabul qildim» — bir odamda).
    if (customerWaiting) {
      await receiveCustomer.mutateAsync({ orderId: order.id });
    }
    await confirmIntake.mutateAsync({
      orderId: order.id,
      intakeLocation:
        locationVisible && !splitByArea
          ? effectiveIntakeLocation.trim() || undefined
          : undefined,
      areaLocations: splitByArea
        ? Object.fromEntries(
            areaGroups
              .map((g) => [g.id, (areaLocations[g.id] ?? "").trim()])
              .filter(([, place]) => place),
          )
        : undefined,
    });
    setSimpleConfirmOpen(false);
  };

  /** Buyumlarni yozish / tahrirlash (pending da qoralama). */
  const saveCustomerItems = async () => {
    await receiveCustomer.mutateAsync({
      orderId: order.id,
      lines: pickupPayload,
    });
    setConfirmVoidLabels(false);
    setCustomerItemsOpen(false);
    setLines([createPickupLine()]);
  };
  const handleSaveCustomerItems = async () => {
    if (!canSaveItems) return;
    if (voidedLabelCount > 0) {
      setConfirmVoidLabels(true);
      return;
    }
    await saveCustomerItems();
  };

  const openEvidence = (item: NonNullable<IntakeOrder["items"]>[number]) => {
    setEvidenceItem(item);
    setDefectPhotos(item.defectPhotos ?? []);
    setDefectNote(item.defectNote ?? "");
  };

  const saveEvidence = async () => {
    if (!evidenceItem) return;
    await setPickupEvidence.mutateAsync({
      itemId: evidenceItem.id,
      photos: defectPhotos,
      note: defectNote.trim() || undefined,
    });
    setEvidenceItem(null);
  };

  const handleAcceptNotAccepted = async () => {
    if (disposition === "rewash" && !canSubmitRewash(category, note)) return;
    if (dispositionLocationMissing || rackMissing || warehouseMissing) return;
    await confirmIntake.mutateAsync({
      orderId: order.id,
      // Joy faqat «qayta yuvishga» da so'raladi — qolganida buyum sexda
      // qolmaydi (omborga ketadi yoki javonga qo'yiladi).
      intakeLocation: dispositionLocationVisible
        ? effectiveIntakeLocation.trim() || undefined
        : undefined,
      disposition,
      category: disposition === "rewash" ? category : undefined,
      extraCategories:
        disposition === "rewash" && extraCategories.length
          ? extraCategories
          : undefined,
      note: note.trim() || undefined,
      expectedRetrievalAt:
        disposition === "storage" ? expectedAt || undefined : undefined,
      // Qayta yetkazish — buyum qaysi javonga qo'yildi. Eski javon
      // ishonchsiz: buyum mashinaga chiqib qaytgan.
      rackNumber:
        disposition === "reschedule" && rackVisible
          ? effectiveRack || undefined
          : undefined,
      // Joy kiritilsa buyum darrov omborga joylashadi; bo'sh qolsa
      // avvalgidek «omborga qo'yish kutilmoqda» bo'ladi.
      warehouseLocation:
        disposition === "storage" && whVisible
          ? effectiveWarehouse || undefined
          : undefined,
    });
    setDispositionConfirmOpen(false);
    setDispositionOpen(false);
  };

  const orderLabel = `№ ${order.orderNumber}`;
  const customerLabel = order.customer?.fullName ?? "—";
  const simpleConfirmTitle = customerWaiting
    ? t("tasks.confirm.intakeCustomerTitle")
    : reason === "rework"
      ? t("tasks.confirm.intakeReworkTitle")
      : t("tasks.confirm.intakePickupTitle");
  const simpleConfirmDesc = customerWaiting
    ? t("tasks.confirm.intakeCustomerDesc", {
        order: orderLabel,
        customer: customerLabel,
      })
    : reason === "rework"
      ? t("tasks.confirm.intakeReworkDesc", {
          order: orderLabel,
          customer: customerLabel,
        })
      : t("tasks.confirm.intakePickupDesc", {
          order: orderLabel,
          customer: customerLabel,
        });

  const openItemsEditor = () => {
    setLines(pickupLinesFromItems(order.items ?? []));
    setCustomerItemsOpen(true);
  };

  const acceptBusy =
    confirmIntake.isPending || receiveCustomer.isPending || labelsBlocked;

  const openAdvance = (edit = false, mode: AdvanceDialogMode = "full") => {
    if (edit && order.pendingAdvance) {
      setEditingAdvanceId(order.pendingAdvance.id);
      setAdvanceMode("full");
      advanceForm.reset({
        lines: [],
        amount: String(Number(order.pendingAdvance.amount) || ""),
        paymentMethod: onlineClick
          ? "cash"
          : order.pendingAdvance.paymentMethod || "cash",
      });
      setReceiptUrl(order.pendingAdvance.receiptUrl ?? null);
      setAdvanceCardId(order.pendingAdvance.placeId ?? null);
    } else {
      setEditingAdvanceId(null);
      setAdvanceMode(mode);
      onlineAdvance.reset();
      advanceForm.reset({
        lines: defaultAdvanceTenderLines(
          advanceRemaining,
          onlineClick || mode !== "full",
        ),
        amount: "",
        paymentMethod: "cash",
      });
      setReceiptUrl(null);
    }
    setAdvanceOpen(true);
  };

  const submitAdvance = async (data: AdvanceFormData) => {
    if (editingAdvanceId) {
      const amount = toNumberValue(data.amount) ?? 0;
      if (amount <= 0) return;
      if (data.paymentMethod !== "cash" && !receiptUrl?.trim()) {
        advanceForm.setError("root", {
          message: t("payment.tender.receiptRequired"),
        });
        return;
      }
      const receipt =
        data.paymentMethod !== "cash" ? (receiptUrl ?? undefined) : undefined;
      await updateAdvance.mutateAsync({
        paymentId: editingAdvanceId,
        amount,
        paymentMethod: data.paymentMethod,
        receiptUrl: receipt,
        placeId: data.paymentMethod === "click" ? advanceCardId : null,
      });
    } else if (onlineClick) {
      const outcome = await onlineAdvance.submit(data, (message) =>
        advanceForm.setError("advanceAmount", { message }),
      );
      if (outcome.kind === "stay") return;
      if (outcome.kind === "cash") {
        await collectAdvance.mutateAsync({
          orderId: order.id,
          lines: outcome.lines.map((l) => ({
            paymentMethod: l.paymentMethod,
            amount: Number(l.amount),
          })),
        });
      }
    } else {
      const lines = (data.lines ?? [])
        .map((l) => ({
          paymentMethod: l.paymentMethod,
          amount: toNumberValue(l.amount) ?? 0,
          receiptUrl:
            l.paymentMethod !== "cash"
              ? l.receiptUrl || undefined
              : undefined,
          placeId: l.paymentMethod === "click" ? l.placeId || undefined : undefined,
        }))
        .filter((l) => l.amount > 0.01);
      if (lines.length === 0) return;
      if (nonCashTenderMissingReceipt(data.lines ?? [])) {
        advanceForm.setError("lines", {
          message: t("payment.tender.receiptRequired"),
        });
        return;
      }
      await collectAdvance.mutateAsync({
        orderId: order.id,
        lines,
      });
    }
    setAdvanceOpen(false);
    setEditingAdvanceId(null);
    setReceiptUrl(null);
    advanceForm.reset({
      lines: [],
      amount: "",
      paymentMethod: "cash",
    });
  };

  const handleAdvanceReceipt = (file: File) => {
    uploadReceipt.mutate(file, { onSuccess: (url) => setReceiptUrl(url) });
  };

  const secondary: TaskCardSecondaryAction[] = [];
  // Faqat HAYDOVCHI olib kelgan buyurtmada: mijoz o'zi keltirganda
  // buyumlarni qabul qiluvchining o'zi yozadi, nomuvofiqlik bo'lmaydi.
  if (!canAddDefect && order.status === "pending_intake") {
    secondary.push({
      key: "add-extra-items",
      label: t("tasks.intake.extraArrived"),
      icon: PackagePlus,
      onClick: () => {
        setExtraLines([createPickupLine()]);
        setExtraNote("");
        setExtraOpen(true);
      },
      disabled: addExtra.isPending,
    });
  }
  if ((customerWaiting || customerIntake) && hasItems) {
    secondary.push({
      key: "edit-customer-items",
      label: t("tasks.intake.customerEditItems"),
      icon: Pencil,
      onClick: openItemsEditor,
      // `acceptBusy` emas: unda «yorliq skanerlanmagan» ham bor — tahrir esa
      // skanerdan oldin kerak (noto'g'ri yozilgan xizmatni tuzatish).
      disabled: confirmIntake.isPending || receiveCustomer.isPending,
    });
  }
  if (advanceActions.open) {
    const mode = advanceActions.open;
    secondary.push({
      key: "collect-advance",
      label: advanceActions.first
        ? t("tasks.driver.collectAdvance")
        : mode === "cashOnly"
          ? t("tasks.driver.addCashAdvance")
          : mode === "clickOnly"
            ? t("tasks.driver.addClickAdvance")
            : t("tasks.driver.addMoreAdvance"),
      icon: mode === "clickOnly" ? Smartphone : Banknote,
      onClick: () => openAdvance(false, mode),
      disabled: collectAdvance.isPending,
    });
  }
  if (canEditAdvance) {
    secondary.push({
      key: "edit-advance",
      label: onlineClick
        ? t("tasks.driver.editCashAdvance")
        : t("tasks.driver.editAdvance"),
      icon: Pencil,
      onClick: () => openAdvance(true),
      disabled: updateAdvance.isPending,
    });
    secondary.push({
      key: "cancel-advance",
      label: onlineClick
        ? t("tasks.driver.cancelCashAdvance")
        : t("tasks.driver.cancelAdvance"),
      icon: XCircle,
      destructive: true,
      onClick: () => setCancelAdvanceOpen("cash"),
      disabled: cancelAdvance.isPending,
    });
  }
  if (order.pendingOnlineAdvance) {
    secondary.push({
      key: "cancel-online-advance",
      label: t("tasks.driver.cancelOnlineAdvance"),
      icon: XCircle,
      destructive: true,
      onClick: () => setCancelAdvanceOpen("online"),
      disabled: cancelAdvance.isPending,
    });
  }

  const notArrivedDialog = notArrivedItem ? (
    <ConfirmDialog
      open
      onOpenChange={(open) => {
        if (!open) setNotArrivedItem(null);
      }}
      title={t("tasks.intake.notArrivedTitle")}
      description={t("tasks.intake.notArrivedDescription", {
        shortId: notArrivedItem.shortId,
      })}
      confirmLabel={t("tasks.intake.notArrived")}
      confirmVariant="destructive"
      isLoading={notArrived.isPending}
      onConfirm={() =>
        notArrived.mutate(
          { itemId: notArrivedItem.id },
          { onSuccess: () => setNotArrivedItem(null) },
        )
      }
    />
  ) : null;

  let primary: React.ReactNode = null;
  if (customerWaiting && !hasItems) {
    primary = (
      <Button onClick={openItemsEditor} disabled={receiveCustomer.isPending}>
        <Package />
        {t("tasks.intake.customerReceiveTitle")}
      </Button>
    );
  } else if (customerWaiting && hasItems) {
    primary = (
      <Button
        onClick={() => setSimpleConfirmOpen(true)}
        disabled={acceptBusy}
      >
        <PackageCheck />
        {t("tasks.intake.acceptAction")}
      </Button>
    );
  } else if (reason === "not_accepted") {
    primary = (
      <Button
        onClick={() => {
          setDisposition(order.intakeDisposition ?? "storage");
          setNote("");
          setExpectedAt(toDatetimeLocalValue(order.expectedRetrievalAt));
          setDispositionOpen(true);
        }}
        disabled={confirmIntake.isPending || labelsBlocked}
      >
        <PackageCheck />
        {t("tasks.intake.acceptAction")}
      </Button>
    );
  } else {
    primary = (
      <Button
        onClick={() => setSimpleConfirmOpen(true)}
        disabled={confirmIntake.isPending || labelsBlocked}
      >
        <PackageCheck />
        {t("tasks.intake.acceptAction")}
      </Button>
    );
  }

  return (
    <>
      {notArrivedDialog}
      <Card
      className={cn(
        "overflow-hidden",
        orderCardHighlightClass({
          orderType: order.orderType,
          isUrgent: order.isUrgent,
          status: order.status,
        }),
      )}
    >
      <CardHeader className="space-y-3 pb-3">
        <OrderHighlightStrip
          orderType={order.orderType}
          isUrgent={order.isUrgent}
          status={order.status}
          urgentReason={order.urgentReason}
          omitExpress
        />
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="text-base font-normal">
            <TaskCardOrderRef
              orderNumber={order.orderNumber}
              customerName={order.customer?.fullName ?? "—"}
              orderHref={`/orders/${order.id}`}
            />
          </CardTitle>
          <div className="flex flex-wrap items-center gap-2">
            <IntakeIntentBadge
              reason={reason}
              disposition={order.intakeDisposition}
              status={order.status}
              pickupMode={order.pickupMode}
            />
            <DeadlineBadge promisedAt={order.promisedAt} readyAt={order.readyAt} />
            <OrderBadges
              orderType={order.orderType}
              isUrgent={order.isUrgent}
              reason={order.urgentReason}
              status={order.status}
              hideUrgent
            />
            <StatusBadge status={order.status} labels={orderStatus} />
          </div>
        </div>

        <div className="space-y-2">
          <TaskCardPhoneRow phone={order.customer?.phoneNumber} />
          <CustomerLocationLinks address={order.customer?.address} addressOnly />
        </div>

        <InfoPanel>
          {order.driverName ? (
            <InfoRow
              icon={Truck}
              iconTone="blue"
              label={t("common.fields.driver")}
              value={order.driverName}
            />
          ) : null}
          {order.notes ? (
            <InfoRow
              icon={StickyNote}
              iconTone="neutral"
              label={t("common.fields.notes")}
              value={order.notes}
            />
          ) : null}
          {reason === "not_accepted" && order.storageReason ? (
            <InfoRow
              icon={StickyNote}
              iconTone="amber"
              label={t("tasks.warehouse.reasonLabel")}
              value={order.storageReason}
            />
          ) : null}
        </InfoPanel>

        <ItemLabelChecklist orderId={order.id} />

        {hasItems ? (
          <IntakeItemsSummary
            items={[...order.items!].sort((a, b) =>
              a.shortId.localeCompare(b.shortId, undefined, { numeric: true }),
            )}
            title={t("tasks.fields.items")}
            rewashCategories={rewashCategories}
            servicePriceOverrides={order.servicePriceOverrides}
            renderRowActions={(itemId) => {
              const item = order.items?.find((row) => row.id === itemId);
              if (!item) return null;
              const hasEvidence =
                (item.defectPhotos?.length ?? 0) > 0 || !!item.defectNote;
              // Oxirgi qabul kutayotgan buyum bo'lsa server rad etadi
              // (hech narsa kelmagani — boshqa hodisa), tugmani ham
              // ko'rsatmaymiz.
              const pendingCount = (order.items ?? []).filter(
                (row) => row.itemStatus === "pending_intake",
              ).length;
              const canReportMissing =
                !canAddDefect &&
                item.itemStatus === "pending_intake" &&
                pendingCount > 1 &&
                !scannedItemIds.has(item.id);
              return (
                <div className="flex flex-wrap items-center gap-1.5 sm:justify-end">
                  <ItemLabelRowControls
                    orderId={order.id}
                    itemId={item.id}
                    onNotArrived={
                      canReportMissing
                        ? () =>
                            setNotArrivedItem({
                              id: item.id,
                              shortId: item.shortId,
                            })
                        : undefined
                    }
                  />
                  {canAddDefect ? (
                    <HintTooltip label={hasEvidence ? t("orderDetail.correction.editDefect") : t("tasks.driver.addDefect")}>
                      <Button
                        type="button"
                        size="icon"
                        variant={hasEvidence ? "secondary" : "outline"}
                        className="size-8"
                        onClick={() => openEvidence(item)}
                        disabled={setPickupEvidence.isPending}
                        aria-label={
                          hasEvidence
                            ? t("orderDetail.correction.editDefect")
                            : t("tasks.driver.addDefect")
                        }
                      >
                        <Camera className="size-3.5" />
                      </Button>
                    </HintTooltip>
                  ) : null}
                  {canReportMissing && !labelsActive ? (
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-8"
                      onClick={() =>
                        setNotArrivedItem({
                          id: item.id,
                          shortId: item.shortId,
                        })
                      }
                      disabled={notArrived.isPending}
                    >
                      <PackageX className="size-3.5" />
                      {t("tasks.intake.notArrived")}
                    </Button>
                  ) : null}
                </div>
              );
            }}
            footer={
              <TaskCardPricingFooter
                items={order.items!}
                servicePriceOverrides={order.servicePriceOverrides}
                discountType={order.discountType ?? undefined}
                discountPercent={order.discountPercent}
                addonPricing={order.addonPricing}
                addonsAmount={order.addonsAmount}
                discountValue={order.discountValue}
                totalAmount={order.totalAmount}
                paidAmount={order.paidAmount}
                paidCashAmount={order.paidCashAmount}
                paidClickAmount={order.paidClickAmount}
              />
            }
          />
        ) : customerWaiting ? (
          <p className="text-sm text-muted-foreground">
            {t("tasks.intake.customerWaitingHint")}
          </p>
        ) : null}
        {customerWaiting && hasItems ? (
          <p className="text-sm text-muted-foreground">
            {t("tasks.intake.customerReadyHint")}
          </p>
        ) : null}
      </CardHeader>

      {order.pendingOnlineAdvance?.paymentUrl ? (
        <div className="px-4 pb-3">
          <PendingClickPayTrigger
            label={t(clickLinkLabelKey(order.pendingOnlineAdvance, true))}
            paymentUrl={order.pendingOnlineAdvance.paymentUrl}
            amount={order.pendingOnlineAdvance.amount}
            paymentId={order.pendingOnlineAdvance.id}
            orderId={order.id}
            asAdvance
            customerPhone={order.customer?.phoneNumber}
          />
        </div>
      ) : null}

      <TaskCardFooter secondary={secondary} primary={primary} />

      <Dialog
        open={!!evidenceItem}
        onOpenChange={(open) => {
          if (!open) setEvidenceItem(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("tasks.driver.defectDialogTitle")}</DialogTitle>
            <DialogDescription>
              {t("tasks.driver.defectDialogDesc", {
                item: evidenceItem?.shortId ?? "",
              })}
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="space-y-3">
            <div className="space-y-1.5">
              <label className="text-sm font-medium">
                {t("tasks.driver.defectPhotos")}
              </label>
              <MultiImageUpload
                value={defectPhotos}
                onChange={setDefectPhotos}
              />
              <p className="text-xs text-muted-foreground">
                {t("tasks.driver.defectPhotoHint")}
              </p>
            </div>
            <Textarea
              value={defectNote}
              onChange={(e) => setDefectNote(e.target.value)}
              placeholder={t("tasks.driver.defectNotePlaceholder")}
              rows={3}
            />
          </DialogBody>
          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => setEvidenceItem(null)}>
              {t("common.actions.cancel")}
            </Button>
            <Button
              onClick={() => void saveEvidence()}
              disabled={setPickupEvidence.isPending}
            >
              {t("common.actions.save")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={extraOpen}
        onOpenChange={(open) => {
          setExtraOpen(open);
          if (!open) {
            setExtraLines([createPickupLine()]);
            setExtraNote("");
          }
        }}
      >
        <DialogContent className="overflow-x-hidden sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{t("tasks.intake.extraArrivedTitle")}</DialogTitle>
            <DialogDescription>
              {t("tasks.intake.extraArrivedDescription", {
                order: orderLabel,
              })}
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="grid gap-4">
            <PickupLinesEditor
              lines={extraLines}
              services={catalogServices}
              onChange={setExtraLines}
              disabled={addExtra.isPending}
              hideHeader
              servicePriceOverrides={order.servicePriceOverrides}
            />
            <div>
              <Label className="mb-1.5 block">
                {t("tasks.intake.extraArrivedNoteLabel")}
              </Label>
              <Textarea
                value={extraNote}
                onChange={(e) => setExtraNote(e.target.value)}
                placeholder={t("tasks.intake.extraArrivedNotePlaceholder")}
                rows={2}
                maxLength={1000}
                disabled={addExtra.isPending}
              />
            </div>
          </DialogBody>
          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => setExtraOpen(false)}
              disabled={addExtra.isPending}
            >
              {t("common.actions.cancel")}
            </Button>
            <Button
              type="button"
              onClick={() => {
                // Narx ATAYLAB yuborilmaydi — server katalogdan oladi.
                const lines = buildPickupPayload(extraLines).map(
                  ({ serviceId, quantity, width, length, weight }) => ({
                    serviceId,
                    quantity,
                    width,
                    length,
                    weight,
                  }),
                );
                if (!lines.length) return;
                addExtra.mutate(
                  { lines, note: extraNote.trim() || undefined },
                  { onSuccess: () => setExtraOpen(false) },
                );
              }}
              disabled={
                addExtra.isPending || buildPickupPayload(extraLines).length === 0
              }
            >
              {t("tasks.intake.extraArrivedSubmit")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={customerItemsOpen}
        onOpenChange={(open) => {
          setCustomerItemsOpen(open);
          if (!open) setLines([createPickupLine()]);
        }}
      >
        <DialogContent className="overflow-x-hidden sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>
              {t("tasks.intake.customerReceiveTitle")}
            </DialogTitle>
            <DialogDescription>
              {t("tasks.intake.customerReceiveDesc", {
                order: orderLabel,
                customer: customerLabel,
              })}
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="grid gap-4">
            <PickupLinesEditor
              lines={lines}
              services={catalogServices}
              onChange={setLines}
              disabled={receiveCustomer.isPending}
              hideHeader
              servicePriceOverrides={order.servicePriceOverrides}
            />
          </DialogBody>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setCustomerItemsOpen(false)}
              disabled={receiveCustomer.isPending}
            >
              {t("common.actions.cancel")}
            </Button>
            <Button
              onClick={() => void handleSaveCustomerItems()}
              disabled={receiveCustomer.isPending || !canSaveItems}
            >
              {receiveCustomer.isPending
                ? t("tasks.intake.customerReceiving")
                : t("tasks.intake.customerReceiveAction")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={confirmVoidLabels}
        onOpenChange={setConfirmVoidLabels}
        title={t("tasks.pickup.voidLabelsTitle", { count: voidedLabelCount })}
        description={t("tasks.pickup.voidLabelsDesc")}
        onConfirm={() => void saveCustomerItems()}
        isLoading={receiveCustomer.isPending}
        confirmLabel={t("tasks.intake.customerReceiveAction")}
        confirmVariant="destructive"
      />

      <Dialog open={dispositionOpen} onOpenChange={setDispositionOpen}>
        <DialogContent className="overflow-x-hidden sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t("tasks.intake.dispositionTitle")}</DialogTitle>
            <DialogDescription>
              {t("tasks.intake.dispositionHint")}
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="grid gap-3">
            {/*
              HAR TANLOVNING MAYDONLARI O'SHA TANLOV ICHIDA ochiladi.
              Ilgari «qayta yetkazish» javoni tanlov tagida, «omborga
              qo'yish» joyi esa umumiy «Izoh» dan KEYIN chiqardi —
              odam qaysi maydon qaysi tanlovga tegishli ekanini
              taxmin qilishga majbur bo'lardi. Endi qoida bitta:
              tanlangan variant ochiladi va so'raladigan hamma narsa
              aynan o'sha kartaning ichida turadi.
            */}
            <div className="grid gap-2">
              {(
                [
                  { value: "storage", icon: Inbox },
                  { value: "rewash", icon: RefreshCw },
                  { value: "reschedule", icon: Truck },
                ] as { value: Disposition; icon: typeof Inbox }[]
              ).map(({ value, icon: Icon }) => {
                const selected = disposition === value;
                return (
                  <div
                    key={value}
                    className={cn(
                      "overflow-hidden rounded-xl border transition-colors",
                      selected
                        ? "border-primary/70 bg-primary/[0.04]"
                        : "border-border/60 hover:border-border hover:bg-muted/40",
                    )}
                  >
                    <button
                      type="button"
                      onClick={() => setDisposition(value)}
                      aria-pressed={selected}
                      className="flex w-full items-start gap-3 px-3 py-2.5 text-left"
                    >
                      <span
                        className={cn(
                          "mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg transition-colors",
                          selected
                            ? "bg-primary text-primary-foreground"
                            : "bg-muted text-muted-foreground",
                        )}
                      >
                        <Icon className="size-4" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-sm font-medium leading-snug">
                          {t(`tasks.intake.disposition.${value}.label`)}
                        </span>
                        <span className="mt-0.5 block text-xs leading-relaxed text-muted-foreground">
                          {t(`tasks.intake.disposition.${value}.hint`)}
                        </span>
                      </span>
                      {selected ? (
                        <Check className="mt-1 size-4 shrink-0 text-primary" />
                      ) : null}
                    </button>

                    {selected ? (
                      <div className="space-y-3 border-t border-primary/20 px-3 pb-3 pt-3">
                        {/*
                          OMBORGA QO'YISH — joy shu yerda so'raladi: qabul
                          qiluvchi gilamni qo'lida ushlab turibdi va qaysi
                          javonga qo'yishini biladi. Ombordan chiqib qaytgan
                          buyumda oldingi joy taklif qilinadi (band bo'lishi
                          mumkin, shuning uchun majburlanmaydi).
                        */}
                        {value === "storage" ? (
                          <>
                            {whVisible ? (
                              <DispositionField
                                label={t(
                                  "orderDetail.physicalLocationLabels.warehouse_location",
                                )}
                                required={whRequired}
                              >
                                <WarehouseLocationPicker
                                  value={warehouseLocation}
                                  onChange={setWarehouseLocation}
                                  suggestion={previousWarehouse ?? undefined}
                                  suggestionHint={
                                    previousWarehouse
                                      ? t("rackPicker.previousHint", {
                                          code: previousWarehouse,
                                        })
                                      : undefined
                                  }
                                />
                              </DispositionField>
                            ) : null}
                            <DispositionField
                              label={t("tasks.warehouse.expectedLabel")}
                            >
                              <Input
                                type="datetime-local"
                                value={expectedAt}
                                onChange={(e) => setExpectedAt(e.target.value)}
                              />
                            </DispositionField>
                          </>
                        ) : null}

                        {/*
                          QAYTA YETKAZISH — buyum qaysi javonga qo'yildi.
                          Eski javon ishonchsiz: buyum mashinaga chiqib
                          qaytgan, joyi band bo'lishi mumkin.
                        */}
                        {value === "reschedule" && rackVisible ? (
                          <DispositionField
                            label={t("tasks.intake.rackTitle")}
                            required={rackRequired}
                          >
                            <RackPicker
                              value={rackNumber}
                              onChange={setRackNumber}
                              suggestion={previousRack}
                              suggestionHint={
                                previousRack
                                  ? t("rackPicker.previousHint", {
                                      code: previousRack,
                                    })
                                  : undefined
                              }
                            />
                            {previousRacks.length > 1 ? (
                              <p className="text-xs leading-relaxed text-muted-foreground">
                                {t("tasks.intake.rackPreviousMany", {
                                  places: previousRacks.join(", "),
                                })}
                              </p>
                            ) : null}
                          </DispositionField>
                        ) : null}

                        {/*
                          Izoh har tanlovda bor — qayta yuvishda u sabab
                          maydonlari bilan birga keladi, qolganida alohida.
                        */}
                        {value === "rewash" ? (
                          <>
                            <RewashCategoryFields
                              category={category}
                              extraCategories={extraCategories}
                              note={note}
                              onCategoryChange={setCategory}
                              onExtraChange={setExtraCategories}
                              onNoteChange={setNote}
                            />
                            {/*
                              «Sexdagi joy» faqat shu taqdirda so'raladi —
                              boshqasida buyum sexda qolmaydi. Ilgari u
                              tasdiqlash oynasida, ya'ni KEYINGI modalda
                              chiqardi: odam tanlovni qilib bo'lgach yana
                              bir maydonga duch kelardi.
                            */}
                            {locationVisible ? (
                              <DispositionField
                                label={t("tasks.intake.locationLabel")}
                                required={locationRequired}
                              >
                                <IntakeLocationPicker
                                  value={effectiveIntakeLocation}
                                  onChange={setIntakeLocation}
                                  suggestion={intakeSuggestion}
                                  suggestionHint={
                                    intakeSuggestion
                                      ? t("rackPicker.expressSuggested", {
                                          code: intakeSuggestion,
                                        })
                                      : undefined
                                  }
                                />
                              </DispositionField>
                            ) : null}
                          </>
                        ) : (
                          <DispositionField
                            label={t("tasks.warehouse.returnNoteLabel")}
                          >
                            <Textarea
                              rows={2}
                              placeholder={
                                value === "storage"
                                  ? t("tasks.warehouse.reasonPlaceholder")
                                  : t("tasks.warehouse.returnNotePlaceholder")
                              }
                              value={note}
                              onChange={(e) => setNote(e.target.value)}
                            />
                          </DispositionField>
                        )}
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          </DialogBody>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDispositionOpen(false)}>
              {t("common.actions.cancel")}
            </Button>
            <Button
              onClick={() => {
                if (
                  disposition === "rewash" &&
                  !canSubmitRewash(category, note)
                ) {
                  return;
                }
                setDispositionConfirmOpen(true);
              }}
              disabled={
                (disposition === "rewash" &&
                  !canSubmitRewash(category, note)) ||
                dispositionLocationMissing ||
                rackMissing ||
                warehouseMissing
              }
            >
              {t("tasks.intake.acceptAction")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={simpleConfirmOpen}
        onOpenChange={setSimpleConfirmOpen}
        title={simpleConfirmTitle}
        description={simpleConfirmDesc}
        onConfirm={() => void handleAccept()}
        isLoading={acceptBusy}
        confirmLabel={t("tasks.intake.acceptAction")}
        confirmVariant="default"
        confirmDisabled={locationMissing}
      >
        {splitByArea ? (
          <div className="space-y-3">
            {areaGroups.length > 1 ? (
              <p className="text-xs text-muted-foreground">
                {t("tasks.intake.lineLocationsHint")}
              </p>
            ) : null}
            {areaGroups.map((group) => (
              <div key={group.id} className="space-y-1.5">
                <p className="text-sm font-medium">
                  {group.name ?? t("tasks.intake.locationLabel")}
                  <span className="font-normal text-muted-foreground">
                    {" · "}
                    {t("tasks.intake.areaItemCount", { count: group.count })}
                  </span>
                  {groupRequired(group) ? (
                    <span className="text-destructive"> *</span>
                  ) : null}
                </p>
                <IntakeLocationPicker
                  areaId={group.id}
                  value={areaLocations[group.id] ?? ""}
                  onChange={(place) =>
                    setAreaLocations((prev) => ({
                      ...prev,
                      [group.id]: place,
                    }))
                  }
                />
              </div>
            ))}
          </div>
        ) : locationVisible ? (
          <div className="space-y-1.5">
            <p className="text-sm font-medium">
              {t("tasks.intake.locationLabel")}
              {locationRequired ? (
                <span className="text-destructive"> *</span>
              ) : null}
            </p>
            <IntakeLocationPicker
              value={effectiveIntakeLocation}
              onChange={setIntakeLocation}
              suggestion={intakeSuggestion}
              suggestionHint={
                intakeSuggestion
                  ? t("rackPicker.expressSuggested", { code: intakeSuggestion })
                  : undefined
              }
            />
            <p className="text-xs text-muted-foreground">
              {t("tasks.intake.locationHint")}
            </p>
          </div>
        ) : null}
      </ConfirmDialog>

      <ConfirmDialog
        open={dispositionConfirmOpen}
        onOpenChange={setDispositionConfirmOpen}
        title={t("tasks.confirm.intakeNotAcceptedTitle")}
        description={t("tasks.confirm.intakeNotAcceptedDesc", {
          order: orderLabel,
          customer: customerLabel,
          disposition: t(`tasks.intake.disposition.${disposition}.label`),
          intent: intakeIntent
            ? t(`tasks.intake.intent.${intakeIntent}`)
            : t("tasks.intake.intent.unknown"),
        })}
        onConfirm={() => void handleAcceptNotAccepted()}
        isLoading={confirmIntake.isPending}
        confirmLabel={t("tasks.intake.acceptAction")}
        confirmVariant="default"
        // Maydonlar oldingi oynada — bu yerda bloklash tuzatib bo'lmaydigan
        // o'lik tugma yasagan bo'lardi.
        confirmDisabled={false}
      >
      </ConfirmDialog>

      <FormDialog
        open={advanceOpen}
        onOpenChange={setAdvanceOpen}
        title={
          editingAdvanceId
            ? onlineClick
              ? t("tasks.driver.editCashAdvance")
              : t("tasks.driver.editAdvance")
            : advanceMode === "cashOnly"
              ? t("tasks.driver.addCashAdvanceTitle")
              : advanceMode === "clickOnly"
                ? t("tasks.driver.addClickAdvanceTitle")
                : t("tasks.driver.advanceDialogTitle")
        }
        description={
          editingAdvanceId
            ? t("tasks.driver.advanceDialogDescription")
            : advanceMode === "cashOnly"
              ? t("tasks.driver.addCashAdvanceDesc")
              : advanceMode === "clickOnly"
                ? t("tasks.driver.addClickAdvanceDesc")
                : t("tasks.driver.advanceDialogDescription")
        }
        form={advanceForm}
        onSubmit={submitAdvance}
        submitLabel={
          editingAdvanceId
            ? t("common.actions.save")
            : !onlineClick
              ? t("tasks.driver.collectAdvance")
              : onlineAdvance.link
                ? t("tasks.driver.advanceDone")
                : advanceMode === "clickOnly" || advanceChannel === "click"
                  ? t("payment.clickOnline.createLink")
                  : advanceMode === "cashOnly"
                    ? t("tasks.driver.addCashAdvance")
                    : t("tasks.driver.saveCashAdvance")
        }
        loadingLabel={t("tasks.driver.paymentSubmitting")}
        isSubmitting={
          collectAdvance.isPending ||
          updateAdvance.isPending ||
          onlineAdvance.isPending
        }
      >
        {Number(order.advanceTotal ?? 0) > 0 ? (
          <p className="rounded-md bg-muted px-3 py-2 text-sm">
            {t("tasks.driver.advanceCollectedLabel")}:{" "}
            <span className="font-semibold">
              {formatMoney(order.advanceTotal ?? "0")}
            </span>
          </p>
        ) : null}
        {editingAdvanceId ? (
          <>
            <FormInput<AdvanceFormData>
              name="amount"
              label={t("common.fields.paymentAmount")}
              money
            />
            <FormSelect<AdvanceFormData>
              name="paymentMethod"
              label={t("common.fields.paymentMethod")}
              options={
                onlineClick
                  ? paymentMethods.filter((m) => m.value === "cash")
                  : [...paymentMethods]
              }
            />
            {advancePaymentMethod !== "cash" && (
              <CardPicker value={advanceCardId} onChange={setAdvanceCardId} />
            )}
            {advancePaymentMethod !== "cash" && (
              <div className="space-y-1.5">
                <label className="text-sm font-medium">
                  {t("tasks.driver.receiptLabel")}
                </label>
                <ImageUpload
                  value={receiptUrl}
                  isUploading={uploadReceipt.isPending}
                  onFileSelected={handleAdvanceReceipt}
                  onRemove={() => setReceiptUrl(null)}
                  hint={t("tasks.driver.receiptHint")}
                  compact
                />
                {advanceSubmitCount > 0 &&
                advancePaymentMethod !== "cash" &&
                !receiptUrl?.trim() ? (
                  <p className="text-xs text-destructive">
                    {t("payment.tender.receiptRequired")}
                  </p>
                ) : null}
              </div>
            )}
          </>
        ) : (
          <AdvanceCollectFields
            orderId={order.id}
            remaining={advanceRemaining}
            disabled={collectAdvance.isPending || updateAdvance.isPending}
            cashHandoverHint={t("tasks.driver.cashHandoverHint")}
            sessionKey={advanceOpen}
            mode={advanceMode}
            link={onlineAdvance.link}
            onLinkChange={onlineAdvance.setLink}
            customerPhone={order.customer?.phoneNumber}
          />
        )}
      </FormDialog>

      <ConfirmDialog
        open={cancelAdvanceOpen !== null}
        onOpenChange={(open) => {
          if (!open) setCancelAdvanceOpen(null);
        }}
        title={
          cancelAdvanceOpen === "online"
            ? t("tasks.driver.cancelOnlineAdvanceTitle")
            : onlineClick
              ? t("tasks.driver.cancelCashAdvanceTitle")
              : t("tasks.driver.cancelAdvanceTitle")
        }
        description={
          cancelAdvanceOpen === "online"
            ? t("tasks.driver.cancelOnlineAdvanceDesc")
            : onlineClick
              ? t("tasks.driver.cancelCashAdvanceDesc")
              : t("tasks.driver.cancelAdvanceDesc")
        }
        onConfirm={() => {
          const id =
            cancelAdvanceOpen === "online"
              ? order.pendingOnlineAdvance?.id
              : order.pendingAdvance?.id;
          if (id) {
            cancelAdvance.mutate(id, {
              onSuccess: () => setCancelAdvanceOpen(null),
            });
          }
        }}
        isLoading={cancelAdvance.isPending}
        confirmLabel={
          cancelAdvanceOpen === "online"
            ? t("tasks.driver.cancelOnlineAdvance")
            : onlineClick
              ? t("tasks.driver.cancelCashAdvance")
              : t("tasks.driver.cancelAdvance")
        }
      />
      </Card>
    </>
  );
}
