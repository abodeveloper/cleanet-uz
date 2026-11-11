import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { MapPin, MapPinned, TriangleAlert } from "lucide-react";
import {
  useOrderVisits,
  visitDistanceText,
  vehicleDurationText,
  type OrderVisitView,
} from "@/modules/driver-tracking";
import { useNavigationApp } from "@/modules/companies";
import { useUpdateCustomerLocation } from "@/modules/customers";
import { useUpdateOrderServiceLocation } from "@/modules/orders";
import { ConfirmDialog } from "@/components/common";
import { Button } from "@/components/ui/button";
import { buildPlaceLink } from "@/lib/geocode";
import { cn } from "@/lib/utils";
import { useTranslation } from "@/i18n";
import { useManagerAccess } from '@/lib/use-manager-access';

const timeFmt = new Intl.DateTimeFormat("uz-UZ", {
  timeZone: "Asia/Tashkent",
  hour: "2-digit",
  minute: "2-digit",
});
const hm = (iso: string) => timeFmt.format(new Date(iso));
/** Backend `VISIT_MISMATCH_M` bilan bir xil — shundan uzoqda bosilgan «Yetib keldim» shubhali. */
const VISIT_FAR_M = 500;
const dayKey = (iso: string) =>
  new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Tashkent" }).format(
    new Date(iso),
  );
/**
 * Buyurtmadagi haydovchi qatori ostida — haydovchi mijozga yetib keldimi
 * (joydan, `order_visits`). Uch holat, hammasi FAKTDAN:
 * - tashrif bor — «Yetib keldi 14:20 · 12 daqiqa turdi» va o'sha paytni
 *   mashina xaritasida qayta o'ynatish havolasi;
 * - «Joy mos emas» — tugma bosilgan payt mijozdan uzoqda va tashrif yo'q.
 *   Hukm emas, dalil: GPS adashishi mumkin, shuning uchun xabar yuborilmaydi;
 * - mijoz joyi kiritilmagan — haydovchi turgan joy TAKLIFI (operator
 *   tasdiqlaydi; haydovchi do'konga ham to'xtagan bo'lishi mumkin);
 * - nuqtani haydovchining O'ZI eshikda qo'ygan — tasdiqlanmaguncha u
 *   tashrif dalili emas, operator xaritada ko'rib tasdiqlaydi.
 * Ma'lumot bo'lmasa (bosqich boshlanmagan, joy yo'q) — hech narsa chizilmaydi.
 */
export function OrderVisitLine({
  orderId,
  leg,
  enabled,
}: {
  orderId: string;
  leg: "pickup" | "delivery";
  enabled: boolean;
}) {
  const { t } = useTranslation();
  const { data } = useOrderVisits(orderId, enabled);
  const visit = data?.visits.find((v) => v.leg === leg);
  if (!data) return null;
  // Tasdiqlanmagan nuqta buyurtma darajasida — bir marta, birinchi bosqichda.
  const pinHere = data.visits[0]?.leg === leg;
  // Nuqtani ko'chirish taklifi mijoz kartasi haqida — bir marta: birinchi
  // tashrif qatorida, tashrif hali bo'lmasa olib kelish qatorida (haydovchi
  // borishidan OLDIN tuzatilsin).
  const relocateHere =
    data.relocate && (pinHere || (data.visits.length === 0 && leg === "pickup"))
      ? data.relocate
      : null;
  const relocateHint = relocateHere ? (
    <RelocatePinHint
      customerId={data.customerId}
      spot={relocateHere}
    />
  ) : null;
  if (!visit) return relocateHint;
  return (
    <>
    <VisitBody
      visit={visit}
      leg={leg}
      orderId={orderId}
      customerId={data.customerId}
      customerHasLocation={data.customerHasLocation}
      unverifiedPin={pinHere ? (data.unverifiedPin ?? null) : null}
      pinTarget={data.pinTarget ?? "customer"}
      t={t}
    />
    {relocateHint}
    </>
  );
}

/**
 * Kartadagi aniq nuqta bir necha buyurtmada «mos emas» chiqqan va haydovchi
 * har safar BIR joyda ish qilgan (server `learnedSpot`). Avtomatik
 * ko'chirilmaydi — operator xaritada ko'rib tasdiqlaydi (`visit` manbasi).
 */
function RelocatePinHint({
  customerId,
  spot,
}: {
  customerId: string;
  spot: { lat: number; lng: number; orders: number };
}) {
  const { t } = useTranslation();
  const nav = useNavigationApp();
  const { customers: canWork } = useManagerAccess();
  const save = useUpdateCustomerLocation(customerId);
  const qc = useQueryClient();
  const [open, setOpen] = useState(false);
  return (
    <div className="ml-11 space-y-1.5 rounded-lg border border-dashed border-amber-400/60 px-2.5 py-2 text-xs">
      <p className="text-muted-foreground">
        {t("orderVisit.relocate", { count: spot.orders })}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        <a
          href={buildPlaceLink(spot.lat, spot.lng, nav)}
          target="_blank"
          rel="noreferrer"
          className="font-medium text-primary hover:underline"
        >
          {t("orderVisit.suggestOpen")}
        </a>
        {canWork ? (
          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-7"
            onClick={() => setOpen(true)}
          >
            {t("orderVisit.relocateSave")}
          </Button>
        ) : null}
      </div>
      <ConfirmDialog
        open={open}
        onOpenChange={setOpen}
        title={t("orderVisit.relocateConfirmTitle")}
        description={t("orderVisit.relocateConfirmText")}
        confirmLabel={t("orderVisit.relocateSave")}
        confirmVariant="default"
        isLoading={save.isPending}
        onConfirm={() =>
          save.mutate(
            { locationLat: spot.lat, locationLng: spot.lng, locationSource: "visit" },
            {
              onSuccess: () => {
                setOpen(false);
                void qc.invalidateQueries({
                  queryKey: ["driver-tracking", "order-visits"],
                });
                void qc.invalidateQueries({ queryKey: ["orders"] });
              },
            },
          )
        }
      />
    </div>
  );
}

function VisitBody({
  visit: v,
  leg,
  orderId,
  customerId,
  customerHasLocation,
  unverifiedPin,
  pinTarget,
  t,
}: {
  visit: OrderVisitView;
  leg: "pickup" | "delivery";
  orderId: string;
  customerId: string;
  customerHasLocation: boolean;
  unverifiedPin: {
    lat: number;
    lng: number;
    byName: string | null;
    reason?: "field" | "search";
  } | null;
  pinTarget: "order" | "customer";
  t: ReturnType<typeof useTranslation>["t"];
}) {
  const nav = useNavigationApp();
  const [confirming, setConfirming] = useState<null | "suggest">(null);
  const saveCustomer = useUpdateCustomerLocation(customerId);
  const { customers: canWork } = useManagerAccess();
  const saveOrder = useUpdateOrderServiceLocation(orderId);
  // Buyurtmaning o'z manzili bo'lsa — nuqta buyurtmaga, aks holda kartaga.
  // Xodim saqlagani TASDIQLANGAN hisoblanadi (server belgini o'chiradi).
  const saveLocation = pinTarget === "order" ? saveOrder : saveCustomer;
  const qc = useQueryClient();
  // Ilovadagi tugmaning AYNAN o'z nomi — haydovchi bosgan tugma.
  const action = t(
    leg === "pickup"
      ? "tasks.actions.loadPickupInVan"
      : "tasks.actions.completeDelivery",
  );
  // O'sha paytdagi o'ynatish — mashina sahifasi kun va vaqt bilan ochiladi.
  const replayAt = v.arrivedAt ?? v.actionAt;
  const replay =
    v.vehicleId && replayAt ? (
      <Link
        to={`/vehicles/${v.vehicleId}?date=${dayKey(replayAt)}&at=${encodeURIComponent(replayAt)}`}
        className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
      >
        <MapPinned className="size-3.5" />
        {t("orderVisit.replay")}
      </Link>
    ) : null;

  let line: React.ReactNode = null;
  let tone: "ok" | "warn" | "muted" = "muted";
  if (v.arrivedAt) {
    tone = "ok";
    const stayed =
      v.leftAt != null
        ? Math.max(
            1,
            Math.round(
              (Date.parse(v.leftAt) - Date.parse(v.arrivedAt)) / 60_000,
            ),
          )
        : null;
    line =
      stayed != null
        ? t("orderVisit.arrivedStayed", {
            time: hm(v.arrivedAt),
            duration: vehicleDurationText(t, stayed),
          })
        : t("orderVisit.arrivedHere", { time: hm(v.arrivedAt) });
  } else if (v.buttonAt) {
    // Joydan tashrif topilmagan, lekin haydovchi «Yetib keldim» bosgan —
    // uning bayonoti; uzoqdan bosilgan bo'lsa dalil sifatida ogohlantiradi.
    const far =
      v.buttonDistanceM != null && v.buttonDistanceM > VISIT_FAR_M;
    tone = far ? "warn" : "ok";
    line = far
      ? t("orderVisit.buttonFar", {
          time: hm(v.buttonAt),
          distance: visitDistanceText(v.buttonDistanceM!),
        })
      : v.buttonDistanceM != null
        ? t("orderVisit.buttonNear", {
            time: hm(v.buttonAt),
            distance: visitDistanceText(v.buttonDistanceM),
          })
        : t("orderVisit.button", { time: hm(v.buttonAt) });
  } else if (v.mismatch && v.actionDistanceM != null) {
    tone = "warn";
    line = t("orderVisit.mismatch", {
      action,
      distance: visitDistanceText(v.actionDistanceM),
    });
  } else if (v.finalized && !v.source) {
    line = t("orderVisit.noLocation");
  } else if (v.finalized && customerHasLocation) {
    line = t("orderVisit.notDetected");
  }

  // Haydovchi qo'ygan nuqta bor — avval uni tasdiqlash (taklif ikkinchi gap).
  // Qidiruvdan olingan TAXMINIY nuqtada aksincha: haydovchi ish qilgan joy
  // ko'cha o'rtasidan aniqroq — taklif bo'lsa u ko'rsatiladi.
  const approxPin = unverifiedPin?.reason === "search";
  const suggest =
    !customerHasLocation && (!unverifiedPin || approxPin) ? v.suggest : null;
  // Ofis taxminini operator «tasdiqlamaydi» — aniq joyni haydovchi
  // belgilaydi; bu yerda faqat tashrifdan olingan joy taklifi.
  const pending = suggest;
  const saveConfirmed = () => {
    if (!pending) return;
    saveLocation.mutate(
      {
        locationLat: pending.lat,
        locationLng: pending.lng,
        // Tashrifdan olingan joy — `visit`, xaritada ko'rib tasdiqlangani — `map`.
        // Tashrifdan olingan joy — haydovchi haqiqatan shu yerda ish qilgan.
        locationSource: "visit",
      },
      {
        onSuccess: () => {
          setConfirming(null);
          // Nuqta endi tasdiqlangan — keyingi tashrif joydan aniqlanadi.
          void qc.invalidateQueries({
            queryKey: ["driver-tracking", "order-visits"],
          });
        },
      },
    );
  };
  if (!line && !suggest) return null;

  return (
    <div className="ml-11 space-y-1.5">
      {line ? (
        <div
          className={cn(
            "flex flex-wrap items-center gap-x-3 gap-y-1 rounded-lg px-2.5 py-1.5 text-xs",
            tone === "ok" &&
              "bg-emerald-500/10 text-emerald-800 dark:text-emerald-300",
            tone === "warn" &&
              "bg-amber-500/10 text-amber-800 dark:text-amber-400",
            tone === "muted" && "bg-muted/60 text-muted-foreground",
          )}
        >
          <span className="inline-flex items-center gap-1.5">
            {tone === "warn" ? (
              <TriangleAlert className="size-3.5 shrink-0" />
            ) : (
              <MapPin className="size-3.5 shrink-0" />
            )}
            {line}
          </span>
          {replay}
        </div>
      ) : null}
      {suggest ? (
        <div className="space-y-1.5 rounded-lg border border-dashed border-border px-2.5 py-2 text-xs">
          <p className="text-muted-foreground">
            {t("orderVisit.suggest", {
              action,
              time: v.actionAt ? hm(v.actionAt) : "—",
            })}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <a
              href={buildPlaceLink(suggest.lat, suggest.lng, nav)}
              target="_blank"
              rel="noreferrer"
              className="font-medium text-primary hover:underline"
            >
              {t("orderVisit.suggestOpen")}
            </a>
            {canWork ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-7"
              onClick={() => setConfirming("suggest")}
            >
              {t("orderVisit.suggestSave")}
            </Button>
            ) : null}
          </div>
        </div>
      ) : null}
      <ConfirmDialog
        open={confirming != null}
        onOpenChange={(open) => {
          if (!open) setConfirming(null);
        }}
        title={t("orderVisit.suggestConfirmTitle")}
        description={t("orderVisit.suggestConfirmText")}
        confirmLabel={t("orderVisit.suggestSave")}
        confirmVariant="default"
        isLoading={saveLocation.isPending}
        onConfirm={saveConfirmed}
      />
    </div>
  );
}
