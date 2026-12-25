import { useCallback, useEffect, useMemo, useState } from "react";
import { useCustomerOrderRequests } from '@/modules/order-requests';
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { zodResolver } from "@hookform/resolvers/zod";
import { Controller, useForm, useWatch } from "react-hook-form";
import { useQuery } from "@tanstack/react-query";
import {
  PhoneCall,
  CalendarClock,
  Check,
  Clock3,
  Factory,
  MapPin,
  PhoneOff,
  ShoppingBag,
  TriangleAlert,
  User,
  UserPlus,
  Zap,
} from "lucide-react";
import { queryKeys } from "@/api";
import { CustomerSegmentBadge } from "@/components/customers/CustomerSegmentBadge";
import { CustomerBlacklistBadge } from "@/components/customers/CustomerBlacklistBadge";
import { OrderAddressBlock } from "@/components/orders/address/OrderAddressBlock";
import { splitFullAddress } from "@/modules/customers/address-details";
import { OperatorCallNewCustomerFields } from "@/components/follow-ups/OperatorCallNewCustomerFields";
import { parseMapCoordinate } from "@/lib/map-utils";
import { LogisticsModeSegment } from "@/components/orders/LogisticsModeSegment";
import { OrderRequestReference } from "@/components/orders/OrderRequestReference";
import { TimeWindowField } from "@/components/orders/TimeWindowField";
import { requestWhenDraft } from "@/modules/orders/utils/time-window";
import { useOrderRequest } from "@/modules/order-requests";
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
import { Switch } from "@/components/ui/switch";
import { Checkbox } from "@/components/ui/checkbox";
import { useCompanyBranding } from "@/modules/companies/hooks/useCompanyBranding";
import { PageHeader, LoadingState, InfoCallout } from "@/components/common";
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
import { ExpressPriceList } from "@/components/orders/ExpressPriceList";
import { OrderAddonsPicker } from "@/components/orders/OrderAddonsPicker";
import {
  addonGroups,
  catalogForFulfillment,
  picksFromRequest,
  usualPicks,
} from "@/modules/services";
import { useSubscriptionWriteBlocked } from "@/modules/subscription";
import { SubscriptionLockedNotice } from "@/components/subscription/SubscriptionLockedNotice";
import { phoneSchema } from "@/schemas/common";
import { OrderAgreedPriceSection, OrderPercentDiscountSection } from "@/pages/orders/OrderDiscountSection";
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
};

export function CreateOrderPage({ embedded }: { embedded?: EmbeddedOrderForm } = {}) {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const { followUpDeferReasonOptions, operatorDeclineReasonOptions } =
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
  const handleCall = useHandleOperatorCall();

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
  const driverId = useWatch({ control: form.control, name: "driverId" });
  const sameAsPickupDriver = useWatch({
    control: form.control,
    name: "sameAsPickupDriver",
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
    const draft = requestWhenDraft(botRequest.preferredWhen, botRequest.createdAt);
    if (draft) form.setValue("pickupWindow", draft);
  }, [botRequest, form]);
  const serviceAddons = useWatch({ control: form.control, name: "serviceAddons" });
  const orderAddonGroups = useMemo(
    () => addonGroups(formData?.services ?? []),
    [formData?.services],
  );
  // «Odatda qilinadi» ishlari va mijoz Kabinetda belgilagani — bir marta:
  // operator olib tashlagani qaytib belgilanmasin.
  const requestPending = fromRequest && !botRequest;
  useEffect(() => {
    if (requestPending || form.getValues("serviceAddons")) return;
    const requested = botRequest?.services ?? [];
    const picks = [
      ...picksFromRequest(requested, formData?.services ?? []),
      ...usualPicks(
        orderAddonGroups,
        requested.map((s) => s.id),
      ),
    ];
    if (picks.length) form.setValue("serviceAddons", picks);
  }, [requestPending, botRequest, formData, orderAddonGroups, form]);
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
  const isUrgent = useWatch({ control: form.control, name: "isUrgent" });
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

  const { data: phoneCheck, isFetching: phoneChecking } = useQuery({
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

  const clearCustomerFields = useCallback(() => {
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

  useEffect(() => {
    if (urlFollowUpId || !pendingFollowUp?.id) return;
    form.setValue("followUpId", pendingFollowUp.id);
  }, [pendingFollowUp?.id, urlFollowUpId, form]);

  /** Qidiruv tugadi — mijoz maydonlarini ko'rsatish mumkin. */
  const lookupReady = isValidPhone && !phoneChecking;

  useEffect(() => {
    if (!sameAsPickupDriver) return;
    form.setValue("deliveryDriverId", driverId ?? "");
  }, [driverId, sameAsPickupDriver, form]);

  const onSubmit = async (data: OperatorCallFormData) => {
    const result = await handleCall.mutateAsync(data);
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
    { value: "", label: t("createOrder.fields.driverPool") },
    ...(formData?.drivers.map((d) => ({ value: d.id, label: d.fullName })) ??
      []),
  ];
  const onSiteWashers = [
    { value: "", label: t("createOrder.fields.onSiteWasherPool") },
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
        <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
          {botRequest ? (
            <OrderRequestReference
              request={botRequest}
              notes={notes}
              onAddToNotes={(text) =>
                form.setValue(
                  "notes",
                  (notes.trim() ? `${notes.trim()}\n${text}` : text).slice(0, 1000),
                  { shouldDirty: true },
                )
              }
            />
          ) : null}

          <Card>
            <CardHeader>
              <CardTitle>{t("operatorCall.sections.phone")}</CardTitle>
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
            </CardContent>
          </Card>

          {lookupReady && isValidPhone ? (
            <>
              {!fromRequest ? (
              <Card>
                <CardHeader>
                  <CardTitle>{t("operatorCall.sections.outcome")}</CardTitle>
                  <CardDescription>
                    {t("operatorCall.sections.outcomeHint")}
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-5">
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
                            "rounded-full border px-3 py-1.5 text-sm font-medium transition-colors",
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
                      <p className="text-[0.8rem] font-medium text-destructive">
                        {t("operatorCall.channelRequired")}
                      </p>
                    ) : null}
                  </div>
                  <p className="text-sm font-medium">
                    {t("operatorCall.resultLabel")}
                  </p>
                  <div className="grid gap-3 sm:grid-cols-3">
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
                            "group flex flex-col items-center gap-2.5 rounded-xl border p-4 text-center text-sm transition-all",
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
                </CardContent>
              </Card>
              ) : null}

              {/* Aksiya SMS'iga rozilik — operator mijozdan so'raydi. Standartda
                  BELGILANGAN (rahbar qarori); «yo'q» desa olib tashlanadi. Rozi
                  yoki voz kechgan mijozda savol yo'q. */}
              {outcome === "order" &&
              branding?.promoSmsOn &&
              (showNewCustomerFields ||
                (hasExistingCustomer &&
                  phoneCheck?.customer &&
                  !phoneCheck.customer.promoSmsConsentAt &&
                  !phoneCheck.customer.smsOptOut)) ? (
                <label className="flex cursor-pointer items-start gap-3 rounded-xl bg-card p-4 shadow-[var(--shadow-card)] ring-1 ring-border/60">
                  <Checkbox
                    checked={promoSmsConsent}
                    onCheckedChange={(v) => form.setValue("promoSmsConsent", v === true)}
                    className="mt-0.5"
                  />
                  <span className="text-sm">
                    <span className="font-medium">{t("operatorCall.promoSms")}</span>
                    <span className="mt-0.5 block text-xs text-muted-foreground">{t("operatorCall.promoSmsHint")}</span>
                  </span>
                </label>
              ) : null}

              {outcome === "order" && (hasExistingCustomer || showNewCustomerFields) ? (
                <Card>
                  <CardHeader>
                    <CardTitle>{t("operatorCall.addressSection")}</CardTitle>
                    <CardDescription>
                      {hasExistingCustomer
                        ? t("operatorCall.addr.overrideHint")
                        : t("operatorCall.addressSectionHint")}
                    </CardDescription>
                  </CardHeader>
                  <CardContent>
              <OrderAddressBlock customerId={hasExistingCustomer ? customerId : null} />

                  </CardContent>
                </Card>
              ) : null}

              {outcome === "order" ? (
                <Card>
                  <CardHeader>
                    <CardTitle>{t("createOrder.sections.basicInfo")}</CardTitle>
                    <CardDescription>
                      {fulfillmentMode === "on_site"
                        ? t("createOrder.sections.basicInfoHintOnSite")
                        : t("createOrder.sections.basicInfoHintV3")}
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="grid gap-4">
                    <div className="space-y-2">
                      <p className="text-sm font-medium">
                        {t("createOrder.fields.fulfillmentMode")}
                      </p>
                      <div className="grid gap-2 sm:grid-cols-2">
                        {(
                          [
                            {
                              value: "workshop" as const,
                              icon: Factory,
                              hintKey:
                                "createOrder.fields.fulfillmentModeWorkshopHint",
                            },
                            {
                              value: "on_site" as const,
                              icon: MapPin,
                              hintKey:
                                "createOrder.fields.fulfillmentModeOnSiteHint",
                            },
                          ] as const
                        ).map((option) => {
                          const Icon = option.icon;
                          const selected = fulfillmentMode === option.value;
                          return (
                            <button
                              key={option.value}
                              type="button"
                              onClick={() =>
                                form.setValue("fulfillmentMode", option.value, {
                                  shouldDirty: true,
                                  shouldValidate: true,
                                })
                              }
                              className={cn(
                                "flex items-center gap-3 rounded-xl border p-3.5 text-left transition-all",
                                selected
                                  ? "border-primary bg-card shadow-sm dark:border-primary/60 dark:bg-elevated"
                                  : "border-transparent bg-muted/55 hover:bg-muted dark:bg-muted/35 dark:hover:bg-muted/55",
                              )}
                            >
                              <span
                                className={cn(
                                  "flex size-10 shrink-0 items-center justify-center rounded-full transition-colors",
                                  selected
                                    ? "bg-primary/15 text-primary"
                                    : "bg-card text-muted-foreground dark:bg-background",
                                )}
                              >
                                <Icon className="size-4" />
                              </span>
                              <span className="min-w-0 flex-1 pt-0.5">
                                <span className="block text-sm font-semibold text-foreground">
                                  {t(`fulfillmentMode.${option.value}`)}
                                </span>
                                <span className="mt-0.5 block text-sm text-muted-foreground">
                                  {t(option.hintKey)}
                                </span>
                              </span>
                              {selected ? (
                                <span
                                  className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border-2 border-primary bg-primary text-primary-foreground"
                                  aria-hidden
                                >
                                  <Check className="size-3 stroke-[3]" />
                                </span>
                              ) : null}
                            </button>
                          );
                        })}
                      </div>
                    </div>

                    {/*
                      Tur — SEXGA tegishli tushuncha: buyum olib ketiladi va necha
                      kunda qaytariladi. Joyida yuvishda buyum hech qayerga ketmaydi,
                      shuning uchun bu blok umuman ko‘rsatilmaydi (yashirin emas —
                      yo‘q). Shoshilinch esa ikkala rejimda ham bor.
                    */}
                    {isOnSite ? null : (
                      <>
                        {/*
                          Tur — ikkita aniq tanlov: dropdown emas, kartalar.
                          Shoshilinch alohida (turdan mustaqil).
                        */}
                        <div className="space-y-2">
                          <p className="text-sm font-medium">
                            {t("createOrder.fields.orderType")}
                          </p>
                          <div className="grid gap-2 sm:grid-cols-2">
                            {(
                              [
                                {
                                  value: "standard" as const,
                                  icon: Clock3,
                                  hintKey:
                                    "createOrder.fields.orderTypeStandardHint",
                                },
                                {
                                  value: "express" as const,
                                  icon: Zap,
                                  hintKey:
                                    "createOrder.fields.orderTypeExpressHint",
                                },
                              ] as const
                            ).map((option) => {
                              const Icon = option.icon;
                              const selected = orderType === option.value;
                              const typeDays = orderTypeLeadDays?.[option.value];
                              const hint =
                                typeDays == null
                                  ? t(option.hintKey)
                                  : typeDays === 0
                                    ? t("createOrder.fields.orderTypeLeadSameDay")
                                    : t(workingDays ? "createOrder.fields.orderTypeLeadWorkDays" : "createOrder.fields.orderTypeLeadDays", {
                                        days: typeDays,
                                      });
                              return (
                                <button
                                  key={option.value}
                                  type="button"
                                  onClick={() =>
                                    form.setValue("orderType", option.value, {
                                      shouldDirty: true,
                                      shouldValidate: true,
                                    })
                                  }
                                  className={cn(
                                    "flex items-center gap-3 rounded-xl border p-3.5 text-left transition-all",
                                    selected
                                      ? "border-primary/50 bg-primary/5 ring-1 ring-primary/20 dark:border-primary/40 dark:bg-primary/10"
                                      : "border-border hover:border-muted-foreground/30 hover:bg-muted/40",
                                  )}
                                >
                                  <span
                                    className={cn(
                                      "flex size-10 shrink-0 items-center justify-center rounded-lg transition-colors",
                                      selected
                                        ? "bg-primary text-primary-foreground"
                                        : "bg-muted text-muted-foreground",
                                    )}
                                  >
                                    <Icon className="size-4" />
                                  </span>
                                  <span className="min-w-0 flex-1 pt-0.5">
                                    <span
                                      className={cn(
                                        "block text-sm font-semibold",
                                        selected
                                          ? "text-primary"
                                          : "text-foreground",
                                      )}
                                    >
                                      {t(`orderType.${option.value}`)}
                                    </span>
                                    <span className="mt-0.5 block text-sm text-muted-foreground">
                                      {hint}
                                    </span>
                                  </span>
                                  {selected ? (
                                    <span
                                      className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded-full border-2 border-primary bg-primary text-primary-foreground"
                                      aria-hidden
                                    >
                                      <Check className="size-3 stroke-[3]" />
                                    </span>
                                  ) : null}
                                </button>
                              );
                            })}
                          </div>
                          {orderType === "express" ? (
                            <ExpressPriceList
                              services={formData?.services ?? []}
                              requested={botRequest?.services?.map((s) => s.id)}
                            />
                          ) : null}
                        </div>
                      </>
                    )}

                    {!isOnSite && orderAddonGroups.length ? (
                      <div className="space-y-2">
                        <p className="text-sm font-medium">{t("serviceAddons.title")}</p>
                        <OrderAddonsPicker
                          groups={orderAddonGroups}
                          value={serviceAddons ?? []}
                          onChange={(value) =>
                            form.setValue("serviceAddons", value, { shouldDirty: true })
                          }
                        />
                      </div>
                    ) : null}

                    {/*
                      Shoshilinch — NAVBATDAGI o‘rin. Joyida yuvishda navbat emas,
                      TASHRIF JADVALI bor: «tezroq bo‘lsin» degani tashrif vaqtini
                      oldinga surish. Bayroq qolsa hech narsani harakatga
                      keltirmaydigan ikkinchi «ustuvorlik» tushunchasi paydo bo‘lardi.
                    */}
                    {isOnSite ? null : (
                      <>
                        <div
                          className={cn(
                            "flex items-start justify-between gap-3 rounded-xl border p-3.5 transition-colors",
                            isUrgent
                              ? "border-red-200/80 bg-red-50/80 dark:border-red-900/50 dark:bg-red-400/8"
                              : "border-border",
                          )}
                        >
                          <div className="flex min-w-0 items-start gap-3">
                            <span
                              className={cn(
                                "flex size-10 shrink-0 items-center justify-center rounded-lg transition-colors",
                                isUrgent
                                  ? "bg-red-100 text-red-700 dark:bg-red-400/15 dark:text-red-400"
                                  : "bg-muted text-muted-foreground",
                              )}
                            >
                              <TriangleAlert className="size-4" />
                            </span>
                            <div className="min-w-0 pt-0.5">
                              <p className="text-sm font-semibold text-foreground">
                                {t("createOrder.fields.isUrgent")}
                              </p>
                              <p className="mt-0.5 text-sm text-muted-foreground">
                                {t("createOrder.fields.isUrgentHint")}
                              </p>
                            </div>
                          </div>
                          <Controller
                            control={form.control}
                            name="isUrgent"
                            render={({ field }) => (
                              <Switch
                                checked={field.value}
                                onCheckedChange={field.onChange}
                                aria-label={t("createOrder.fields.isUrgent")}
                                className="mt-1 shrink-0"
                              />
                            )}
                          />
                        </div>
                        {isUrgent ? (
                          <FormTextarea<OperatorCallFormData>
                            name="urgentReason"
                            label={t("createOrder.fields.urgentReason")}
                            placeholder={t(
                              "createOrder.fields.urgentReasonPlaceholder",
                            )}
                            hint={t("createOrder.fields.urgentReasonHint")}
                          />
                        ) : null}
                      </>
                    )}

                    {isOnSite ? null : (
                      <>
                        {/*
                          Avtomatik: faqat qoida (kun soni). Qo'lda: boshqa sana
                          kelishilgani — qoida matni chalkashtirmasin.
                        */}
                        {leadDays != null ? (
                          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-primary/20 bg-primary/3 px-3.5 py-3 dark:border-primary/30 dark:bg-transparent">
                            <div className="flex min-w-0 items-start gap-3">
                              <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary dark:bg-primary/15">
                                <CalendarClock className="size-4" />
                              </span>
                              <p className="min-w-0 pt-2 text-sm text-foreground">
                                {manualPromise
                                  ? t("createOrder.fields.promiseRuleManual")
                                  : t(
                                      leadDays === 0
                                        ? "createOrder.fields.promiseRuleSameDay"
                                        : workingDays
                                          ? "createOrder.fields.promiseRuleWorkDays"
                                          : "createOrder.fields.promiseRule",
                                      { days: leadDays },
                                    )}
                              </p>
                            </div>
                            {manualPromise ? (
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                className="shrink-0 text-primary hover:text-primary"
                                onClick={() => {
                                  form.setValue("promisedAt", "", {
                                    shouldDirty: true,
                                  });
                                  setManualPromise(false);
                                }}
                              >
                                {t("createOrder.fields.promisedAtUseAuto")}
                              </Button>
                            ) : (
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                className="shrink-0 text-primary hover:text-primary"
                                onClick={() => setManualPromise(true)}
                              >
                                {t("createOrder.fields.promisedAtOverride")}
                              </Button>
                            )}
                          </div>
                        ) : null}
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
                      </>
                    )}
                    {isOnSite ? (
                      <>
                        <FormSearchableSelect<OperatorCallFormData>
                          name="onSiteWasherId"
                          label={t("createOrder.fields.onSiteWasher")}
                          options={onSiteWashers}
                        />
                        <div>
                          <label className="mb-1 block text-sm font-medium">
                            {t("createOrder.fields.onSiteScheduledAt")}
                          </label>
                          <DateTimeField
                            value={onSiteScheduledAt}
                            onChange={(next) =>
                              form.setValue("onSiteScheduledAt", next)
                            }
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
                        <FormTextarea<OperatorCallFormData>
                          name="onSiteNote"
                          label={t("createOrder.fields.onSiteNote")}
                          placeholder={t(
                            "createOrder.fields.onSiteNotePlaceholder",
                          )}
                        />
                      </>
                    ) : (
                      <>
                        {/*
                          Faqat 2 variant, default — Haydovchi. Select o‘rniga
                          segment: odatiy oqimda hech narsa bosilmaydi, «mijoz
                          o‘zi» bir bosishda.
                        */}
                        <div className="grid gap-4 sm:grid-cols-2">
                          <div className="space-y-2">
                            <p className="text-sm font-medium">
                              {t("createOrder.fields.pickupMode")}
                            </p>
                            <LogisticsModeSegment
                              value={pickupMode === "customer" ? "customer" : "driver"}
                              onChange={(next) =>
                                form.setValue("pickupMode", next, {
                                  shouldDirty: true,
                                  shouldValidate: true,
                                })
                              }
                              driverLabel={t("createOrder.logisticsMode.driver")}
                              customerLabel={t(
                                "createOrder.logisticsMode.customerShort",
                              )}
                              aria-label={t("createOrder.fields.pickupMode")}
                            />
                          </div>
                          <div className="space-y-2">
                            <p className="text-sm font-medium">
                              {t("createOrder.fields.deliveryMode")}
                            </p>
                            <LogisticsModeSegment
                              value={
                                deliveryMode === "customer" ? "customer" : "driver"
                              }
                              onChange={(next) =>
                                form.setValue("deliveryMode", next, {
                                  shouldDirty: true,
                                  shouldValidate: true,
                                })
                              }
                              driverLabel={t("createOrder.logisticsMode.driver")}
                              customerLabel={t(
                                "createOrder.logisticsMode.customerShort",
                              )}
                              aria-label={t("createOrder.fields.deliveryMode")}
                            />
                          </div>
                        </div>
                        {pickupMode === "driver" ? (
                          <>
                            <FormSearchableSelect<OperatorCallFormData>
                              name="driverId"
                              label={t("createOrder.fields.pickupDriver")}
                              options={drivers}
                            />
                            <TimeWindowField
                              label={t("createOrder.fields.pickupScheduledAt")}
                              value={pickupWindow ?? null}
                              onChange={(value) =>
                                form.setValue("pickupWindow", value, {
                                  shouldDirty: true,
                                })
                              }
                            />
                            <FormTextarea<OperatorCallFormData>
                              name="driverNote"
                              label={t("createOrder.fields.driverNote")}
                              placeholder={t(
                                "createOrder.fields.driverNotePlaceholder",
                              )}
                            />
                          </>
                        ) : (
                          <p className="text-sm text-muted-foreground">
                            {t("createOrder.fields.customerPickupHint")}
                          </p>
                        )}
                        {deliveryMode === "driver" ? (
                          <>
                            {pickupMode === "driver" ? (
                              <label className="flex cursor-pointer items-center gap-3 select-none">
                                <Checkbox
                                  checked={sameAsPickupDriver}
                                  onChange={(e) => {
                                    const checked = e.target.checked;
                                    form.setValue(
                                      "sameAsPickupDriver",
                                      checked,
                                    );
                                    if (checked) {
                                      form.setValue(
                                        "deliveryDriverId",
                                        driverId ?? "",
                                      );
                                    }
                                  }}
                                />
                                <span className="text-sm font-medium">
                                  {t("createOrder.fields.sameAsPickupDriver")}
                                </span>
                              </label>
                            ) : null}
                            {pickupMode !== "driver" || !sameAsPickupDriver ? (
                              <FormSearchableSelect<OperatorCallFormData>
                                name="deliveryDriverId"
                                label={t("createOrder.fields.deliveryDriver")}
                                options={drivers}
                              />
                            ) : null}
                          </>
                        ) : (
                          <p className="text-sm text-muted-foreground">
                            {t("createOrder.fields.customerDeliveryHint")}
                          </p>
                        )}
                      </>
                    )}
                    <FormTextarea<OperatorCallFormData>
                      name="notes"
                      label={t("common.fields.notes")}
                      placeholder={t("createOrder.fields.notesPlaceholder")}
                    />
                  </CardContent>
                </Card>
              ) : null}

              {outcome === "order" && catalogServices.length ? (
                <>
                  <Card>
                    <CardContent className="pt-6">
                      <OrderAgreedPriceSection services={catalogServices} />
                    </CardContent>
                  </Card>
                  <Card>
                    <CardContent className="space-y-5 pt-6">
                      <FormInput<OperatorCallFormData>
                        name="promoCode"
                        label={t("orderDetail.promo.codeLabel")}
                        placeholder="BAHOR20"
                        hint={t("createOrder.fields.promoCodeHint")}
                        className="font-mono uppercase"
                      />
                      <OrderPercentDiscountSection />
                    </CardContent>
                  </Card>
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

              <div className="flex flex-col-reverse gap-3 sm:flex-row">
                <Button
                  type="button"
                  variant="outline"
                  className="sm:flex-1"
                  onClick={() => (embedded ? embedded.onCancel() : navigate("/orders"))}
                >
                  {t("common.actions.cancel")}
                </Button>
                <Button
                  type="submit"
                  disabled={handleCall.isPending}
                  className="sm:flex-1"
                >
                  {handleCall.isPending
                    ? t("common.actions.saving")
                    : t("operatorCall.actions.submit")}
                </Button>
              </div>
            </>
          ) : null}
        </form>
      </Form>
    </div>
  );
}
