import { useMemo, useState, type ReactNode } from "react";
import { Link } from "react-router-dom";
import { Printer } from "lucide-react";
import {
  RefreshCw,
  CalendarCheck,
  Timer,
  History,
  Droplets,
  Package,
  Pencil,
  Ruler,
  Percent,
  StickyNote,
  Undo2,
} from "lucide-react";
import {
  type QueueItem,
  suggestExpressSlot,
  useDryingLocations,
  useMeasureAndWash,
  useJoinWash,
  useApproveWasher,
  useRejectWasher,
  useCompleteWash,
  useUndoWashStart,
  useUndoWashComplete,
  useCancelWashJoin,
  useStartPackaging,
  useCompletePackaging,
  useUndoPackagingStart,
  useUndoPackagingComplete,
  useCancelPackagingJoin,
  useJoinPackaging,
  useApprovePackager,
  useRejectPackager,
  useRewashItem,
  useOrderFormData,
  formatShortId,
  physicalLocationIcon,
  resolveQueueOrderProgressView,
  resolveQueueLaborSide,
} from "@/modules/orders";
import { OrderItemProgress } from "@/components/orders/OrderItemProgress";
import {
  collectItemPhysicalLocations,
  physicalLocationLabelKey,
  type PhysicalLocationCode,
} from "@/modules/orders/utils/physical-locations";
import { useOnValueChange } from "@/hooks/useOnValueChange";
import { ChoiceRow, InfoCallout, MultiImageUpload } from "@/components/common";
import {
  resolveItemProcessMinutes,
  formatDurationMinutes,
} from "@/lib/stage-duration";
import { DefectView } from "@/components/orders/DefectView";
import { TeamShareList } from "@/components/orders/TeamShareList";
import { OrderHighlightStrip } from "@/components/orders/OrderHighlightStrip";
import { DeadlineBadge } from "@/components/orders/DeadlineBadge";
import {
  AreaSlotPicker,
} from "@/components/orders/SlotPicker";
import { RewashCategoryFields } from "@/components/orders/RewashCategoryFields";
import { canSubmitRewash } from "@/components/orders/rewash-submit";
import type { RewashCategory } from "@/modules/orders/rewash-categories";
import { formatRewashDisplay } from "@/modules/orders/format-rewash";
import { RewashHistoryDialog } from "@/components/orders/RewashHistoryDialog";
import { WasherManagerDialog } from "@/components/orders/WasherManagerDialog";
import { TeamShareFields } from "@/components/orders/TeamShareFields";
import {
  equalPercents,
  sharesSumOk,
  percentSum,
  toSharePayload,
  type PercentMap,
} from "@/components/orders/team-shares";
import { normalizeNumberInputValue } from "@/lib/number-format";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { MoneyInput } from "@/components/ui/money-input";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { ConfirmDialog } from "@/components/common/ConfirmDialog";
import { SearchableMultiSelect } from "@/components/ui/searchable-multi-select";
import {
  cn,
  orderCardHighlightClass,
  formatMeasureValue,
  formatMoney,
  toNumberValue,
} from "@/lib/utils";
import { Badge } from "@/components/ui/badge";
import { resolveCatalogUnitPrice, isUnitPriceAboveAgreed, priceBreakdownText, resolveAgreedUnitPrice, needsPhysicalMeasure } from "@/lib/order-pricing";
import { placeWithArea } from "@/modules/orders/utils/physical-locations";
import { useTranslation, useFormatDate } from "@/i18n";
import { usePrintLocale } from "@/components/item-labels/use-print-locale";
import { useCompanyFieldRules } from "@/modules/companies";
import {
  COMPANY_FIELDS,
  isFieldRequired,
  isFieldVisible,
} from "@/lib/field-rules";
import { useLabels } from "@/i18n/useLabels";
import { useAuthStore } from "@/stores/auth-store";
import {
  RewashBadge,
  WorkLogBadge,
  RewashBanner,
  RewashedBanner,
  InfoRow,
  InfoPanel,
  TaskCardSubject,
  TaskCardOrderRef,
  TaskCardActionPanel,
  TaskCardFormField,
  TaskCardDimensionRow,
  TaskCardNotice,
  TaskCardElapsedRow,
  type InfoIconTone,
  OrderBadges,
} from "./taskCardParts";
import {
  formatItemMeasure,
  formatQueueItemUnitPriceValue,
  queueItemHasCustomPrice,
  queueItemPricedService,
} from "./task-card.utils";
import { useCompanyBranding } from "@/modules/companies";
import { offerFinalLabel, printFinalLabel } from "@/components/item-labels/print-final-label";
import { useLabelGate } from "@/components/item-labels/useLabelGate";
import { ServiceArt } from "@/components/illustrations/ServiceArt";
import { TaskCardFooter, type TaskCardSecondaryAction } from "./TaskCardFooter";
import { DryingPlaceRow } from "./DryingPlace";
import { DryingStatus } from "./DryingStatus";
import { WetTimeFooter } from "./DryingTime";
import { dryingState, dryingTimeKey } from "./drying-state";
import { ItemPathRow } from "./ItemPathRow";
import { ItemPayRow } from "./ItemPayRow";
import { StartReason } from "./StartReason";
import { useNextJob } from "./useNextJob";

export function QueueItemCard({
  item,
  laborRole,
  handPath,
  onStarted,
}: {
  item: QueueItem;
  /** «Qo'limda» — «Tugatib, dazmolni boshlash» dan keyin shu yerga o'tiladi. */
  handPath?: string;
  /** Menejer sahifada yuvish/qadoqlash sifatida ishlaydi. */
  laborRole?: "washer" | "packager";
  /**
   * Ish boshlandi: karta navbatdan chiqib ketadi, sahifa «Yuvilmoqda» /
   * «Qadoqlanmoqda» yorlig'ini ochadi (dazmoldagi bilan bir xil).
   */
  onStarted?: () => void;
}) {
  const { t } = useTranslation();
  const printLocale = usePrintLocale();
  const { orderStatus, serviceUnits, rewashCategories } = useLabels();
  const { formatDateTime } = useFormatDate();
  const user = useAuthStore((s) => s.user);
  const labelGate = useLabelGate();
  const { data: branding } = useCompanyBranding();
  const measureAndWash = useMeasureAndWash();
  const joinWash = useJoinWash();
  const approveWasher = useApproveWasher();
  const rejectWasher = useRejectWasher();
  const completeWash = useCompleteWash();
  const next = useNextJob(handPath);
  const undoWashStart = useUndoWashStart();
  const undoWashComplete = useUndoWashComplete();
  const cancelWashJoin = useCancelWashJoin();
  const startPackaging = useStartPackaging();
  // Vaqti to'lmagan bo'lsa faqat so'raladi — to'xtatilmaydi.
  const dryCheck = dryingState(item.washedAt, item.dryReadyAt, Date.now());
  const stillDrying = dryCheck && !dryCheck.ready ? dryCheck : null;
  const completePackaging = useCompletePackaging();
  const undoPackagingStart = useUndoPackagingStart();
  const undoPackagingComplete = useUndoPackagingComplete();
  const cancelPackagingJoin = useCancelPackagingJoin();
  const joinPackaging = useJoinPackaging();
  const approvePackager = useApprovePackager();
  const rejectPackager = useRejectPackager();
  const rewash = useRewashItem();
  const { data: formData } = useOrderFormData();

  const [width, setWidth] = useState(
    normalizeNumberInputValue(item.width) || "",
  );
  const [length, setLength] = useState(
    normalizeNumberInputValue(item.length) || "",
  );
  // kg xizmatlar uchun vazn (`area` maydonida saqlanadi).
  const [weight, setWeight] = useState(
    item.unitType === "kg" ? normalizeNumberInputValue(item.area) || "" : "",
  );
  const [unitPrice, setUnitPrice] = useState(() =>
    formatQueueItemUnitPriceValue(item),
  );
  /**
   * Javon joyi. `null` = odam hali tanlamagan — bunda buyumning o'z joyi,
   * u ham bo'lmasa BUYURTMANING boshqa buyumi turgan javon taklif qilinadi.
   * Taklif holatda saqlanmaydi: ro'yxat yangilanganda (boshqa buyum
   * qadoqlanganda) taklif ham yangilanishi kerak.
   */
  const [rack, setRackState] = useState<string | null>(null);
  /** Bo'lim bir nechta javon ishlatsa — qaysi biri tanlangan. */
  const [rackAreaSel, setRackAreaSel] = useState<string | null>(null);
  /** `null` = odam hali tanlamagan (javondagi bilan bir xil qoida). */
  const [dryingLocation, setDryingLocation] = useState<string | null>(null);
  const [dryingAreaSel, setDryingAreaSel] = useState<string | null>(null);
  /** «Quruq chiqdi» — quritish o'tkaziladi. Odatda ho'l (egasi, 2026-12-20). */
  const [cameDry, setCameDry] = useState(false);
  /** Shu buyum uchun aytilgan qurish vaqti; `null` — turning odatdagisi. */
  const [dryMinutes, setDryMinutes] = useState<number | null>(null);
  const packRules = useCompanyFieldRules();
  const effectiveRack = rack ?? item.rackNumber ?? item.orderRackNumber ?? "";
  /*
    QURITISH JOYI TAKLIFI. Tartib:
    1) buyumning o'z joyi (qayta ochilganda yo'qolmasin);
    2) buyurtmaning boshqa buyumi quriyotgan joy — birga tursin;
    3) buyurtma TEZKOR yoki SHOSHILINCH bo'lsa — «tezkor uchun»
       belgilangan joylardan eng bo'shi.
    Uchalasi ham majburiy emas: joy to'lgan bo'lsa boshqasi tanlanadi.
  */
  // Joy hududi — buyum bo‘limidan (serverda). `undefined` — eski javob.
  const dryArea = item.dryingArea;
  const rackArea = item.rackArea;
  // Bo'limning hamma joyi (taklif tartibida). Eski javobda — bitta hudud.
  const dryAreas = item.dryingAreas ?? (dryArea ? [dryArea] : []);
  const rackAreas = item.rackAreas ?? (rackArea ? [rackArea] : []);
  /** Tanlangan joy ro'yxatda bo'lmasa (o'chirib qo'yilgan) — birinchisi. */
  const pickArea = (
    areas: { id: string }[],
    ...candidates: Array<string | null | undefined>
  ) =>
    candidates.find((id) => id && areas.some((a) => a.id === id)) ??
    areas[0]?.id ??
    "default";
  const effectiveDryArea = pickArea(
    dryAreas,
    dryingAreaSel,
    item.dryingLocation ? item.dryingAreaId : null,
    item.orderDryingLocation ? item.orderDryingLocationAreaId : null,
  );
  const effectiveRackArea = pickArea(
    rackAreas,
    rackAreaSel,
    item.rackNumber ? item.rackAreaId : null,
    item.orderRackNumber ? item.orderRackNumberAreaId : null,
  );
  const { data: dryingMap } = useDryingLocations(true, dryAreas[0]?.id);
  const needsFastDrying =
    item.orderType === "express" || Boolean(item.orderIsUrgent);
  const effectiveDrying =
    dryingLocation ??
    item.dryingLocation ??
    item.orderDryingLocation ??
    (needsFastDrying ? suggestExpressSlot(dryingMap) : "") ??
    "";
  // Javon raqami — rejimi korxona sozlamasidan (ilgari hammaga majburiy edi).
  // Hudud bo‘lsa rejim o‘shaniki; `null` — bo‘limda so‘ralmaydi.
  // Bir nechta joy bo'lsa: bittasi majburiy bo'lsa joy so'raladi (serverdagi
  // `normalizeAreaPlace` bilan bir xil).
  const rackVisible =
    rackArea === undefined
      ? isFieldVisible(COMPANY_FIELDS.PACKAGING_RACK, packRules)
      : rackAreas.some((a) => a.mode !== "off");
  const rackRequired =
    rackArea === undefined
      ? isFieldRequired(COMPANY_FIELDS.PACKAGING_RACK, packRules)
      : rackAreas.some((a) => a.mode === "required");
  const dryingVisible =
    dryArea === undefined
      ? isFieldVisible(COMPANY_FIELDS.DRYING_LOCATION, packRules)
      : dryAreas.some((a) => a.mode !== "off");
  const dryingRequired =
    dryArea === undefined
      ? isFieldRequired(COMPANY_FIELDS.DRYING_LOCATION, packRules)
      : dryAreas.some((a) => a.mode === "required");
  // Turi quritilmasa va joy ham so'ralmasa — tanlov yo'q, oyna avvalgidek.
  const asksDryness = dryingVisible || Boolean(item.dryingMinutes);
  const needsDryingPlace =
    dryingRequired && !cameDry && !effectiveDrying.trim();
  // «Boshqa» ochilgan, lekin vaqt yozilmagan.
  const needsDryingTime = !cameDry && dryMinutes === 0;
  // Ho'l buyumning keyingi ishi qurigandan keyin: hozir boshlanmaydi.
  const nextJob =
    item.nextJob?.mine && (cameDry || !asksDryness) ? item.nextJob : null;
  /** Promise bilan: boshlangan karta ro'yxatdan chiqadi, `mutate` ning qaytarma chaqiruvi ishlamay qolardi. */
  const started = async (action: Promise<unknown>, close: () => void) => {
    try {
      await action;
    } catch {
      return; // Sababi xabarda chiqdi; oyna ochiq qoladi.
    }
    close();
    onStarted?.();
  };
  const finishWash = async () => {
    const place = cameDry ? "" : effectiveDrying.trim();
    try {
      await completeWash.mutateAsync({
        itemId: item.id,
        dry: cameDry || undefined,
        dryingLocation: place || undefined,
        dryingAreaId: place ? effectiveDryArea : undefined,
        dryingMinutes: cameDry ? undefined : (dryMinutes ?? undefined),
        driesAt:
          cameDry || !asksDryness
            ? undefined
            : place
              ? placeWithArea(
                  place,
                  effectiveDryArea === "default"
                    ? null
                    : dryAreas.find((a) => a.id === effectiveDryArea)?.name,
                )
              : true,
      });
    } catch {
      return false; // Sababi xabarda chiqdi; oyna ochiq qoladi.
    }
    setConfirmCompleteWash(false);
    return true;
  };
  // Oynalarda QAYSI buyum ekani yozilsin: ro'yxatda bir xil gilam ko'p, noto'g'ri
  // kartadagi tugma bosilganini odam faqat shu yerdan biladi (2026-12-22).
  const itemRef = `${item.serviceName}, ${formatShortId(item.shortId)}`;
  // Yuvib bo'lingan buyum qabul joyida emas. Joriy joyi ma'lum bo'lsa faqat o'sha
  // yoziladi; aks holda oxirgi ma'lum joylar qoladi (egasi, 2026-12-15).
  const places = collectItemPhysicalLocations(item, {
    itemStatus: item.itemStatus,
  });
  const currentPlaces = places.filter((p) => p.current);
  const shownPlaces = currentPlaces.length ? currentPlaces : places;
  const onDryer =
    item.itemStatus === "washed" &&
    !item.workLogStatus &&
    Boolean(item.dryReadyAt || item.dryingLocation);
  const setRack = (code: string, areaId?: string) => {
    setRackState(code);
    if (areaId) setRackAreaSel(areaId);
  };
  // «Umumiy»dan boshqa hududda nomi ham — «Quritishdagi joy, Rotor quritish».
  // Bir nechta joyda nomlar guruh sarlavhasida — yorliqda takrorlanmaydi.
  const areaSuffix = (areas: Array<{ id: string; name: string }>) =>
    areas.length === 1 && areas[0].id !== "default" ? `, ${areas[0].name}` : "";
  const [confirmCompleteWash, setConfirmCompleteWash] = useState(false);
  const [confirmRewash, setConfirmRewash] = useState(false);
  // Qayta yuvishga yuborishda sabab + rasm (yuvuvchi/qadoqlovchi).
  const [rewashNote, setRewashNote] = useState("");
  const [rewashCategory, setRewashCategory] = useState<RewashCategory | "">("");
  const [rewashExtra, setRewashExtra] = useState<RewashCategory[]>([]);
  const [rewashPhotos, setRewashPhotos] = useState<string[]>([]);
  const [confirmStartPackaging, setConfirmStartPackaging] = useState(false);
  const [confirmCompletePackaging, setConfirmCompletePackaging] =
    useState(false);
  const [confirmStartWash, setConfirmStartWash] = useState(false);
  const [confirmJoinWash, setConfirmJoinWash] = useState(false);
  const [confirmJoinPackaging, setConfirmJoinPackaging] = useState(false);
  const [confirmUndo, setConfirmUndo] = useState<
    | null
    | "wash_start"
    | "wash_complete"
    | "wash_join"
    | "pack_start"
    | "pack_complete"
    | "pack_join"
  >(null);
  // Yuvish/qadoqlashni boshlashda belgilanadigan yordamchilar + ulush
  const [startHelpers, setStartHelpers] = useState<string[]>([]);
  const [startPackHelpers, setStartPackHelpers] = useState<string[]>([]);
  const [startWashPercents, setStartWashPercents] = useState<PercentMap>({});
  const [startPackPercents, setStartPackPercents] = useState<PercentMap>({});
  // Tahrirlash dialogi (yuvuvchi va qadoqlovchi umumiy)
  const [editOpen, setEditOpen] = useState(false);
  const [editKind, setEditKind] = useState<"washer" | "packager">("washer");
  const [rewashHistoryOpen, setRewashHistoryOpen] = useState(false);

  // Narxning O'ZI o'zgarganda, har yangilanishda emas: ro'yxat har daqiqa
  // yangilanadi va ochiq oynada yozilayotgan narxni o'chirib yuborardi.
  useOnValueChange(formatQueueItemUnitPriceValue(item), setUnitPrice);

  const pricedService = useMemo(() => queueItemPricedService(item), [item]);
  const customUnitPrice = queueItemHasCustomPrice(item);
  const catalogUnitPrice = pricedService
    ? resolveCatalogUnitPrice(pricedService)
    : null;
  const hasAgreedOverride = Boolean(
    item.servicePriceOverrides?.some(
      (o) => o.serviceId === item.serviceId && o.unitPrice,
    ),
  );
  /** Birlik narxiga qo'shilgan ishlar (donasiga olinadigani bu yerda emas). */
  const unitWorks = (item.works ?? []).filter((w) => w.per !== "piece");
  const isWasher =
    laborRole === "washer" ||
    (laborRole == null && user?.role === "washer");
  const isAdmin = user?.role === "company_admin";
  const agreedUnitPrice = useMemo(
    () => resolveAgreedUnitPrice(item.serviceId, item.servicePriceOverrides),
    [item.serviceId, item.servicePriceOverrides],
  );
  const restrictAgreedPrice =
    isWasher && !isAdmin;
  const unitPriceAboveAgreed =
    restrictAgreedPrice &&
    isUnitPriceAboveAgreed(
      unitPrice,
      item.serviceId,
      item.servicePriceOverrides,
    );
  const unitPriceAboveAgreedMessage =
    unitPriceAboveAgreed && agreedUnitPrice != null
      ? t("tasks.queue.unitPriceAboveAgreed", {
          price: formatMoney(agreedUnitPrice),
        })
      : null;

  const isPackager =
    laborRole === "packager" ||
    (laborRole == null && user?.role === "packager");
  const orderProgressView = resolveQueueOrderProgressView(
    item.orderItemProgress,
    resolveQueueLaborSide(
      item.itemStatus,
      laborRole ??
        (isWasher ? "washer" : isPackager ? "packager" : undefined),
    ),
  );
  const canManageWashers =
    isAdmin || (isWasher && item.isLead);
  const canManagePackagers =
    isAdmin || (isPackager && item.isPackLead);
  const washerOptions = (formData?.washers ?? []).filter(
    (w) => w.id !== item.leadWasherId && w.id !== user?.id,
  );
  const washerSelectOptions = washerOptions.map((w) => ({
    value: w.id,
    label: w.fullName,
  }));
  const packagerOptions = (formData?.packagers ?? []).filter(
    (p) => p.id !== item.leadPackagerId && p.id !== user?.id,
  );
  const packagerSelectOptions = packagerOptions.map((p) => ({
    value: p.id,
    label: p.fullName,
  }));

  // Boshlashdagi jamoa: yetakchi (joriy xodim) + yordamchilar.
  const userId = user?.id;
  const washStartTeamIds = useMemo(
    () => (userId ? [userId, ...startHelpers] : [...startHelpers]),
    [userId, startHelpers],
  );
  const packStartTeamIds = useMemo(
    () => (userId ? [userId, ...startPackHelpers] : [...startPackHelpers]),
    [userId, startPackHelpers],
  );

  // Jamoa tarkibi o'zgarsa — ulushlar tengdan qayta boshlanadi.
  useOnValueChange(washStartTeamIds.join("|"), () =>
    setStartWashPercents(equalPercents(washStartTeamIds)),
  );
  useOnValueChange(packStartTeamIds.join("|"), () =>
    setStartPackPercents(equalPercents(packStartTeamIds)),
  );

  const washStartRows = useMemo(
    () =>
      washStartTeamIds.map((id) => ({
        workerId: id,
        isLead: id === user?.id,
        fullName:
          id === user?.id
            ? (user?.fullName ?? t("tasks.washers.lead"))
            : (formData?.washers.find((w) => w.id === id)?.fullName ?? "—"),
      })),
    [washStartTeamIds, user?.id, user?.fullName, formData?.washers, t],
  );
  const packStartRows = useMemo(
    () =>
      packStartTeamIds.map((id) => ({
        workerId: id,
        isLead: id === user?.id,
        fullName:
          id === user?.id
            ? (user?.fullName ?? t("tasks.washers.lead"))
            : (formData?.packagers.find((p) => p.id === id)?.fullName ?? "—"),
      })),
    [packStartTeamIds, user?.id, user?.fullName, formData?.packagers, t],
  );

  const washStartSharesOk =
    startHelpers.length === 0 ||
    sharesSumOk(percentSum(washStartTeamIds, startWashPercents));
  const packStartSharesOk =
    startPackHelpers.length === 0 ||
    sharesSumOk(percentSum(packStartTeamIds, startPackPercents));

  const washMeasureOk = useMemo(() => {
    if (item.unitType === "sq_meter") {
      const w = toNumberValue(width);
      const l = toNumberValue(length);
      if (w && l && w > 0 && l > 0) return true;
      return !needsPhysicalMeasure("sq_meter", item.area);
    }
    if (item.unitType === "kg") {
      const kg = toNumberValue(weight);
      if (kg && kg > 0) return true;
      return !needsPhysicalMeasure("kg", item.area);
    }
    return true;
  }, [item.unitType, item.area, width, length, weight]);

  const measurePreview = useMemo(() => {
    if (item.unitType !== "sq_meter") return null;
    const w = toNumberValue(width);
    const l = toNumberValue(length);
    if (!w || !l) return null;
    const area = formatMeasureValue(String(w * l));
    return area ? `${t("common.fields.area")}: ${area} m²` : null;
  }, [item.unitType, width, length, t]);

  const unitLabel = item.unitType ? serviceUnits[item.unitType] : null;
  // "Bajarilgan" tarixidan kelgan yozuv (bajarilgan ish jurnali). Bunda harakat
  // tugmalari ko'rsatilmaydi — buyumning joriy holati QUEUED (qayta yuvish) bo'lsa ham.
  const isWorkLogEntry = !!item.workLogStatus;
  const actingAsWasher = isWasher && !isWorkLogEntry;
  const actingAsPackager = isPackager && !isWorkLogEntry;
  const displayWashers = useMemo(() => {
    if (item.washers?.length) return item.washers;
    if (
      isWorkLogEntry &&
      item.workLogRole === "washer" &&
      item.workLogShare &&
      user?.id
    ) {
      return [
        {
          workerId: user.id,
          workerName: user.fullName ?? "",
          share: item.workLogShare,
          isLead: true,
        },
      ];
    }
    return [];
  }, [
    item.washers,
    isWorkLogEntry,
    item.workLogRole,
    item.workLogShare,
    user?.id,
    user?.fullName,
  ]);
  const displayPackagers = useMemo(() => {
    if (item.packagers?.length) return item.packagers;
    if (
      isWorkLogEntry &&
      item.workLogRole === "packager" &&
      item.workLogShare &&
      user?.id
    ) {
      return [
        {
          workerId: user.id,
          workerName: user.fullName ?? "",
          share: item.workLogShare,
          isLead: true,
        },
      ];
    }
    return [];
  }, [
    item.packagers,
    isWorkLogEntry,
    item.workLogRole,
    item.workLogShare,
    user?.id,
    user?.fullName,
  ]);
  const isHistoryItem =
    isWorkLogEntry ||
    (isWasher &&
      item.itemStatus !== "queued" &&
      item.itemStatus !== "washing") ||
    (isPackager &&
      item.itemStatus !== "washed" &&
      item.itemStatus !== "packaging");
  // Navbatdagi buyumda — to'liq haq, boshlanganida — faqat o'z ulushi. Hamkasb
  // yolg'iz ishlayotgan buyumda va tarixda chiqmaydi: u yerda tarif muzlagan.
  const paySide = isPackager ? ("pack" as const) : ("wash" as const);
  const inWork =
    item.itemStatus === (isPackager ? "packaging" : "washing");
  const myShare = (isPackager ? item.packagers : item.washers)?.find(
    (w) => w.workerId === user?.id,
  )?.share;
  const payShare = isHistoryItem
    ? null
    : inWork
      ? myShare == null
        ? null
        : Number(myShare)
      : 1;
  // Ish jurnali yozuvi — amallar buyum ID si bilan (log.id emas).
  const actionItemId = item.orderItemId ?? item.id;

  // Haydovchi kartasi bilan bir xil: yordamchi + asosiy CTA pastki footerda.
  const secondaryActions: TaskCardSecondaryAction[] = [];
  let primaryAction: ReactNode = null;

  if (actingAsWasher && item.itemStatus === "queued") {
    primaryAction = (
      <Button
        onClick={() =>
          void labelGate.guard(
            { orderId: item.orderId, itemId: item.id, step: "wash_start" },
            () => setConfirmStartWash(true),
          )
        }
        disabled={measureAndWash.isPending}
      >
        {t("tasks.actions.startWash")}
      </Button>
    );
  } else if (actingAsWasher && item.itemStatus === "washing" && item.isMyWash) {
    if (item.isLead || isAdmin) {
      secondaryActions.push({
        key: "undo-wash-start",
        label: t("tasks.actions.undoWashStart"),
        icon: Undo2,
        destructive: true,
        onClick: () => setConfirmUndo("wash_start"),
        disabled: undoWashStart.isPending,
      });
    } else {
      secondaryActions.push({
        key: "cancel-wash-join",
        label: t("tasks.actions.cancelWashJoin"),
        icon: Undo2,
        destructive: true,
        onClick: () => setConfirmUndo("wash_join"),
        disabled: cancelWashJoin.isPending,
      });
    }
    if (canManageWashers && washerOptions.length > 0) {
      secondaryActions.push({
        key: "edit-washers",
        label: t("tasks.washers.edit"),
        icon: Pencil,
        onClick: () => {
          setEditKind("washer");
          setEditOpen(true);
        },
      });
    }
    primaryAction = (
      <Button
        // Tugatishda skaner YO'Q: buyum boshlashda skanerlangan va hamon
        // o'sha odamning qo'lida (item-label-rules.ts → LABEL_PROOF_STEPS).
        onClick={() => setConfirmCompleteWash(true)}
        disabled={completeWash.isPending}
      >
        {t("tasks.actions.completeWash")}
      </Button>
    );
  } else if (
    actingAsWasher &&
    item.itemStatus === "washing" &&
    item.isMyPending
  ) {
    primaryAction = (
      <Button
        variant="outline"
        className="text-destructive hover:bg-destructive/10 hover:text-destructive"
        onClick={() => setConfirmUndo("wash_join")}
        disabled={cancelWashJoin.isPending}
      >
        {t("tasks.actions.cancelWashJoin")}
      </Button>
    );
  } else if (
    actingAsWasher &&
    item.itemStatus === "washing" &&
    !item.isMyWash &&
    !item.isMyPending
  ) {
    primaryAction = (
      <Button
        onClick={() => setConfirmJoinWash(true)}
        disabled={joinWash.isPending}
      >
        {t("tasks.actions.joinWash")}
      </Button>
    );
  } else if (actingAsPackager && item.itemStatus === "washed") {
    secondaryActions.push({
      key: "rewash",
      label: t("tasks.actions.rewash"),
      icon: RefreshCw,
      onClick: () => {
        setRewashNote("");
        setRewashPhotos([]);
        setConfirmRewash(true);
      },
      disabled: rewash.isPending,
    });
    primaryAction = (
      <Button
        onClick={() =>
          void labelGate.guard(
            { orderId: item.orderId, itemId: item.id, step: "pack_start" },
            () => setConfirmStartPackaging(true),
          )
        }
        disabled={startPackaging.isPending}
      >
        {t("tasks.actions.startPackaging")}
      </Button>
    );
  } else if (
    actingAsPackager &&
    item.itemStatus === "packaging" &&
    item.isMyPackaging
  ) {
    if (item.isPackLead || isAdmin) {
      secondaryActions.push({
        key: "undo-pack-start",
        label: t("tasks.actions.undoPackagingStart"),
        icon: Undo2,
        destructive: true,
        onClick: () => setConfirmUndo("pack_start"),
        disabled: undoPackagingStart.isPending,
      });
    } else {
      secondaryActions.push({
        key: "cancel-pack-join",
        label: t("tasks.actions.cancelPackagingJoin"),
        icon: Undo2,
        destructive: true,
        onClick: () => setConfirmUndo("pack_join"),
        disabled: cancelPackagingJoin.isPending,
      });
    }
    if (canManagePackagers && packagerOptions.length > 0) {
      secondaryActions.push({
        key: "edit-packagers",
        label: t("tasks.packagers.edit"),
        icon: Pencil,
        onClick: () => {
          setEditKind("packager");
          setEditOpen(true);
        },
      });
    }
    primaryAction = (
      <Button
        onClick={() => setConfirmCompletePackaging(true)}
        disabled={completePackaging.isPending}
      >
        {t("tasks.actions.completePackaging")}
      </Button>
    );
  } else if (
    actingAsPackager &&
    item.itemStatus === "packaging" &&
    item.isMyPendingPackaging
  ) {
    primaryAction = (
      <Button
        variant="outline"
        className="text-destructive hover:bg-destructive/10 hover:text-destructive"
        onClick={() => setConfirmUndo("pack_join")}
        disabled={cancelPackagingJoin.isPending}
      >
        {t("tasks.actions.cancelPackagingJoin")}
      </Button>
    );
  } else if (
    actingAsPackager &&
    item.itemStatus === "packaging" &&
    !item.isMyPackaging &&
    !item.isMyPendingPackaging
  ) {
    primaryAction = (
      <Button
        onClick={() => setConfirmJoinPackaging(true)}
        disabled={joinPackaging.isPending}
      >
        {t("tasks.actions.joinPackaging")}
      </Button>
    );
  } else if (
    isWorkLogEntry &&
    item.workLogStatus === "counted" &&
    item.workLogRole === "washer" &&
    item.itemStatus === "washed"
  ) {
    primaryAction = (
      <Button
        variant="outline"
        className="text-destructive hover:bg-destructive/10 hover:text-destructive"
        onClick={() => setConfirmUndo("wash_complete")}
        disabled={undoWashComplete.isPending}
      >
        {t("tasks.actions.undoWashComplete")}
      </Button>
    );
  } else if (
    isWorkLogEntry &&
    item.workLogStatus === "counted" &&
    item.workLogRole === "packager" &&
    item.itemStatus === "packaged"
  ) {
    // Qog'oz tiqilsa yoki yorliq buzilsa: yakuniy yorliq shu yerdan.
    if (branding?.itemLabelsEnabled === true) {
      secondaryActions.push({
        key: "final-label",
        label: t("itemLabels.finalAgain"),
        icon: Printer,
        onClick: () => void printFinalLabel(item.orderId, item.id, printLocale),
      });
    }
    primaryAction = (
      <Button
        variant="outline"
        className="text-destructive hover:bg-destructive/10 hover:text-destructive"
        onClick={() => setConfirmUndo("pack_complete")}
        disabled={undoPackagingComplete.isPending}
      >
        {t("tasks.actions.undoPackagingComplete")}
      </Button>
    );
  }

  return (
    <Card
      className={cn(
        item.isRewash &&
          item.itemStatus !== "cancelled" &&
          "border-orange-200 dark:border-orange-800/50",
        orderCardHighlightClass({
          orderType: item.orderType,
          isUrgent: item.orderIsUrgent,
          status: item.itemStatus,
        }),
      )}
    >
      <CardHeader className="space-y-3 pb-3">
        <OrderHighlightStrip
          orderType={item.orderType}
          isUrgent={item.orderIsUrgent}
          status={item.itemStatus}
          urgentReason={item.orderUrgentReason}
          omitExpress
        />
        {!isWorkLogEntry &&
          item.isRewash &&
          (isPackager ? (
            <RewashedBanner washCount={item.washCount ?? 0} />
          ) : (
            <RewashBanner
              requestedByName={item.rewashRequestedByName}
              requestedByRole={item.rewashRequestedByRole}
              attempt={item.rewashCount}
            />
          ))}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CardTitle className="whitespace-nowrap font-mono text-base">
            <Link
              to={`/orders/${item.orderId}`}
              className="rounded-sm hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
            >
              {formatShortId(item.shortId)}
            </Link>
          </CardTitle>
          <div className="flex flex-wrap gap-2">
            {isWorkLogEntry && item.workLogStatus ? (
              <WorkLogBadge status={item.workLogStatus} />
            ) : (
              item.isRewash && <RewashBadge itemStatus={item.itemStatus} />
            )}
            <DeadlineBadge promisedAt={item.orderPromisedAt} />
            <OrderBadges
              orderType={item.orderType}
              isUrgent={item.orderIsUrgent}
              reason={item.orderUrgentReason}
              status={item.itemStatus}
              hideUrgent
            />
            <StatusBadge status={item.itemStatus} labels={orderStatus} />
          </div>
        </div>

        {/* Yuvuvchi/qadoqlovchi sexda ishlaydi — mijoz telefoni/manzili kerak emas,
            faqat buyurtma va mijoz nomi (kimning buyumi ekanini bilish uchun) */}
        <div className="flex items-center gap-3">
          <ServiceArt
            flat
            name={item.itemName || item.serviceName}
            kind={item.itemKind}
            size={48}
          />
          <div className="min-w-0 space-y-1.5">
            <TaskCardSubject
              serviceName={item.serviceName}
              unitLabel={unitLabel}
            />
            <TaskCardOrderRef
              orderNumber={item.orderNumber}
              customerName={item.customerFullName}
              orderHref={`/orders/${item.orderId}`}
            />
          </div>
        </div>
        <StartReason start={item.start} />
        <ItemPathRow path={item.path} />
        {orderProgressView ? (
          <OrderItemProgress view={orderProgressView} />
        ) : null}

        <InfoPanel>
          {!isHistoryItem &&
          (item.stageStartedAt || item.stageElapsedMinutes != null) ? (
            <TaskCardElapsedRow
              startedAt={item.stageStartedAt}
              elapsedMinutes={item.stageElapsedMinutes}
              stuck={item.isStuck}
              context={
                item.itemStatus === "washing"
                  ? "wash"
                  : item.itemStatus === "packaging"
                    ? "pack"
                    : item.itemStatus === "washed"
                      ? "pack_wait"
                      : item.itemStatus === "queued" ||
                          item.itemStatus === "pending_intake"
                        ? "queue"
                        : "generic"
              }
            />
          ) : null}
          <InfoRow
            icon={Ruler}
            iconTone="neutral"
            label={t("tasks.fields.dimensions")}
            value={formatItemMeasure(item, t)}
          />
          {payShare != null ? (
            <ItemPayRow
              work={{ side: paySide, serviceId: item.serviceId }}
              item={item}
              share={payShare}
            />
          ) : null}
          {displayWashers.length ? (
            <>
              <InfoRow
                icon={Droplets}
                iconTone="blue"
                label={
                  displayWashers.length > 1
                    ? t("tasks.washers.countLabel", {
                        count: displayWashers.length,
                      })
                    : t("orderDetail.fields.washer")
                }
                value={
                  <TeamShareList
                    members={displayWashers}
                    fallbackName={item.workerName}
                  />
                }
              />
              {(() => {
                const mine = displayWashers.find((w) => w.workerId === user?.id);
                const pct = mine ? Math.round(Number(mine.share) * 100) : 0;
                return mine && pct > 0 && pct < 100 ? (
                  <InfoRow
                    icon={Percent}
                    iconTone="purple"
                    label={t("tasks.washers.myShare")}
                    value={`${pct}%`}
                  />
                ) : null;
              })()}
            </>
          ) : (
            item.workerName && (
              <InfoRow
                icon={Droplets}
                iconTone="blue"
                label={t("orderDetail.fields.washer")}
                value={item.workerName}
              />
            )
          )}
          {onDryer ? (
            <DryingPlaceRow
              item={item}
              place={placeWithArea(item.dryingLocation, item.dryingAreaName)}
            />
          ) : null}
          {shownPlaces
            .filter((entry) => !(onDryer && entry.code === "drying_location"))
            .map((entry) => (
              <InfoRow
                key={entry.code}
                icon={physicalLocationIcon(entry.code)}
                iconTone={physicalLocationTone(entry.code)}
                label={t(
                  entry.code === "intake_location" && !entry.current
                    ? "tasks.fields.placeBefore"
                    : physicalLocationLabelKey(entry.code),
                )}
                value={entry.value}
              />
            ))}
          {displayPackagers.length ? (
            <>
              <InfoRow
                icon={Package}
                iconTone="purple"
                label={
                  displayPackagers.length > 1
                    ? t("tasks.packagers.countLabel", {
                        count: displayPackagers.length,
                      })
                    : t("orderDetail.fields.packager")
                }
                value={
                  <TeamShareList
                    members={displayPackagers}
                    fallbackName={item.packagerName}
                  />
                }
              />
              {(() => {
                const mine = displayPackagers.find(
                  (p) => p.workerId === user?.id,
                );
                const pct = mine ? Math.round(Number(mine.share) * 100) : 0;
                return mine && pct > 0 && pct < 100 ? (
                  <InfoRow
                    icon={Percent}
                    iconTone="purple"
                    label={t("tasks.washers.myShare")}
                    value={`${pct}%`}
                  />
                ) : null;
              })()}
            </>
          ) : (
            item.packagerName && (
              <InfoRow
                icon={Package}
                iconTone="purple"
                label={t("orderDetail.fields.packager")}
                value={item.packagerName}
              />
            )
          )}
          {isWorkLogEntry && item.completedAt && (
            <InfoRow
              icon={CalendarCheck}
              iconTone="green"
              label={t("tasks.workLog.completedAt")}
              value={formatDateTime(item.completedAt)}
            />
          )}
          {(isWorkLogEntry || isHistoryItem) &&
            (() => {
              const mins =
                item.completedDurationMinutes ??
                resolveItemProcessMinutes(item).minutes;
              if (mins == null) return null;
              const ctx =
                item.stageDurationKind ??
                (item.workLogRole === "packager" ? "pack" : "wash");
              const labelKey =
                ctx === "pack"
                  ? "tasks.timing.packDurationLabel"
                  : "tasks.timing.washDurationLabel";
              return (
                <InfoRow
                  icon={Timer}
                  iconTone={ctx === "pack" ? "amber" : "blue"}
                  label={t(labelKey)}
                  value={formatDurationMinutes(mins, t)}
                />
              );
            })()}
          {!isWorkLogEntry &&
            isHistoryItem &&
            item.updatedAt &&
            item.completedDurationMinutes == null && (
              <InfoRow
                icon={History}
                iconTone="neutral"
                label={t("customers.detail.updatedAt")}
                value={formatDateTime(item.updatedAt)}
              />
            )}
          {(item.rewashCount ?? 0) > 0 && (item.washCount ?? 0) > 0 && (
            <InfoRow
              icon={RefreshCw}
              iconTone="orange"
              label={t("tasks.queue.washCountLabel")}
              value={t("tasks.queue.washCountValue", {
                count: item.washCount ?? 0,
              })}
            />
          )}
          {item.orderNotes && (
            <InfoRow
              icon={StickyNote}
              iconTone="neutral"
              label={t("common.fields.notes")}
              value={item.orderNotes}
            />
          )}
        </InfoPanel>
      </CardHeader>

      {/* Nuqson, so'rov va ogohlantirish bo'lmasa bo'sh joy ham qolmaydi. */}
      <CardContent className="space-y-4 px-4 py-4 empty:hidden sm:px-6">
        {((item.defectPhotos?.length ?? 0) > 0 || !!item.defectNote) && (
          <DefectView photos={item.defectPhotos} note={item.defectNote} />
        )}
        {/* Qayta yuvish sababi — aktiv kartada (isRewash) yoki "Bajarilgan"da
            faqat QAYTGAN yozuv uchun. Hisoblangan (counted) yozuvda eski sababni
            ko'rsatmaymiz (chalkashmaslik uchun). */}
        {((!isWorkLogEntry && item.isRewash) ||
          item.workLogStatus === "returned") &&
          ((item.rewashPhotos?.length ?? 0) > 0 ||
            !!item.rewashReason ||
            !!item.rewashCategory) && (
            <DefectView
              photos={item.rewashPhotos}
              note={formatRewashDisplay(rewashCategories, {
                category: item.rewashCategory,
                extraCategories: item.rewashExtraCategories,
                note: item.rewashReason,
              })}
              title={t("tasks.queue.rewashReasonTitle")}
            />
          )}
        {!isWorkLogEntry && (item.rewashCount ?? 0) >= 1 && (
          <button
            type="button"
            onClick={() => setRewashHistoryOpen(true)}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-orange-700 hover:underline dark:text-orange-300"
          >
            <RefreshCw className="size-3.5" />
            {t("tasks.queue.rewashHistoryTrigger", {
              count: item.rewashCount ?? 0,
            })}
          </button>
        )}
        {actingAsWasher &&
        item.itemStatus === "washing" &&
        item.isMyWash &&
        canManageWashers &&
        !!item.pendingWashers?.length ? (
          <TaskCardNotice title={t("tasks.washers.pendingRequests")}>
            {item.pendingWashers.map((w) => (
              <div
                key={w.workerId}
                className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between"
              >
                <span className="text-sm text-foreground">
                  {w.workerName}
                </span>
                <div className="flex gap-2 [&_button]:flex-1 sm:[&_button]:flex-none">
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-8"
                    onClick={() =>
                      approveWasher.mutate({
                        itemId: item.id,
                        workerId: w.workerId,
                      })
                    }
                    disabled={approveWasher.isPending}
                  >
                    {t("tasks.washers.approve")}
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-8 text-destructive"
                    onClick={() =>
                      rejectWasher.mutate({
                        itemId: item.id,
                        workerId: w.workerId,
                      })
                    }
                    disabled={rejectWasher.isPending}
                  >
                    {t("tasks.washers.reject")}
                  </Button>
                </div>
              </div>
            ))}
          </TaskCardNotice>
        ) : null}
        {actingAsWasher && item.itemStatus === "washing" && !item.isMyWash && (
          <TaskCardActionPanel
            title={t("tasks.queue.sectionJoinable")}
            description={
              item.isMyPending
                ? t("tasks.washers.requestPending")
                : t("tasks.queue.joinWashHint")
            }
          />
        )}
        {/* Quritish — eslatma, taqiq emas: qancha vaqt o'tgani ko'rinadi. */}
        {actingAsPackager && onDryer && (
          <DryingStatus item={item} usualMinutes={item.dryingMinutes} />
        )}

        {actingAsPackager &&
        item.itemStatus === "packaging" &&
        item.isMyPackaging &&
        canManagePackagers &&
        !!item.pendingPackagers?.length ? (
          <TaskCardNotice title={t("tasks.packagers.pendingRequests")}>
            {item.pendingPackagers.map((p) => (
              <div
                key={p.workerId}
                className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between"
              >
                <span className="text-sm text-foreground">
                  {p.workerName}
                </span>
                <div className="flex gap-2 [&_button]:flex-1 sm:[&_button]:flex-none">
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-8"
                    onClick={() =>
                      approvePackager.mutate({
                        itemId: item.id,
                        workerId: p.workerId,
                      })
                    }
                    disabled={approvePackager.isPending}
                  >
                    {t("tasks.washers.approve")}
                  </Button>
                  <Button
                    size="sm"
                    variant="ghost"
                    className="h-8 text-destructive"
                    onClick={() =>
                      rejectPackager.mutate({
                        itemId: item.id,
                        workerId: p.workerId,
                      })
                    }
                    disabled={rejectPackager.isPending}
                  >
                    {t("tasks.washers.reject")}
                  </Button>
                </div>
              </div>
            ))}
          </TaskCardNotice>
        ) : null}

        {actingAsPackager &&
          item.itemStatus === "packaging" &&
          !item.isMyPackaging && (
            <TaskCardActionPanel
              title={t("tasks.queue.sectionJoinable")}
              description={
                item.isMyPendingPackaging
                  ? t("tasks.packagers.requestPending")
                  : t("tasks.queue.joinPackagingHint")
              }
            />
          )}
      </CardContent>

      <TaskCardFooter secondary={secondaryActions} primary={primaryAction} />
      {labelGate.gate}
      {next.gate}

      <ConfirmDialog
        wide
        open={confirmCompleteWash}
        onOpenChange={setConfirmCompleteWash}
        title={t("tasks.confirm.completeWashTitle")}
        description={itemRef}
        onConfirm={() => void finishWash()}
        andNext={
          nextJob
            ? {
                label: next.label(nextJob),
                onConfirm: () =>
                  next.run(
                    { orderId: item.orderId, itemId: item.id },
                    nextJob,
                    finishWash,
                  ),
              }
            : undefined
        }
        isLoading={completeWash.isPending || next.busy}
        confirmDisabled={needsDryingPlace || needsDryingTime}
        confirmHint={
          needsDryingTime
            ? t("tasks.drying.writeTime")
            : needsDryingPlace
              ? t("tasks.queue.pickPlace")
              : null
        }
        confirmLabel={t(
          nextJob
            ? "tasks.actions.completeWashOnly"
            : "tasks.actions.completeWash",
        )}
        confirmVariant="default"
      >
        {asksDryness ? (
          <div
            role="radiogroup"
            aria-label={t("tasks.confirm.completeWashTitle")}
            className="space-y-2"
          >
            <ChoiceRow
              checked={!cameDry}
              title={t("tasks.dryness.wet")}
              hint={
                item.dryingMinutes
                  ? t("tasks.dryness.wetHint", {
                      time: formatDurationMinutes(item.dryingMinutes, t),
                    })
                  : t("tasks.dryness.wetNoTime")
              }
              footer={
                cameDry ? undefined : (
                  <WetTimeFooter
                    minutes={dryMinutes}
                    usual={item.dryingMinutes}
                    onChange={setDryMinutes}
                  />
                )
              }
              onSelect={() => setCameDry(false)}
            />
            <ChoiceRow
              checked={cameDry}
              title={t("tasks.dryness.dry")}
              hint={t("tasks.dryness.next", {
                name: (
                  item.nextWorkName ?? t("washLines.job.pack")
                ).toLowerCase(),
              })}
              onSelect={() => setCameDry(true)}
            />
          </div>
        ) : null}
        {dryingVisible && !cameDry ? (
          <TaskCardFormField
            label={`${t(physicalLocationLabelKey("drying_location"))}${areaSuffix(dryAreas)}${dryingRequired ? " *" : ` ${t("tasks.fields.optionalMark")}`}`}
          >
            <AreaSlotPicker
              kind="drying"
              areas={dryAreas.filter((a) => a.mode !== "off")}
              value={{ areaId: effectiveDryArea, code: effectiveDrying }}
              onChange={({ areaId, code }) => {
                setDryingAreaSel(areaId);
                setDryingLocation(code);
              }}
              suggestion={
                item.orderDryingLocation
                  ? {
                      areaId: item.orderDryingLocationAreaId ?? "default",
                      code: item.orderDryingLocation,
                    }
                  : needsFastDrying
                    ? {
                        areaId: dryAreas[0]?.id ?? "default",
                        code: suggestExpressSlot(dryingMap) ?? "",
                      }
                    : null
              }
              suggestionHint={
                !item.orderDryingLocation && needsFastDrying
                  ? t("rackPicker.expressSuggested", {
                      code: suggestExpressSlot(dryingMap),
                    })
                  : undefined
              }
              orderSlots={item.orderDryingSlots}
            />
          </TaskCardFormField>
        ) : null}
      </ConfirmDialog>
      <Dialog open={confirmRewash} onOpenChange={setConfirmRewash}>
        <DialogContent className="overflow-x-hidden sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t("tasks.confirm.rewashTitle")}</DialogTitle>
            <DialogDescription>
              {t("tasks.confirm.rewashDesc")}
            </DialogDescription>
          </DialogHeader>
          <DialogBody className="grid gap-3">
            <RewashCategoryFields
              category={rewashCategory}
              extraCategories={rewashExtra}
              note={rewashNote}
              onCategoryChange={setRewashCategory}
              onExtraChange={setRewashExtra}
              onNoteChange={setRewashNote}
            />
            <div>
              <label className="mb-1 block text-xs font-medium text-muted-foreground">
                {t("tasks.rewashReturn.photosLabel")}
              </label>
              <MultiImageUpload
                value={rewashPhotos}
                onChange={setRewashPhotos}
              />
            </div>
          </DialogBody>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmRewash(false)}>
              {t("common.actions.cancel")}
            </Button>
            <Button
              onClick={() => {
                if (!canSubmitRewash(rewashCategory, rewashNote)) return;
                rewash.mutate({
                  itemId: item.id,
                  category: rewashCategory,
                  extraCategories: rewashExtra.length ? rewashExtra : undefined,
                  note: rewashNote.trim() || undefined,
                  photos: rewashPhotos.length ? rewashPhotos : undefined,
                });
                setConfirmRewash(false);
                setRewashCategory("");
                setRewashExtra([]);
                setRewashNote("");
                setRewashPhotos([]);
              }}
              disabled={
                rewash.isPending || !canSubmitRewash(rewashCategory, rewashNote)
              }
            >
              {rewash.isPending
                ? t("common.actions.saving")
                : t("common.actions.confirm")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <ConfirmDialog
        wide
        open={confirmStartPackaging}
        onOpenChange={setConfirmStartPackaging}
        title={
          stillDrying
            ? t("tasks.drying.confirmTitle")
            : t("tasks.confirm.startPackagingTitle")
        }
        description={
          stillDrying
            ? t(dryingTimeKey(stillDrying.usual, item.dryingMinutes) === "usual" ? "tasks.drying.confirmDesc" : "tasks.drying.confirmDescSet", {
                passed: formatDurationMinutes(stillDrying.passed, t),
                usual: formatDurationMinutes(stillDrying.usual, t),
              })
            : itemRef
        }
        dismissLabel={stillDrying ? t("tasks.drying.wait") : undefined}
        onConfirm={() => {
          if (!packStartSharesOk) return;
          void started(startPackaging.mutateAsync({
            itemId: item.id,
            additionalPackagerIds: startPackHelpers.length
              ? startPackHelpers
              : undefined,
            shares:
              startPackHelpers.length > 0
                ? toSharePayload(packStartTeamIds, startPackPercents)
                : undefined,
          }), () => setConfirmStartPackaging(false));
        }}
        isLoading={startPackaging.isPending}
        confirmLabel={
          stillDrying ? t("tasks.drying.confirmYes") : t("tasks.actions.startPackaging")
        }
        confirmVariant="default"
        confirmDisabled={!packStartSharesOk}
      >
        {packagerOptions.length > 0 ? (
          <>
        {packagerOptions.length > 0 && (
          <TaskCardFormField label={t("tasks.packagers.assignHelpers")}>
            <SearchableMultiSelect
              values={startPackHelpers}
              onValuesChange={setStartPackHelpers}
              options={packagerSelectOptions}
              placeholder={t("tasks.packagers.selectPlaceholder")}
              searchPlaceholder={t("common.search.placeholder")}
              emptyMessage={t("common.search.noResults")}
            />
          </TaskCardFormField>
        )}
        {startPackHelpers.length > 0 && (
          <TeamShareFields
            kind="packager"
            rows={packStartRows}
            percents={startPackPercents}
            onPercentsChange={setStartPackPercents}
            onEqualize={() =>
              setStartPackPercents(equalPercents(packStartTeamIds))
            }
            className="border-0 bg-muted/30"
          />
        )}
          </>
        ) : null}
      </ConfirmDialog>
      <ConfirmDialog
        wide
        open={confirmCompletePackaging}
        onOpenChange={setConfirmCompletePackaging}
        title={t("tasks.confirm.completePackagingTitle")}
        description={itemRef}
        onConfirm={() => {
          completePackaging.mutate(
            {
              itemId: item.id,
              rackNumber: rackVisible ? effectiveRack || undefined : undefined,
              rackAreaId:
                rackVisible && effectiveRack ? effectiveRackArea : undefined,
            },
            {
              onSuccess: () => {
                setConfirmCompletePackaging(false);
                void offerFinalLabel(item.orderId, item.id, item.shortId, printLocale);
              },
            },
          );
        }}
        isLoading={completePackaging.isPending}
        confirmLabel={t("tasks.actions.completePackaging")}
        confirmVariant="default"
        confirmDisabled={rackRequired && !effectiveRack}
        confirmHint={
          rackRequired && !effectiveRack ? t("tasks.queue.pickPlace") : null
        }
      >
        {rackVisible ? (
          <TaskCardFormField
            label={`${t(physicalLocationLabelKey("packaging_rack"))}${areaSuffix(rackAreas)}${rackRequired ? " *" : ""}`}
          >
            <AreaSlotPicker
              kind="rack"
              areas={rackAreas.filter((a) => a.mode !== "off")}
              value={{ areaId: effectiveRackArea, code: effectiveRack }}
              onChange={({ areaId, code }) => setRack(code, areaId)}
              suggestion={
                item.orderRackNumber
                  ? {
                      areaId: item.orderRackNumberAreaId ?? "default",
                      code: item.orderRackNumber,
                    }
                  : null
              }
              orderSlots={item.orderRacks}
            />
          </TaskCardFormField>
        ) : null}
      </ConfirmDialog>
      <ConfirmDialog
        open={confirmJoinPackaging}
        onOpenChange={setConfirmJoinPackaging}
        title={t("tasks.confirm.joinPackagingTitle")}
        description={t("tasks.confirm.joinPackagingDesc")}
        onConfirm={() => {
          joinPackaging.mutate(item.id);
          setConfirmJoinPackaging(false);
        }}
        isLoading={joinPackaging.isPending}
        confirmLabel={t("common.actions.confirm")}
        confirmVariant="default"
      />
      <ConfirmDialog
        wide
        open={confirmStartWash}
        onOpenChange={setConfirmStartWash}
        title={t("tasks.confirm.startWashTitle")}
        description={
          item.isRewash ? `${itemRef}. ${t("tasks.queue.rewashHint")}` : itemRef
        }
        onConfirm={() => {
          if (!washStartSharesOk || unitPriceAboveAgreed || !washMeasureOk) return;
          void started(measureAndWash.mutateAsync({
            itemId: item.id,
            width: width ? Number(width) : undefined,
            length: length ? Number(length) : undefined,
            area: weight ? Number(weight) : undefined,
            unitPrice: unitPrice ? Number(unitPrice) : undefined,
            additionalWasherIds: startHelpers.length ? startHelpers : undefined,
            shares:
              startHelpers.length > 0
                ? toSharePayload(washStartTeamIds, startWashPercents)
                : undefined,
          }), () => setConfirmStartWash(false));
        }}
        isLoading={measureAndWash.isPending}
        confirmLabel={t("tasks.actions.startWash")}
        confirmVariant="default"
        confirmDisabled={!washStartSharesOk || unitPriceAboveAgreed || !washMeasureOk}
      >
        {item.unitType === "sq_meter" && (
          <TaskCardDimensionRow
            widthLabel={t("createOrder.fields.width")}
            lengthLabel={t("createOrder.fields.length")}
            width={width}
            length={length}
            onWidthChange={setWidth}
            onLengthChange={setLength}
            preview={measurePreview}
          />
        )}
        {item.unitType === "kg" && (
          <TaskCardFormField label={t("createOrder.fields.weight")}>
            <MoneyInput
              value={weight}
              onChange={setWeight}
              className="h-10 w-full"
            />
          </TaskCardFormField>
        )}
        <TaskCardFormField label={t("createOrder.item.unitPrice")}>
          <MoneyInput
            value={unitPrice}
            onChange={setUnitPrice}
            className={cn(
              "h-10 w-full",
              unitPriceAboveAgreed && "border-destructive",
            )}
            aria-invalid={unitPriceAboveAgreed || undefined}
          />
          {unitPriceAboveAgreedMessage ? (
            <p className="mt-1.5 text-xs text-destructive">
              {unitPriceAboveAgreedMessage}
            </p>
          ) : null}
          {/* Narxda dazmol kabi ish bor — «Tizimdagi narx: 15 000» deyilsa yuvuvchi
              18 000 ni xato deb tuzatib qo'yardi. */}
          {unitWorks.length && Number(unitPrice) > 0 && !unitPriceAboveAgreed ? (
            <p className="mt-1.5 text-xs text-muted-foreground">
              {priceBreakdownText(Number(unitPrice), unitWorks, hasAgreedOverride, t)}
            </p>
          ) : customUnitPrice && catalogUnitPrice != null && !unitPriceAboveAgreed ? (
            <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
              {hasAgreedOverride ? (
                <Badge variant="outline" className="text-[10px]">
                  {t("orderDetail.pricing.agreedPrice")}
                </Badge>
              ) : null}
              <p className="text-xs text-muted-foreground">
                {t("orderDetail.pricing.catalogPrice", {
                  price: formatMoney(catalogUnitPrice),
                })}
              </p>
            </div>
          ) : null}
        </TaskCardFormField>
        {washerOptions.length > 0 && (
          <TaskCardFormField label={t("tasks.washers.assignHelpers")}>
            <SearchableMultiSelect
              values={startHelpers}
              onValuesChange={setStartHelpers}
              options={washerSelectOptions}
              placeholder={t("tasks.washers.selectPlaceholder")}
              searchPlaceholder={t("common.search.placeholder")}
              emptyMessage={t("common.search.noResults")}
            />
          </TaskCardFormField>
        )}
        {startHelpers.length > 0 && (
          <TeamShareFields
            kind="washer"
            rows={washStartRows}
            percents={startWashPercents}
            onPercentsChange={setStartWashPercents}
            onEqualize={() =>
              setStartWashPercents(equalPercents(washStartTeamIds))
            }
            className="border-0 bg-muted/30"
          />
        )}
        {!washMeasureOk ? (
          <InfoCallout tone="warning">
            {t(
              item.unitType === "kg"
                ? "tasks.queue.startNeedsWeight"
                : "tasks.queue.startNeedsSize",
            )}
          </InfoCallout>
        ) : null}
      </ConfirmDialog>
      <ConfirmDialog
        open={confirmJoinWash}
        onOpenChange={setConfirmJoinWash}
        title={t("tasks.confirm.joinWashTitle")}
        description={t("tasks.confirm.joinWashDesc")}
        onConfirm={() => {
          joinWash.mutate(item.id);
          setConfirmJoinWash(false);
        }}
        isLoading={joinWash.isPending}
        confirmLabel={t("common.actions.confirm")}
        confirmVariant="default"
      />

      <ConfirmDialog
        open={confirmUndo != null}
        onOpenChange={(open) => {
          if (!open) setConfirmUndo(null);
        }}
        title={
          confirmUndo === "wash_start"
            ? t("tasks.confirm.undoWashStartTitle")
            : confirmUndo === "wash_complete"
              ? t("tasks.confirm.undoWashCompleteTitle")
              : confirmUndo === "wash_join"
                ? t("tasks.confirm.cancelWashJoinTitle")
                : confirmUndo === "pack_start"
                  ? t("tasks.confirm.undoPackagingStartTitle")
                  : confirmUndo === "pack_complete"
                    ? t("tasks.confirm.undoPackagingCompleteTitle")
                    : t("tasks.confirm.cancelPackagingJoinTitle")
        }
        description={
          confirmUndo === "wash_start"
            ? t("tasks.confirm.undoWashStartDesc")
            : confirmUndo === "wash_complete"
              ? t("tasks.confirm.undoWashCompleteDesc")
              : confirmUndo === "wash_join"
                ? t("tasks.confirm.cancelWashJoinDesc")
                : confirmUndo === "pack_start"
                  ? t("tasks.confirm.undoPackagingStartDesc")
                  : confirmUndo === "pack_complete"
                    ? t("tasks.confirm.undoPackagingCompleteDesc")
                    : t("tasks.confirm.cancelPackagingJoinDesc")
        }
        onConfirm={() => {
          const kind = confirmUndo;
          if (!kind) return;
          const done = () => setConfirmUndo(null);
          if (kind === "wash_start") {
            undoWashStart.mutate(actionItemId, { onSuccess: done });
          } else if (kind === "wash_complete") {
            undoWashComplete.mutate(actionItemId, { onSuccess: done });
          } else if (kind === "wash_join") {
            cancelWashJoin.mutate(actionItemId, { onSuccess: done });
          } else if (kind === "pack_start") {
            undoPackagingStart.mutate(actionItemId, { onSuccess: done });
          } else if (kind === "pack_complete") {
            undoPackagingComplete.mutate(actionItemId, { onSuccess: done });
          } else {
            cancelPackagingJoin.mutate(actionItemId, { onSuccess: done });
          }
        }}
        isLoading={
          undoWashStart.isPending ||
          undoWashComplete.isPending ||
          cancelWashJoin.isPending ||
          undoPackagingStart.isPending ||
          undoPackagingComplete.isPending ||
          cancelPackagingJoin.isPending
        }
        confirmLabel={
          confirmUndo === "wash_start"
            ? t("tasks.actions.undoWashStart")
            : confirmUndo === "wash_complete"
              ? t("tasks.actions.undoWashComplete")
              : confirmUndo === "wash_join"
                ? t("tasks.actions.cancelWashJoin")
                : confirmUndo === "pack_start"
                  ? t("tasks.actions.undoPackagingStart")
                  : confirmUndo === "pack_complete"
                    ? t("tasks.actions.undoPackagingComplete")
                    : t("tasks.actions.cancelPackagingJoin")
        }
        confirmVariant="destructive"
        // «Bekor qilish» amalning o'z nomi bo'lib qolgan — ikki tugma bir xil edi.
        dismissLabel={t("tasks.confirm.keepAsIs")}
      />

      {/* Yuvuvchi/qadoqlovchilarni tahrirlash dialogi (asosiy/admin) */}
      <RewashHistoryDialog
        itemId={item.orderItemId ?? item.id}
        shortId={item.shortId}
        open={rewashHistoryOpen}
        onOpenChange={setRewashHistoryOpen}
      />

      <WasherManagerDialog
        open={editOpen}
        onOpenChange={setEditOpen}
        itemId={item.id}
        shortId={item.shortId}
        kind={editKind}
        washers={
          editKind === "packager"
            ? (item.packagers ?? [])
            : (item.washers ?? [])
        }
        washerOptions={
          editKind === "packager"
            ? (formData?.packagers ?? [])
            : (formData?.washers ?? [])
        }
      />
    </Card>
  );
}

function physicalLocationTone(code: PhysicalLocationCode): InfoIconTone {
  switch (code) {
    case "intake_location":
      return "green";
    case "drying_location":
      return "orange";
    case "packaging_rack":
      return "amber";
    default:
      return "neutral";
  }
}
