import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useCustomerOrderRequests } from '@/modules/order-requests';
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm, useWatch, type FieldErrors } from "react-hook-form";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  PhoneCall,
  CalendarClock,
  Clock3,
  Factory,
  MapPin,
  PhoneOff,
  ShoppingBag,
  Truck,
  User,
  UserPlus,
  Zap,
  CalendarCheck,
  Check,
  Gift,
  MessageSquareText,
} from "lucide-react";
import { queryKeys } from "@/api";
import { CustomerSegmentBadge } from "@/components/customers/CustomerSegmentBadge";
import { CustomerBlacklistBadge } from "@/components/customers/CustomerBlacklistBadge";
import { OrderAddressBlock } from "@/components/orders/address/OrderAddressBlock";
import { addressText, splitFullAddress } from "@/modules/customers/address-details";
import { OperatorCallNewCustomerFields } from "@/components/follow-ups/OperatorCallNewCustomerFields";
import { parseMapCoordinate } from "@/lib/map-utils";
import { OrderRequestReference } from "@/components/orders/OrderRequestReference";
import { TimeWindowField } from "@/components/orders/TimeWindowField";
import { requestWhenDraft } from "@/modules/orders/utils/time-window";
import { useOrderRequest } from "@/modules/order-requests";
import { requestPlace } from "@/modules/order-requests/utils/request-place";
import { useCustomer } from "@/modules/customers";
import {
  FormInput,
  FormSearchableSelect,
  FormSelect,
  FormTextarea,
} from "@/components/forms";
import { DateTimeField } from "@/components/ui/date-field";
import { Form } from "@/components/ui/form";
import {
  countsWorkingDays,
  isPromiseDayOff,
  leadDaysFor,
  promiseLeadDays,
} from "@/modules/orders/utils/promise-preview";
import { Checkbox } from "@/components/ui/checkbox";
import { useCompanyBranding } from "@/modules/companies/hooks/useCompanyBranding";
import { ConfirmDialog, PageHeader, LoadingState, InfoCallout } from "@/components/common";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { formatPhoneOrDash } from "@/lib/phone";
import { useDebouncedValue } from "@/hooks/useDebouncedValue";
import { customersApi } from "@/modules/customers/api/customers.api";
import { formPinSource } from "@/modules/customers/pin-source";
import {
  DEFAULT_OPERATOR_CALL_VALUES,
  operatorCallSchema,
  useHandleOperatorCall,
  usePendingSalesFollowUp,
  type OperatorCallFormData,
} from "@/modules/follow-ups";
import { resolvePendingFollowUpBanner } from "@/modules/follow-ups/utils/pending-follow-up-banner";
import {
  PICKABLE_CONTACT_CHANNELS,
  channelOfRequestSource,
} from "@/modules/follow-ups/contact-channels";
import { useOrderFormData } from "@/modules/orders";
import { ChoiceCard } from "@/components/orders/form/ChoiceCard";
import { ExpectedItemsPicker } from "@/components/orders/form/ExpectedItemsPicker";
import { EXTRA_FIELDS } from "@/components/orders/form/extra-fields";
import { OrderExtraSettings } from "@/components/orders/form/OrderExtraSettings";
import { ServicePricePanel } from "@/components/orders/form/ServicePricePanel";
import { QuickOrderRow } from "@/components/orders/form/QuickOrderRow";
import { QuickPromoRow } from "@/components/orders/form/QuickPromoRow";
import { CustomerPerkTags } from "@/components/customers/CustomerPerkTags";
import { hasPerks, perkGiftValue } from "@/modules/customers/utils/perks";
import { Switch } from "@/components/ui/switch";
import { describeTimeWindow, draftAsWire } from "@/modules/orders/utils/time-window";
import { OrderAddonsPicker } from "@/components/orders/OrderAddonsPicker";
import {
  addonGroups,
  catalogForFulfillment,
  picksFromRequest,
  usualPicks,
  type AddonLeg,
} from "@/modules/services";
import { useSubscriptionWriteBlocked } from "@/modules/subscription";
import { SubscriptionLockedNotice } from "@/components/subscription/SubscriptionLockedNotice";
import { phoneSchema } from "@/schemas/common";
import { expectedFromRequest, expectedItemsText } from "@/modules/orders/utils/expected-items";
import { promoRejectionOf, type PromotionRejection } from "@/modules/promotions";
import { useTranslation, useLabels, useFormatDate } from "@/i18n";

type OutcomeTone = "primary" | "amber" | "red";

const OUTCOME_OPTIONS = [
  {
    value: "order" as const,
    icon: ShoppingBag,
    labelKey: "operatorCall.outcomes.order",
    tone: "primary" as OutcomeTone,
  },
  {
    value: "follow_up" as const,
    icon: CalendarClock,
    labelKey: "operatorCall.outcomes.followUp",
    tone: "amber" as OutcomeTone,
  },
  {
    value: "declined" as const,
    icon: PhoneOff,
    labelKey: "operatorCall.outcomes.declined",
    tone: "red" as OutcomeTone,
  },
];

const outcomeSelectedCard: Record<OutcomeTone, string> = {
  primary: "border-primary/50 bg-primary/5 ring-1 ring-primary/20",
  amber:
    "border-amber-300 bg-amber-50 ring-1 ring-amber-200 dark:border-amber-700/50 dark:bg-amber-400/8 dark:ring-amber-800/40",
  red: "border-red-300 bg-red-50 ring-1 ring-red-200 dark:border-red-800/50 dark:bg-red-400/8 dark:ring-red-800/40",
};

const outcomeSelectedChip: Record<OutcomeTone, string> = {
  primary: "bg-primary text-primary-foreground",
  amber: "bg-amber-100 text-amber-600 dark:bg-amber-400/12 dark:text-amber-400",
  red: "bg-red-100 text-red-600 dark:bg-red-400/12 dark:text-red-400",
};

const outcomeSelectedText: Record<OutcomeTone, string> = {
  primary: "text-primary",
  amber: "text-amber-700 dark:text-amber-400",
  red: "text-red-700 dark:text-red-400",
};

const MODES = [
  { value: "workshop", icon: Factory, hintKey: "createOrder.fields.fulfillmentModeWorkshopHint" },
  { value: "on_site", icon: MapPin, hintKey: "createOrder.fields.fulfillmentModeOnSiteHint" },
] as const;
const PICKUPS = [
  { value: "driver", icon: Truck },
  { value: "customer", icon: User },
] as const;
const TYPES = [
  { value: "standard", icon: Clock3, hintKey: "createOrder.fields.orderTypeStandardHint" },
  { value: "express", icon: Zap, hintKey: "createOrder.fields.orderTypeExpressHint" },
] as const;

/**
 * Narxlar ustuni SAHIFA ENIGA emas, joy eniga qarab chiqadi: forma murojaatdagi
 * yon panelda ham ochiladi, u yerda narxlar buyumlardan keyin turadi. Chegara
 * 1280 px noutbukka (yon menyu ochiq) moslangan, yon panel esa undan tor.
 */
const PRICE_LAYOUT = "@4xl:grid-cols-[minmax(0,1fr)_20rem] @5xl:grid-cols-[minmax(0,1fr)_24rem] @4xl:gap-x-5 @4xl:[&>*]:col-start-1";
const PRICE_COLUMN =
  "@4xl:sticky @4xl:top-20 @4xl:!col-start-2 @4xl:row-span-6 @4xl:row-start-1 @4xl:max-h-[calc(100dvh-11rem)] @4xl:self-start @4xl:overflow-y-auto";

function defaultFollowUpDatetime() {
  const date = new Date();
  date.setDate(date.getDate() + 1);
  date.setHours(10, 0, 0, 0);
  const pad = (v: number) => String(v).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/**
 * Forma boshqa sahifa ICHIDA (murojaatdagi yon panel, 2026-11-20): URL o'rniga
 * shu parametrlar, saqlash va bekor qilish chaqiruvchiga qaytadi — sahifa
 * almashmaydi.
 */
export type EmbeddedOrderForm = {
  params: URLSearchParams;
  onSaved: () => void;
  onCancel: () => void;
  /**
   * Qisqa tasdiq: mijoz aytganlari qator-qator, bitta «Buyurtma ochish»
   * tugmasi (egasi tasdiqlagan maket, 2026-12-25). Ma'lumot va qoidalar shu
   * formaning o'zida — alohida ikkinchi forma yozilmagan.
   */
  compact?: boolean;
  /** «To'liq forma» — kiritilgani saqlanib, hamma bo'lim ochiladi. */
  onExpand?: () => void;
};

export function CreateOrderPage({ embedded }: { embedded?: EmbeddedOrderForm } = {}) {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const { followUpDeferReasonOptions, operatorDeclineReasonOptions, orderStatus } =
    useLabels();
  const navigate = useNavigate();
  const [urlParams] = useSearchParams();
  const searchParams = embedded?.params ?? urlParams;
  const urlFollowUpId = searchParams.get("followUpId") ?? "";
  const { data: botRequest } = useOrderRequest(searchParams.get("requestId"));
  /**
   * Murojaatdan «Kelishildi» bilan ochilgan forma: natija allaqachon
   * tanlangan — natija va kanal tanlovi qayta ko'rsatilmaydi (2026-11-20).
   */
  const fromRequest = Boolean(searchParams.get("requestId"));
  const { data: formData, isLoading } = useOrderFormData();
  const writeBlocked = useSubscriptionWriteBlocked();
  const handleCall = useHandleOperatorCall({ promoInPage: true });

  const form = useForm<OperatorCallFormData>({
    resolver: zodResolver(operatorCallSchema),
    defaultValues: {
      ...DEFAULT_OPERATOR_CALL_VALUES,
      followUpId: urlFollowUpId,
      customerId: searchParams.get("customerId") ?? "",
      lookupPhone: searchParams.get("phone") ?? "",
      // «Murojaatlar» → «Kelishildi»: mijoz tanlagan yuvish turi
      // qayta kiritilmasin. So'rovning qolgani IZOHGA yozilmaydi — u
      // tepada ma'lumotnoma bo'lib turadi (`OrderRequestReference`).
      ...(searchParams.get("fulfillmentMode") === "on_site" ||
      searchParams.get("fulfillmentMode") === "workshop"
        ? {
            fulfillmentMode: searchParams.get("fulfillmentMode") as
              | "on_site"
              | "workshop",
          }
        : {}),
      // Mijoz Kabinetda tanlagan tur — narxni u shu tur bilan ko'rgan.
      ...(searchParams.get("orderType") === "express"
        ? { orderType: "express" as const }
        : {}),
      followUpScheduledAt: defaultFollowUpDatetime(),
      channelRequired: true,
      // Yetkazuvchi bu yerda so'ralmaydi: olib keluvchi unga ham yozilib qolmasin.
      sameAsPickupDriver: false,
    },
  });

  const lookupPhone = useWatch({ control: form.control, name: "lookupPhone" });
  const notes = useWatch({ control: form.control, name: "notes" }) ?? "";
  const customerId = useWatch({ control: form.control, name: "customerId" });
  const { data: branding } = useCompanyBranding();
  const promoSmsConsent = useWatch({ control: form.control, name: "promoSmsConsent" });
  const customerNameUnknown = useWatch({
    control: form.control,
    name: "customerNameUnknown",
  });
  const outcome = useWatch({ control: form.control, name: "outcome" });
  const channel = useWatch({ control: form.control, name: "channel" });
  const channelError = form.formState.errors.channel;
  const fulfillmentMode = useWatch({
    control: form.control,
    name: "fulfillmentMode",
  });
  const onSiteScheduledAt = useWatch({
    control: form.control,
    name: "onSiteScheduledAt",
  });
  const pickupWindow = useWatch({
    control: form.control,
    name: "pickupWindow",
  });
  // Murojaatdan kelgan formada kanal murojaatniki (operator tanlamaydi).
  useEffect(() => {
    if (!botRequest || form.getValues("channel")) return;
    form.setValue("channel", channelOfRequestSource(botRequest.source));
  }, [botRequest, form]);
  // Botdagi «Bugun / Ertaga» — «kun davomida» taklifi (operator o'zgartiradi).
  useEffect(() => {
    if (!botRequest || form.getValues("pickupWindow")) return;
    const draft = requestWhenDraft(
      botRequest.preferredWhen,
      botRequest.submittedAt ?? botRequest.createdAt,
      undefined,
      { on: botRequest.preferredOn, time: botRequest.preferredTime },
    );
    if (draft) form.setValue("pickupWindow", draft);
  }, [botRequest, form]);
  const serviceAddons = useWatch({ control: form.control, name: "serviceAddons" });
  const expectedItems = useWatch({ control: form.control, name: "expectedItems" });
  /**
   * Qo'shimcha ishlarni operator so'ramaydi: telefonda gilamning turi ham
   * noma'lum, ularni buyumni qabul qilgan odam belgilaydi (2026-12-25). Istisno —
   * mijoz Kabinetda o'zi belgilagani: narxini ko'rib tanlagan. So'rovsiz
   * buyurtmada maydon YUBORILMAYDI (`[]` emas): bo'sh ro'yxat «operator hammasini
   * olib tashlagan» degani, haydovchida «odatda» ishlari belgilanmay qolardi.
   */
  const requestedPicks = useMemo(
    () => picksFromRequest(botRequest?.services ?? [], formData?.services ?? []),
    [botRequest, formData?.services],
  );
  useEffect(() => {
    if (!botRequest || !formData || form.getValues("serviceAddons")) return;
    const picks = [
      ...requestedPicks,
      ...usualPicks(
        addonGroups(formData.services),
        botRequest.services.map((s) => s.id),
      ),
    ];
    if (picks.length) form.setValue("serviceAddons", picks);
  }, [botRequest, formData, requestedPicks, form]);
  // Kabinetda tanlangan buyumlar qayta yozilmasin — operator tuzatadi, xolos.
  useEffect(() => {
    if (!botRequest || !formData || form.getValues("expectedItems")) return;
    form.setValue("expectedItems", expectedFromRequest(botRequest.services, formData.services));
  }, [botRequest, formData, form]);
  const followUpScheduledAt = useWatch({
    control: form.control,
    name: "followUpScheduledAt",
  });
  const pickupMode = useWatch({ control: form.control, name: "pickupMode" });
  const deliveryMode = useWatch({
    control: form.control,
    name: "deliveryMode",
  });
  const orderType = useWatch({ control: form.control, name: "orderType" });
  /**
   * Joyida yuvish — boshqa savollar to'plami, ro'yxatning bir qiymati emas.
   * Shuning uchun bajarish turi formadagi BIRINCHI tanlov: undan keyin
   * faqat o'sha oqimga tegishli maydonlar chiqadi. Ilgari standart/tezkor
   * va «Va'da muddati» joyida yuvishda ham so'ralar, operator esa Tashrif
   * vaqti bilan Va'da muddatini yonma-yon ko'rib chalkashardi.
   */
  const isOnSite = fulfillmentMode === "on_site";
  const catalogServices = useMemo(
    () =>
      catalogForFulfillment(
        formData?.services ?? [],
        fulfillmentMode === "on_site" ? "on_site" : "workshop",
        // Tezkor tanlansa kelishuv qatoridagi katalog narxi — tezkor narx.
        orderType === "express" ? "express" : "standard",
      ),
    [formData?.services, fulfillmentMode, orderType],
  );
  /** «Boshqa sana kelishildi» — qo'lda kiritish maydonini ochadi. */
  const [manualPromise, setManualPromise] = useState(false);
  /**
   * Turga mos KUN SONI (sana emas). Aniq sana bu bosqichda yo'q — u buyum
   * qo'lga tekkanda hisoblanadi.
   */
  const leadDays = useMemo(
    () =>
      promiseLeadDays({
        orderType,
        fulfillmentMode,
        rules: formData?.promiseRules ?? null,
      }),
    [orderType, fulfillmentMode, formData?.promiseRules],
  );
  /** «3 ish kuni» — sex kalendari kiritilgan bo'lsa (`work-calendar.ts`). */
  const workingDays = countsWorkingDays(formData?.promiseRules);
  const manualPromiseValue = useWatch({ control: form.control, name: "promisedAt" });
  const manualPromiseDayOff =
    manualPromise && isPromiseDayOff(manualPromiseValue, formData?.promiseRules);
  /** Tur kartalaridagi hint — sozlamadagi kun soni. */
  const orderTypeLeadDays = useMemo(() => {
    const rules = formData?.promiseRules;
    if (!rules?.autoPromiseEnabled) return null;
    return {
      standard: leadDaysFor("standard", rules),
      express: leadDaysFor("express", rules),
    };
  }, [formData?.promiseRules]);
  const followUpReasonCategory = useWatch({
    control: form.control,
    name: "followUpReasonCategory",
  });
  const declinedReasonCategory = useWatch({
    control: form.control,
    name: "declinedReasonCategory",
  });
  const debouncedPhone = useDebouncedValue(lookupPhone ?? "", 400);
  const isValidPhone = phoneSchema.safeParse(debouncedPhone).success;

  // `isLoading`, `isFetching` emas: oynaga qaytilganda qayta so'rash formani
  // yashirib, yangi mijozning yozilgan ismini o'chirib yuborardi (2026-12-25).
  const { data: phoneCheck, isLoading: phoneChecking } = useQuery({
    queryKey: queryKeys.customers.phoneCheck(debouncedPhone),
    queryFn: () => customersApi.checkPhone(debouncedPhone),
    enabled: isValidPhone,
    staleTime: 0,
  });

  // Odamning ochiq murojaati — natija yozilsa u yopiladi/yangilanadi;
  // operator buni oldindan ko'rsin (botdagi so'rov xizmat va manzil bilan
  // bo'lishi mumkin). Murojaatdan kelgan formada (requestId) shart emas.
  const { data: customerRequests } = useCustomerOrderRequests(
    customerId && !searchParams.get("requestId") ? customerId : undefined,
  );
  const openRequest =
    customerRequests?.find((r) => r.status === "pending") ?? null;

  const { data: pendingFollowUp } = usePendingSalesFollowUp(
    customerId || undefined,
  );

  /** Maydonlari shu mijozniki bilan to'ldirilgan (qayta so'rash bosib ketmasin). */
  const filledFor = useRef<string | null>(null);
  /** Joyi formaga qo'yilgan murojaat — bir marta, keyin operator tuzatadi. */
  const placedFor = useRef<string | null>(null);

  // Havolada faqat mijoz bor (xarita, shikoyat): raqami topib qo'yiladi. Ilgari
  // forma bo'sh ochilar va operator raqamni qayta terardi (2026-12-25).
  const urlCustomerId = searchParams.get("customerId") ?? "";
  const { data: urlCustomer } = useCustomer(
    urlCustomerId && !searchParams.get("phone") ? urlCustomerId : undefined,
  );
  useEffect(() => {
    if (!urlCustomer?.phoneNumber || form.getValues("lookupPhone")) return;
    form.setValue("lookupPhone", urlCustomer.phoneNumber);
  }, [urlCustomer, form]);

  const clearCustomerFields = useCallback(() => {
    filledFor.current = null;
    placedFor.current = null;
    form.setValue("customerId", "");
    form.setValue("customerNameUnknown", false);
    if (!urlFollowUpId) form.setValue("followUpId", "");
    form.setValue("fullName", "");
    form.setValue("phoneNumber2", "");
    form.setValue("address", "");
    form.setValue("addressDetails", "");
    form.setValue("locationLat", undefined);
    form.setValue("locationLng", undefined);
    form.setValue("locationSource", undefined);
    form.setValue("segment", DEFAULT_OPERATOR_CALL_VALUES.segment);
    form.setValue("source", DEFAULT_OPERATOR_CALL_VALUES.source);
    form.setValue("sourceNote", "");
  }, [form, urlFollowUpId]);

  // Telefon bo'yicha qidiruv tugagach mijoz maydonlari to'ldiriladi (yoki
  // tozalanadi). Bu — formani tashqi ma'lumot bilan sinxronlash, shuning uchun
  // effekt. «Tayyor» belgisi esa holat emas, hisoblanadi (pastda).
  useEffect(() => {
    if (!isValidPhone) {
      clearCustomerFields();
      return;
    }
    if (phoneChecking) return;

    if (phoneCheck && !phoneCheck.available && phoneCheck.customer) {
      const customer = phoneCheck.customer;
      const lat = parseMapCoordinate(customer.locationLat);
      const lng = parseMapCoordinate(customer.locationLng);
      // Telefon tekshiruvi oynaga qaytilganda qayta keladi — ism faqat BOSHQA
      // odam topilganda yoziladi, aks holda operator yozgan ism o'chib ketardi.
      const samePerson = form.getValues("customerId") === customer.id;
      form.setValue("customerId", customer.id);
      form.setValue("customerNameUnknown", customer.nameUnknown === true);
      if (!samePerson) {
        // Ismsiz odamda ism o'rnida raqam turadi — maydon bo'sh, operator yozadi.
        form.setValue(
          "fullName",
          customer.nameUnknown ? "" : customer.fullName,
        );
      }
      // Shu odam allaqachon to'ldirilgan: oynaga qaytilganda kelgan javob
      // operator tuzatgan manzilni kartadagisi bilan bosib ketmasin.
      if (filledFor.current === customer.id) return;
      filledFor.current = customer.id;
      placedFor.current = null;
      form.setValue("phoneNumber2", customer.phoneNumber2 ?? "");
      // Kabinet/bot yozgan to'liq matn («ko'cha · podyezd … · Mo'ljal») —
      // ko'cha «Manzil» ga, qolgani maydonlarga (ilgari hammasi bitta qatorda edi).
      {
        const split = splitFullAddress(customer.address);
        form.setValue("address", split.address);
        form.setValue(
          "addressDetails",
          [split.details, customer.addressDetails ?? ""].filter((x) => x.trim()).join(" · "),
        );
      }
      form.setValue("locationLat", lat ?? undefined);
      form.setValue("locationLng", lng ?? undefined);
      form.setValue(
        "locationSource",
        lat != null ? formPinSource(customer.locationSource) : undefined,
      );
      form.setValue(
        "segment",
        (customer.segment ?? "") as OperatorCallFormData["segment"],
      );
      form.setValue(
        "source",
        customer.source as OperatorCallFormData["source"],
      );
      form.setValue("sourceNote", customer.sourceNote ?? "");
      return;
    }

    clearCustomerFields();
  }, [
    phoneCheck,
    phoneChecking,
    debouncedPhone,
    isValidPhone,
    form,
    clearCustomerFields,
  ]);

  // Mijoz so'rovda ko'rsatgan joy kartadagidan USTUN: matni va nuqtasi birga.
  // Karta maydonlaridan keyin turadi — aks holda eski manzil uni bosardi.
  useEffect(() => {
    if (!botRequest || !filledFor.current) return;
    if (placedFor.current === botRequest.id) return;
    placedFor.current = botRequest.id;
    const place = requestPlace(botRequest, t("operatorCall.addr.requestPoint"));
    if (!place) return;
    form.setValue("address", place.address);
    form.setValue("addressDetails", place.details);
    form.setValue("locationLat", place.lat);
    form.setValue("locationLng", place.lng);
    // Mijozning o'zi belgilagan nuqta — aniq joy (saqlangan manzil bilan bir xil).
    form.setValue("locationSource", place.lat != null ? "office" : undefined);
  }, [botRequest, phoneCheck, phoneChecking, customerId, form, t]);

  useEffect(() => {
    if (urlFollowUpId || !pendingFollowUp?.id) return;
    form.setValue("followUpId", pendingFollowUp.id);
  }, [pendingFollowUp?.id, urlFollowUpId, form]);

  /** Qidiruv tugadi — mijoz maydonlarini ko'rsatish mumkin. */
  const lookupReady = isValidPhone && !phoneChecking;

  const compact = Boolean(embedded?.compact);
  const [openRow, setOpenRow] = useState<string | null>(null);
  /** Mijoz izohi haydovchiga (yuvuvchiga) boradimi — qisqa tasdiqda yoqilgan. */
  const [shareComment, setShareComment] = useState(true);
  const driverNote = useWatch({ control: form.control, name: "driverNote" }) ?? "";
  const onSiteNote = useWatch({ control: form.control, name: "onSiteNote" }) ?? "";
  const address = useWatch({ control: form.control, name: "address" }) ?? "";
  const addressDetails = useWatch({ control: form.control, name: "addressDetails" }) ?? "";
  const locationLat = useWatch({ control: form.control, name: "locationLat" });
  const queryClient = useQueryClient();
  const [extraOpen, setExtraOpen] = useState(false);
  /** Saqlashda server promokodni rad etdi — kodsiz saqlash taklif qilinadi. */
  const [promoRejected, setPromoRejected] = useState<PromotionRejection | null>(null);
  /** Izoh kimga tegishli bo'lsa, o'sha maydonga (bir marta). */
  const commentField = () =>
    isOnSite
      ? ("onSiteNote" as const)
      : form.getValues("pickupMode") === "driver"
        ? ("driverNote" as const)
        : ("notes" as const);
  const withComment = (current: string) => {
    const said = botRequest?.comment?.trim();
    if (!compact || !shareComment || !said || current.includes(said)) return current;
    return [current.trim(), said].filter(Boolean).join("\n").slice(0, 1000);
  };
  const expand = () => {
    const field = commentField();
    form.setValue(field, withComment(form.getValues(field) ?? ""), { shouldDirty: true });
    embedded?.onExpand?.();
  };
  const onInvalid = (errors: FieldErrors<OperatorCallFormData>) => {
    // Qisqa ko'rinishda xato maydon yashirin — to'liq forma o'zi ochiladi.
    if (compact) expand();
    if (EXTRA_FIELDS.some((name) => errors[name])) setExtraOpen(true);
    // Saqlash tugmasi doim ko'z oldida, xato esa tepada bo'lishi mumkin: olib
    // bormasa «tugma ishlamayapti» bo'lib ko'rinardi. Bo'lim ochilib ulgursin.
    requestAnimationFrame(() =>
      requestAnimationFrame(() =>
        document
          .querySelector('[data-order-form] :is([aria-invalid="true"], [data-form-error])')
          ?.scrollIntoView({ block: "center", behavior: "smooth" }),
      ),
    );
  };
  const onSubmit = async (values: OperatorCallFormData) => {
    const field = commentField();
    const data = { ...values, [field]: withComment(values[field] ?? "") };
    let result;
    try {
      result = await handleCall.mutateAsync(data);
    } catch (error) {
      // Yangi mijoz saqlanib, buyurtma ochilmagan bo'lishi mumkin — qayta
      // yuborishda «raqam band» chiqmasin, mijoz topilgan holga o'tadi.
      if (!data.customerId) {
        await queryClient.invalidateQueries({
          queryKey: queryKeys.customers.phoneCheck(debouncedPhone),
        });
      }
      // Xabarni hook aytadi, promokodnikini — shu sahifadagi oyna.
      setPromoRejected(promoRejectionOf(error));
      return;
    }
    if (embedded) {
      embedded.onSaved();
      return;
    }
    if (result.outcome === "order" && result.order) {
      navigate(`/orders/${result.order.id}`);
      return;
    }
    if (result.outcome === "follow_up") {
      // «Keyinroq» endi murojaat — qayta qo'ng'iroq «Murojaatlar» da turadi.
      navigate("/order-requests");
      return;
    }
    navigate("/orders");
  };

  // Obuna tugagan bo'lsa formani ochish ma'nosiz — server baribir 402 beradi.
  // Foydalanuvchi butun formani to'ldirib bo'lgach xato ko'rmasin.
  if (writeBlocked) return <SubscriptionLockedNotice />;

  if (isLoading) return <LoadingState />;

  const drivers = [
    { value: "", label: t("common.options.unselected") },
    ...(formData?.drivers.map((d) => ({ value: d.id, label: d.fullName })) ??
      []),
  ];
  const onSiteWashers = [
    { value: "", label: t("common.options.unselected") },
    ...(formData?.onSiteWashers.map((worker) => ({
      value: worker.id,
      label: worker.fullName,
    })) ?? []),
  ];

  const hasExistingCustomer = Boolean(customerId);
  const isInactiveCustomer = Boolean(phoneCheck?.inactive);
  const showNewCustomerFields =
    lookupReady && isValidPhone && !hasExistingCustomer;
  const pendingFollowUpBanner = resolvePendingFollowUpBanner({
    hasExistingCustomer,
    urlFollowUpId,
    pendingFollowUp,
  });

  const isOrder = outcome === "order";
  /** Hech kim mijoznikiga bormaydigan tomondagi uydagi ishlar. */
  const skippedLegs: AddonLeg[] = isOnSite
    ? []
    : [
        ...(pickupMode === "customer" ? (["pickup"] as const) : []),
        ...(deliveryMode === "customer" ? (["delivery"] as const) : []),
      ];
  /** Mijoz Kabinetda belgilagan ishlar — faqat o'shalari, olib tashlash mumkin. */
  const requestedWorks = isOnSite
    ? []
    : addonGroups(formData?.services ?? [])
        .map((g) => ({
          ...g,
          options: g.options.filter(
            (o) =>
              !skippedLegs.includes(o.leg) &&
              requestedPicks.some((p) => p.serviceId === g.serviceId && p.addonId === o.addonId),
          ),
        }))
        .filter((g) => g.options.length);
  const readyHint = (type: "standard" | "express", fallbackKey: string) => {
    const days = orderTypeLeadDays?.[type];
    if (days == null) return t(fallbackKey);
    if (days === 0) return t("createOrder.where.readySameDay");
    return t(workingDays ? "createOrder.where.readyWorkDays" : "createOrder.where.readyDays", { days });
  };

  // ─── Formaning bo'limlari: to'liq formada ham, qisqa tasdiqda ham SHULAR ───
  const modeBlock = (
    <>
                      <div
                        role="radiogroup"
                        aria-label={t("createOrder.fields.fulfillmentMode")}
                        className="grid gap-2 sm:grid-cols-2"
                      >
                        {MODES.map((m) => (
                          <ChoiceCard
                            key={m.value}
                            look="soft"
                            icon={m.icon}
                            title={t(`fulfillmentMode.${m.value}`)}
                            hint={t(m.hintKey)}
                            selected={fulfillmentMode === m.value}
                            onSelect={() =>
                              form.setValue("fulfillmentMode", m.value, {
                                shouldDirty: true,
                                shouldValidate: true,
                              })
                            }
                          />
                        ))}
                      </div>
    </>
  );
  const itemsBlock = (
    <>
                      <ExpectedItemsPicker
                        services={catalogServices}
                        value={expectedItems ?? []}
                        onChange={(next) =>
                          form.setValue("expectedItems", next, { shouldDirty: true })
                        }
                      />
                      {requestedWorks.length ? (
                        <div className="space-y-2 border-t border-border/70 pt-4">
                          <p className="text-sm font-medium">{t("createOrder.said.requestedWorks")}</p>
                          <OrderAddonsPicker
                            groups={requestedWorks}
                            value={serviceAddons ?? []}
                            onChange={(value) =>
                              form.setValue("serviceAddons", value, { shouldDirty: true })
                            }
                          />
                        </div>
                      ) : null}
    </>
  );
  const pickupModeBlock = (
    <>
                      {isOnSite ? null : (
                        <div
                          role="radiogroup"
                          aria-label={t("createOrder.fields.pickupMode")}
                          className="grid gap-2 sm:grid-cols-2"
                        >
                          {PICKUPS.map((m) => (
                            <ChoiceCard
                              key={m.value}
                              look="soft"
                              icon={m.icon}
                              title={t(`createOrder.where.${m.value}`)}
                              hint={t(`createOrder.where.${m.value}Hint`)}
                              selected={pickupMode === m.value}
                              onSelect={() =>
                                form.setValue("pickupMode", m.value, {
                                  shouldDirty: true,
                                  shouldValidate: true,
                                })
                              }
                            />
                          ))}
                        </div>
                      )}
    </>
  );
  const addressBlock = (
    <>
                      <div className="space-y-2">
                        <p className="text-sm font-medium">{t("operatorCall.addressSection")}</p>
                        {hasExistingCustomer ? (
                          <p className="text-sm text-muted-foreground">
                            {t("operatorCall.addr.overrideHint")}
                          </p>
                        ) : null}
                        <OrderAddressBlock customerId={hasExistingCustomer ? customerId : null} />
                      </div>
    </>
  );
  const timeBlock = (
    <>
                      {isOnSite ? (
                        <>
                          <div>
                            <label className="mb-1 block text-sm font-medium">
                              {t("createOrder.fields.onSiteScheduledAt")}
                            </label>
                            <DateTimeField
                              value={onSiteScheduledAt}
                              onChange={(next) => form.setValue("onSiteScheduledAt", next)}
                            />
                            {/*
                              Mijozga aytiladigan YAGONA vaqt shu. Alohida
                              «Va'da muddati» maydoni ATAYLAB yo'q: ikkita
                              sana bo'lsa qaysi biri haqiqiy ekani noaniq
                              qolardi va tashrif ko'chirilganda muddat eski
                              sanada qotib turardi.
                            */}
                            <p className="mt-1.5 text-sm text-muted-foreground">
                              {t("createOrder.fields.onSiteScheduledAtHint")}
                            </p>
                          </div>
                          <FormSearchableSelect<OperatorCallFormData>
                            name="onSiteWasherId"
                            label={t("createOrder.fields.onSiteWasher")}
                            hint={t("createOrder.fields.onSiteWasherPool")}
                            options={onSiteWashers}
                          />
                          <FormTextarea<OperatorCallFormData>
                            name="onSiteNote"
                            label={t("createOrder.fields.onSiteNote")}
                            placeholder={t("createOrder.fields.onSiteNotePlaceholder")}
                          />
                        </>
                      ) : null}

                      {!isOnSite && pickupMode === "driver" ? (
                        <TimeWindowField
                          label={t("createOrder.fields.pickupScheduledAt")}
                          value={pickupWindow ?? null}
                          onChange={(value) =>
                            form.setValue("pickupWindow", value, { shouldDirty: true })
                          }
                        />
                      ) : null}
    </>
  );
  const readyBlock = (
    <>
                      {isOnSite ? null : (
                        <div className="space-y-2">
                          <div className="flex min-h-8 flex-wrap items-center justify-between gap-x-3">
                            <p className="text-sm font-medium">{t("createOrder.where.ready")}</p>
                            {leadDays != null ? (
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                className="-mr-2 text-primary hover:text-primary max-sm:-ml-3"
                                onClick={() => {
                                  if (manualPromise) {
                                    form.setValue("promisedAt", "", { shouldDirty: true });
                                  }
                                  setManualPromise(!manualPromise);
                                }}
                              >
                                {t(
                                  manualPromise
                                    ? "createOrder.fields.promisedAtUseAuto"
                                    : "createOrder.fields.promisedAtOverride",
                                )}
                              </Button>
                            ) : null}
                          </div>
                          <div
                            role="radiogroup"
                            aria-label={t("createOrder.fields.orderType")}
                            className="grid gap-2 sm:grid-cols-2"
                          >
                            {TYPES.map((m) => (
                              <ChoiceCard
                                key={m.value}
                                look="outline"
                                icon={m.icon}
                                title={t(`orderType.${m.value}`)}
                                hint={readyHint(m.value, m.hintKey)}
                                selected={orderType === m.value}
                                onSelect={() =>
                                  form.setValue("orderType", m.value, {
                                    shouldDirty: true,
                                    shouldValidate: true,
                                  })
                                }
                              />
                            ))}
                          </div>
                          {leadDays == null || manualPromise ? (
                            <FormInput<OperatorCallFormData>
                              name="promisedAt"
                              type="datetime-local"
                              label={t("createOrder.fields.promisedAt")}
                              hint={t(
                                leadDays == null
                                  ? "createOrder.fields.promisedAtHint"
                                  : "createOrder.fields.promisedAtManualHint",
                              )}
                            />
                          ) : null}
                          {manualPromiseDayOff ? (
                            <InfoCallout tone="warning">
                              {t("createOrder.fields.promisedAtDayOff")}
                            </InfoCallout>
                          ) : null}
                        </div>
                      )}
    </>
  );
  const consentBlock = (
    <>
                  {branding?.promoSmsOn &&
                  (showNewCustomerFields ||
                    (hasExistingCustomer &&
                      phoneCheck?.customer &&
                      !phoneCheck.customer.promoSmsConsentAt &&
                      !phoneCheck.customer.smsOptOut)) ? (
                    <label className="flex cursor-pointer items-start gap-3 rounded-xl bg-card p-4 shadow-[var(--shadow-card)] ring-1 ring-border/60 sm:px-6">
                      <Checkbox
                        checked={promoSmsConsent}
                        onCheckedChange={(v) => form.setValue("promoSmsConsent", v === true)}
                        className="mt-0.5"
                      />
                      <span className="text-sm">
                        <span className="font-medium">{t("operatorCall.promoSms")}</span>
                        <span className="mt-0.5 block text-muted-foreground">
                          {t("operatorCall.promoSmsHint")}
                        </span>
                      </span>
                    </label>
                  ) : null}
    </>
  );
  const openOrdersBlock = (
    <>
              {phoneCheck?.openOrders?.length && hasExistingCustomer ? (
                <InfoCallout tone="warning" title={t("createOrder.openOrder.title")}>
                  <ul className="space-y-1">
                    {phoneCheck.openOrders.map((o) => (
                      <li key={o.id}>
                        <Link
                          to={`/orders/${o.id}`}
                          target="_blank"
                          className="font-medium underline underline-offset-2"
                        >
                          {t("createOrder.openOrder.number", { number: o.orderNumber })}
                        </Link>
                        {`: ${[
                          orderStatus[o.status] ?? o.status,
                          o.itemCount
                            ? t("createOrder.openOrder.items", { count: o.itemCount })
                            : expectedItemsText(t, o.expectedItems),
                        ]
                          .filter(Boolean)
                          .join(", ")}`}
                      </li>
                    ))}
                  </ul>
                </InfoCallout>
              ) : null}
    </>
  );
  // ─── Qisqa tasdiq (murojaatdan): mijoz aytgani ko'rinadi, bitta tugma ───
  const comment = botRequest?.comment?.trim() ?? "";
  const giftNow = phoneCheck?.perks?.gifts.find((g) => !g.code);
  const promoCode = botRequest?.promoCode ?? "";
  const quickPerks = phoneCheck?.perks
    ? {
        ...phoneCheck.perks,
        gifts: phoneCheck.perks.gifts.filter((g) => promoCode || g.id !== giftNow?.id),
      }
    : null;
  const toggleRow = (key: string) => setOpenRow((cur) => (cur === key ? null : key));
  const placeText = addressText([address]);
  const noPlace = !placeText && locationLat == null;
  const pickupWire = draftAsWire(pickupWindow);
  const quickView =
    compact && lookupReady && hasExistingCustomer ? (
      <>
        <div className="divide-y divide-border/70 border-b border-border/70">
          {/* Sovg'a pastda o'z qatorida — yorliqda takrorlanmaydi. */}
          {quickPerks && hasPerks(quickPerks) ? (
            <CustomerPerkTags short perks={quickPerks} className="px-4 py-3 sm:px-5" />
          ) : null}
          {phoneCheck?.customer?.isBlacklisted || phoneCheck?.openOrders?.length || customerNameUnknown ? (
            <div className="space-y-3 px-4 py-3 sm:px-5">
              {phoneCheck?.customer?.isBlacklisted ? (
                <InfoCallout tone="warning">{t("customers.blacklistWarning")}</InfoCallout>
              ) : null}
              {openOrdersBlock}
              {customerNameUnknown ? (
                <FormInput<OperatorCallFormData>
                  name="fullName"
                  label={t("common.fields.fullName")}
                  hint={t("operatorCall.unknownName.hint")}
                />
              ) : null}
            </div>
          ) : null}
          <QuickOrderRow
            icon={ShoppingBag}
            label={t("createOrder.quick.items")}
            value={
              expectedItemsText(t, expectedItems) || t("createOrder.quick.notSaid")
            }
            tone={expectedItems?.length ? "plain" : "missing"}
            sub={t(`fulfillmentMode.${isOnSite ? "on_site" : "workshop"}`)}
            open={openRow === "items"}
            onToggle={() => toggleRow("items")}
          >
            {modeBlock}
            {itemsBlock}
          </QuickOrderRow>
          <QuickOrderRow
            icon={MapPin}
            label={t(
              isOnSite
                ? "createOrder.quick.placeOnSite"
                : pickupMode === "customer"
                  ? "createOrder.quick.placeIntake"
                  : "createOrder.quick.place",
            )}
            value={
              !isOnSite && pickupMode === "customer"
                ? t("createOrder.where.customer")
                : noPlace
                  ? t("createOrder.quick.notSaid")
                  : placeText || t("operatorCall.addr.noText")
            }
            sub={
              !isOnSite && pickupMode === "customer"
                ? null
                : [
                    addressText([addressDetails]),
                    locationLat == null && !noPlace ? t("operatorCall.addr.noPin") : null,
                  ]
                    .filter(Boolean)
                    .join(". ") || null
            }
            tone={(isOnSite || pickupMode === "driver") && noPlace ? "missing" : "plain"}
            open={openRow === "place"}
            onToggle={() => toggleRow("place")}
          >
            {pickupModeBlock}
            {addressBlock}
          </QuickOrderRow>
          {isOnSite || pickupMode === "driver" ? (
            <QuickOrderRow
              icon={CalendarClock}
              label={t(isOnSite ? "createOrder.fields.onSiteScheduledAt" : "createOrder.quick.time")}
              value={
                isOnSite
                  ? onSiteScheduledAt
                    ? formatDateTime(new Date(onSiteScheduledAt).toISOString())
                    : t("createOrder.quick.noTime")
                  : pickupWire
                    ? describeTimeWindow(t, pickupWire)
                    : t("createOrder.quick.noTime")
              }
              open={openRow === "time"}
              onToggle={() => toggleRow("time")}
            >
              {timeBlock}
            </QuickOrderRow>
          ) : null}
          {isOnSite ? null : (
            <QuickOrderRow
              icon={CalendarCheck}
              label={t("createOrder.where.ready")}
              value={
                manualPromise && manualPromiseValue
                  ? formatDateTime(new Date(manualPromiseValue).toISOString())
                  : readyHint(
                      orderType === "express" ? "express" : "standard",
                      orderType === "express"
                        ? "createOrder.fields.orderTypeExpressHint"
                        : "createOrder.fields.orderTypeStandardHint",
                    )
              }
              sub={t(`orderType.${orderType === "express" ? "express" : "standard"}`)}
              open={openRow === "ready"}
              onToggle={() => toggleRow("ready")}
            >
              {readyBlock}
            </QuickOrderRow>
          )}
          {botRequest && promoCode ? <QuickPromoRow request={botRequest} /> : null}
          {giftNow && !promoCode ? (
            <QuickOrderRow
              icon={Gift}
              tone="gift"
              label={t("createOrder.quick.gift")}
              value={perkGiftValue(giftNow, t)}
              sub={t("createOrder.quick.giftHint")}
            />
          ) : null}
          {comment ? (
            <QuickOrderRow
              icon={MessageSquareText}
              label={t("orderRequests.rows.comment")}
              value={comment}
              sub={t(
                isOnSite
                  ? "createOrder.quick.commentWasher"
                  : pickupMode === "driver"
                    ? "createOrder.quick.commentDriver"
                    : "createOrder.quick.commentOrder",
              )}
              action={
                <Switch
                  className="mt-2"
                  checked={shareComment}
                  onCheckedChange={setShareComment}
                  aria-label={t("orderRequests.rows.comment")}
                />
              }
            />
          ) : null}
        </div>
        <div className="p-4 empty:hidden sm:px-5">{consentBlock}</div>
      </>
    ) : null;
  return (
    <div className="space-y-6 select-none">
      {embedded ? null : (
      <PageHeader
        title={t("operatorCall.title")}
        description={t("operatorCall.description")}
        icon={PhoneCall}
        back={{ to: "/orders", label: t("nav.orders") }}
      />
      )}

      <Form {...form}>
        <form data-order-form onSubmit={form.handleSubmit(onSubmit, onInvalid)} className="@container">
          {quickView}
          <div className={cn("grid gap-4", isOrder && lookupReady && PRICE_LAYOUT, quickView && "hidden")}>
          {quickView ? null : (
          <>
          {botRequest ? (
            <OrderRequestReference
              request={botRequest}
              notes={[notes, driverNote, onSiteNote].join("\n")}
              onAddToNotes={(text) => {
                form.setValue(
                  "notes",
                  (notes.trim() ? `${notes.trim()}\n${text}` : text).slice(0, 1000),
                  { shouldDirty: true },
                );
                // Izoh yig'ilgan bo'limda — qo'shilgani ko'rinsin.
                setExtraOpen(true);
              }}
            />
          ) : null}

          <Card>
            <CardHeader>
              <CardTitle>{t("common.fields.customer")}</CardTitle>
              <CardDescription>
                {t("operatorCall.sections.phoneHint")}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <FormInput<OperatorCallFormData>
                name="lookupPhone"
                label={t("common.fields.phone")}
                phone
                checking={phoneChecking && isValidPhone}
              />

              {hasExistingCustomer && phoneCheck?.customer ? (
                <div
                  className={cn(
                    "flex items-start gap-3 rounded-xl border p-4",
                    isInactiveCustomer
                      ? "border-amber-200 bg-amber-50/50 dark:border-amber-900/40 dark:bg-amber-400/8"
                      : "border-emerald-200 bg-emerald-50/50 dark:border-emerald-900/40 dark:bg-emerald-400/8",
                  )}
                >
                  <div
                    className={cn(
                      "flex size-11 shrink-0 items-center justify-center rounded-xl",
                      isInactiveCustomer
                        ? "bg-amber-100 text-amber-600 dark:bg-amber-400/12 dark:text-amber-400"
                        : "bg-emerald-100 text-emerald-600 dark:bg-emerald-400/12 dark:text-emerald-400",
                    )}
                  >
                    <User className="size-5" />
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="font-semibold">
                        {phoneCheck.customer.nameUnknown
                          ? t("operatorCall.unknownName.title")
                          : phoneCheck.customer.fullName}
                      </p>
                      <CustomerSegmentBadge
                        segment={phoneCheck.customer.segment}
                      />
                      {phoneCheck.customer.isBlacklisted ? (
                        <CustomerBlacklistBadge />
                      ) : null}
                    </div>
                    {phoneCheck.customer.isBlacklisted ? (
                      <p className="mt-1 text-sm text-destructive">
                        {t("customers.blacklistWarning")}
                      </p>
                    ) : null}
                    {isInactiveCustomer ? (
                      <p className="mt-1 text-sm text-amber-800 dark:text-amber-300">
                        {t("customers.inactiveOrderHint")}
                      </p>
                    ) : null}
                    <p className="mt-0.5 text-sm text-muted-foreground">
                      {formatPhoneOrDash(phoneCheck.customer.phoneNumber)}
                    </p>
                    <CustomerPerkTags perks={phoneCheck.perks} className="mt-2.5" />
                  </div>
                </div>
              ) : null}

              {hasExistingCustomer && customerNameUnknown ? (
                <FormInput<OperatorCallFormData>
                  name="fullName"
                  label={t("common.fields.fullName")}
                  hint={t("operatorCall.unknownName.hint")}
                />
              ) : null}

              {openOrdersBlock}

              {openRequest ? (
                <InfoCallout
                  tone="warning"
                  icon={CalendarClock}
                  title={t("operatorCall.openRequest.title", {
                    source: t(`orderRequests.sources.${openRequest.source}`),
                    date: formatDateTime(openRequest.createdAt),
                  })}
                >
                  <p>{t("operatorCall.openRequest.description")}</p>
                  <Link
                    to={`/order-requests?id=${openRequest.id}`}
                    className="mt-1 inline-block font-medium underline underline-offset-2"
                  >
                    {t("operatorCall.openRequest.open")}
                  </Link>
                </InfoCallout>
              ) : null}

              {pendingFollowUpBanner === "discovered" ? (
                <InfoCallout
                  tone="warning"
                  icon={CalendarClock}
                  title={t("operatorCall.pendingFollowUp.title")}
                >
                  {t("operatorCall.pendingFollowUp.description", {
                    date: formatDateTime(pendingFollowUp!.scheduledAt),
                  })}
                </InfoCallout>
              ) : null}

              {pendingFollowUpBanner === "fromScheduled" ? (
                <InfoCallout
                  tone="primary"
                  icon={CalendarClock}
                  title={t("operatorCall.pendingFollowUp.fromScheduled.title")}
                >
                  {t("operatorCall.pendingFollowUp.fromScheduled.description")}
                </InfoCallout>
              ) : null}

              {showNewCustomerFields ? (
                <div className="rounded-xl border border-primary/20 bg-primary/3 dark:border-primary/30 dark:bg-transparent">
                  <div className="flex items-start gap-3 border-b border-primary/10 px-4 py-3.5 dark:border-primary/20 sm:px-5">
                    <div className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary dark:bg-primary/15">
                      <UserPlus className="size-5" />
                    </div>
                    <div className="min-w-0 pt-0.5">
                      <p className="font-semibold text-foreground">
                        {t("operatorCall.newCustomer")}
                      </p>
                      <p className="mt-0.5 text-sm text-muted-foreground">
                        {t("operatorCall.newCustomerHint")}
                      </p>
                    </div>
                  </div>
                  <div className="px-4 py-4 sm:px-5 sm:py-5">
                    <OperatorCallNewCustomerFields />
                  </div>
                </div>
              ) : null}

              {lookupReady && !fromRequest ? (
                <>
                  <div className="space-y-2">
                    <p className="text-sm font-medium">
                      {t("operatorCall.channelLabel")}
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {PICKABLE_CONTACT_CHANNELS.map((value) => (
                        <button
                          key={value}
                          type="button"
                          aria-pressed={channel === value}
                          onClick={() =>
                            form.setValue("channel", value, {
                              shouldValidate: Boolean(channelError),
                            })
                          }
                          className={cn(
                            "rounded-full border px-3 py-1.5 text-sm font-medium transition-colors max-sm:py-2",
                            channel === value
                              ? "border-primary bg-primary text-primary-foreground"
                              : "border-border hover:bg-muted/60",
                          )}
                        >
                          {t(`operatorCall.channels.${value}`)}
                        </button>
                      ))}
                    </div>
                    {channelError ? (
                      <p data-form-error className="text-[0.8rem] font-medium text-destructive">
                        {t("operatorCall.channelRequired")}
                      </p>
                    ) : null}
                  </div>
                  <p className="text-sm font-medium">
                    {t("operatorCall.resultLabel")}
                  </p>
                  <div className="grid grid-cols-3 gap-2 sm:gap-3">
                    {OUTCOME_OPTIONS.map((option) => {
                      const Icon = option.icon;
                      const selected = outcome === option.value;
                      return (
                        <button
                          key={option.value}
                          type="button"
                          disabled={
                            option.value === "order" && isInactiveCustomer
                          }
                          onClick={() => form.setValue("outcome", option.value)}
                          className={cn(
                            "group flex flex-col items-center gap-2.5 rounded-xl border px-1.5 py-3.5 text-center text-sm transition-all sm:p-4",
                            option.value === "order" &&
                              isInactiveCustomer &&
                              "cursor-not-allowed opacity-50",
                            selected
                              ? outcomeSelectedCard[option.tone]
                              : "border-border hover:border-muted-foreground/30 hover:bg-muted/40",
                          )}
                        >
                          <span
                            className={cn(
                              "flex size-11 items-center justify-center rounded-full transition-colors",
                              selected
                                ? outcomeSelectedChip[option.tone]
                                : "bg-muted text-muted-foreground group-hover:bg-muted/70",
                            )}
                          >
                            <Icon size={20} />
                          </span>
                          <span
                            className={cn(
                              "font-medium",
                              selected
                                ? outcomeSelectedText[option.tone]
                                : "text-foreground",
                            )}
                          >
                            {t(option.labelKey)}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </>
              ) : null}
            </CardContent>
          </Card>

          {lookupReady && isValidPhone ? (
            <>
              {isOrder ? (
                <>
                  <Card>
                    <CardHeader>
                      <CardTitle>{t("createOrder.said.title")}</CardTitle>
                      <CardDescription>
                        {t(
                          isOnSite
                            ? "createOrder.said.hintOnSite"
                            : pickupMode === "customer"
                              ? "createOrder.said.hintIntake"
                              : "createOrder.said.hintDriver",
                        )}
                      </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-4">
                      {/* Bajarish turi — BIRINCHI tanlov: buyumlar, narx va keyingi savollar undan chiqadi. */}
                      {modeBlock}
                      {itemsBlock}
                    </CardContent>
                  </Card>

                  {/* Keng joyda o'ng ustun, tor joyda buyumlardan keyin. */}
                  <div className={PRICE_COLUMN}>
                    <ServicePricePanel
                      services={formData?.services ?? []}
                      said={expectedItems ?? []}
                      onSite={isOnSite}
                      express={orderType === "express"}
                      skipLegs={skippedLegs}
                    />
                  </div>

                  <Card>
                    <CardHeader>
                      <CardTitle>
                        {t(
                          isOnSite
                            ? "createOrder.where.titleOnSite"
                            : pickupMode === "customer"
                              ? "createOrder.where.titleIntake"
                              : "createOrder.where.title",
                        )}
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-5">
                      {pickupModeBlock}

                      {addressBlock}

                      {timeBlock}

                      {/*
                        Tur — TSEXGA tegishli tushuncha: buyum olib ketiladi va necha
                        kunda qaytariladi. Joyida yuvishda buyum hech qayerga ketmaydi,
                        shuning uchun bu blok umuman ko‘rsatilmaydi (yashirin emas — yo‘q).
                      */}
                      {readyBlock}

                      {!isOnSite && pickupMode === "driver" ? (
                        <FormTextarea<OperatorCallFormData>
                          name="driverNote"
                          label={t("createOrder.fields.driverNote")}
                          placeholder={t("createOrder.where.driverNotePlaceholder")}
                        />
                      ) : null}
                    </CardContent>
                  </Card>

                  <OrderExtraSettings
                    open={extraOpen}
                    onOpenChange={setExtraOpen}
                    isOnSite={isOnSite}
                    drivers={drivers}
                    services={catalogServices}
                  />

                  {/* Aksiya SMS'iga rozilik — operator mijozdan so'raydi. Standartda
                      BELGILANGAN (rahbar qarori); «yo'q» desa olib tashlanadi. Rozi
                      yoki voz kechgan mijozda savol yo'q. */}
                  {consentBlock}
                </>
              ) : null}

              {outcome === "follow_up" ? (
                <Card>
                  <CardHeader>
                    <CardTitle>{t("operatorCall.sections.followUp")}</CardTitle>
                    <CardDescription>
                      {t("operatorCall.sections.followUpHint")}
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="grid gap-4">
                    <div>
                      <label className="mb-1 block text-sm font-medium">
                        {t("operatorCall.fields.scheduledAt")}
                      </label>
                      <DateTimeField
                        value={followUpScheduledAt}
                        onChange={(next) =>
                          form.setValue("followUpScheduledAt", next)
                        }
                      />
                    </div>
                    <FormSelect<OperatorCallFormData>
                      name="followUpReasonCategory"
                      label={t("operatorCall.fields.followUpReasonCategory")}
                      placeholder={t("common.actions.select")}
                      options={followUpDeferReasonOptions}
                      hint={
                        followUpReasonCategory &&
                        followUpReasonCategory !== "other"
                          ? t(
                              `followUpDeferReasonHints.${followUpReasonCategory}`,
                            )
                          : undefined
                      }
                    />
                    {followUpReasonCategory === "other" ? (
                      <FormTextarea<OperatorCallFormData>
                        name="followUpNotes"
                        label={t("common.fields.notes")}
                        placeholder={t(
                          "operatorCall.fields.followUpNotesPlaceholder",
                        )}
                      />
                    ) : null}
                  </CardContent>
                </Card>
              ) : null}

              {outcome === "declined" ? (
                <Card>
                  <CardHeader>
                    <CardTitle>{t("operatorCall.sections.declined")}</CardTitle>
                    <CardDescription>
                      {t("operatorCall.sections.declinedHint")}
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="grid gap-4">
                    <FormSelect<OperatorCallFormData>
                      name="declinedReasonCategory"
                      label={t("operatorCall.fields.declinedReasonCategory")}
                      placeholder={t("common.actions.select")}
                      options={operatorDeclineReasonOptions}
                      hint={
                        declinedReasonCategory &&
                        declinedReasonCategory !== "other"
                          ? t(
                              `operatorDeclineReasonHints.${declinedReasonCategory}`,
                            )
                          : undefined
                      }
                    />
                    {declinedReasonCategory === "other" ? (
                      <FormTextarea<OperatorCallFormData>
                        name="declinedNote"
                        label={t("operatorCall.fields.declinedNote")}
                        placeholder={t(
                          "operatorCall.fields.declinedNotePlaceholder",
                        )}
                      />
                    ) : null}
                  </CardContent>
                </Card>
              ) : null}
            </>
          ) : null}
          </>
          )}
          </div>

          {/* To'rdan tashqarida: grid katagi ichida `sticky` ekran pastiga yopishmaydi. */}
          {quickView ? (
            <div className="sticky bottom-0 z-20 flex gap-2.5 border-t border-border/70 bg-card p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] sm:px-5">
              <Button type="button" variant="outline" className="h-11 flex-1" onClick={expand}>
                {t("createOrder.quick.full")}
              </Button>
              <Button type="submit" disabled={handleCall.isPending} className="h-11 flex-[1.6]">
                <Check className="size-4" />
                {t(handleCall.isPending ? "common.actions.saving" : "createOrder.quick.open")}
              </Button>
            </div>
          ) : lookupReady ? (
            <div
              className={cn(
                "sticky z-20 mt-4 flex items-center gap-3 rounded-xl bg-card p-2.5 shadow-lg ring-1 ring-border sm:pl-5",
                // Telefonda pastki menyu ustida; yon panelda menyu yo'q.
                embedded ? "bottom-3" : "bottom-[calc(5.75rem+env(safe-area-inset-bottom))] lg:bottom-4",
              )}
            >
              <p className="hidden min-w-0 flex-1 truncate text-sm text-muted-foreground sm:block">
                {isOrder ? expectedItemsText(t, expectedItems) : null}
              </p>
              <Button
                type="button"
                variant="outline"
                className="max-sm:flex-1"
                onClick={() => (embedded ? embedded.onCancel() : navigate("/orders"))}
              >
                {t("common.actions.cancel")}
              </Button>
              <Button
                type="submit"
                disabled={handleCall.isPending}
                className="max-sm:flex-[1.6]"
              >
                {handleCall.isPending
                  ? t("common.actions.saving")
                  : t(isOrder ? "createOrder.actions.save" : "operatorCall.actions.submit")}
              </Button>
            </div>
          ) : null}
        </form>
      </Form>

      <ConfirmDialog
        open={!!promoRejected}
        onOpenChange={(open) => !open && setPromoRejected(null)}
        title={t("createOrder.promo.rejectedTitle")}
        description={t("createOrder.promo.rejectedText", {
          // Sabab matnlarining ba'zisi nuqtasiz — ikki gap yopishib qolmasin.
          reason: promoRejected
            ? t(`promotions.rejection.${promoRejected}`).replace(/\.?$/, ".")
            : "",
        })}
        confirmLabel={t("createOrder.promo.saveWithout")}
        confirmVariant="default"
        isLoading={handleCall.isPending}
        onConfirm={() => {
          setPromoRejected(null);
          form.setValue("promoCode", "");
          void form.handleSubmit(onSubmit, onInvalid)();
        }}
      />
    </div>
  );
}
