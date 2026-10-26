import { useState } from "react";
import {
  ArrowLeftRight,
  Car,
  KeyRound,
  Loader2,
  LogOut,
  MoonStar,
} from "lucide-react";
import {
  minutesLeft,
  requestReasonText,
  useCancelVehicleRequest,
  useDecideVehicleRequest,
  useMyVehicle,
  useReleaseMyVehicle,
  type VehicleHandoverRequest,
} from "@/modules/driver-tracking";
import { ConfirmDialog } from "@/components/common";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useNow } from "@/hooks/useNow";
import { useTranslation } from "@/i18n";
import { VehiclePickDialog } from "./VehiclePickDialog";
import { PlateNumber } from "./PlateNumber";
import { getDriverLocation } from "./driver-location";

const timeFmt = new Intl.DateTimeFormat("uz-UZ", {
  timeZone: "Asia/Tashkent",
  hour: "2-digit",
  minute: "2-digit",
});

/**
 * Haydovchining «Mashinam» qatori (vazifalar sahifasi tepasida): bugun qaysi
 * mashinada, qachondan beri, «Almashtirish» va «Topshirish»; yuborgan
 * so'rovi (javob kutilmoqda · bekor qilish) va UNGA kelgan so'rovlar —
 * «Berdim» / «Rad etish» shu yerning o'zida (alohida sahifa izlamasin).
 * Korxonada mashina bo'lmasa chizilmaydi.
 */
export function MyVehicleStrip() {
  const { t } = useTranslation();
  const { data } = useMyVehicle(true);
  const release = useReleaseMyVehicle();
  const cancel = useCancelVehicleRequest();
  const [picking, setPicking] = useState(false);
  const [locating, setLocating] = useState(false);
  // Topshirish joyi izda qolsin — trackersiz mashinada telefon joyi olinadi.
  const releaseHere = async () => {
    setLocating(true);
    try {
      release.mutate(await getDriverLocation(8_000));
    } finally {
      setLocating(false);
    }
  };
  // «… daqiqa qoldi» — har daqiqada yangilanadi.
  const now = useNow();
  if (!data || data.vehicles.length === 0) return null;
  const current = data.current;
  const outgoing = data.outgoing ?? null;
  const incoming = data.incoming ?? [];

  return (
    <>
      <Card className="divide-y divide-border/60 p-0">
        <div className="flex flex-wrap items-center gap-3 px-4 py-3">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <Car className="size-4" />
          </span>
          <span className="min-w-0 flex-1">
            {current ? (
              <>
                <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm font-semibold">
                  {t("vehicles.mine.current", { name: current.name })}
                  <PlateNumber value={current.plateNumber} />
                  {current.keepsOvernight ? (
                    <span className="inline-flex items-center gap-1 rounded-md bg-indigo-500/10 px-1.5 py-0.5 text-[11px] font-medium text-indigo-700 dark:text-indigo-300">
                      <MoonStar className="size-3" />
                      {t("vehicles.mine.overnight")}
                    </span>
                  ) : null}
                </span>
                <span className="block text-xs text-muted-foreground">
                  {t("vehicles.driverSince", {
                    time: timeFmt.format(new Date(current.since)),
                  })}
                </span>
              </>
            ) : (
              <span className="block text-sm text-muted-foreground">
                {t("vehicles.mine.none")}
              </span>
            )}
          </span>
          <div className="flex w-full gap-2 sm:w-auto [&>button]:flex-1 sm:[&>button]:flex-none">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setPicking(true)}
            >
              <ArrowLeftRight className="size-3.5" />
              {current ? t("vehicles.changeDriver") : t("vehicles.mine.pick")}
            </Button>
            {current ? (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void releaseHere()}
                disabled={release.isPending || locating}
              >
                {release.isPending || locating ? (
                  <Loader2 className="size-3.5 animate-spin" />
                ) : (
                  <LogOut className="size-3.5" />
                )}
                {t("vehicles.mine.release")}
              </Button>
            ) : null}
          </div>
        </div>

        {outgoing ? (
          <div className="flex flex-wrap items-center gap-3 bg-amber-50/70 px-4 py-2.5 dark:bg-amber-950/20">
            <KeyRound className="size-4 shrink-0 text-amber-600" />
            <span className="min-w-0 flex-1 text-sm">
              <span className="font-medium">
                {t("vehicles.handover.outgoing", {
                  vehicle: outgoing.vehicleName,
                })}
              </span>
              <span className="block text-xs text-muted-foreground">
                {t("vehicles.handover.waiting", {
                  minutes: minutesLeft(outgoing.expiresAt, now),
                })}
              </span>
            </span>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={cancel.isPending}
              onClick={() => cancel.mutate(outgoing.id)}
            >
              {t("vehicles.handover.cancel")}
            </Button>
          </div>
        ) : null}

        {incoming.map((r) => (
          <IncomingRequest key={r.id} request={r} />
        ))}
      </Card>
      <VehiclePickDialog
        open={picking}
        onOpenChange={setPicking}
        state={data}
        dismissLabel={t("common.actions.cancel")}
      />
    </>
  );
}

/**
 * Menga kelgan so'rov: kim, qaysi mashina, nega o'zi ololmadi, izohi.
 * «Berdim» — tasdiq oynasi bilan (mashina darrov unga o'tadi); yo'lda
 * buyurtmam bo'lsa ogohlantirish va alohida rozilik.
 */
export function IncomingRequest({
  request: r,
  asManager = false,
}: {
  request: VehicleHandoverRequest;
  /** Rahbar mashina sahifasida: «Tasdiqlash», ogohlantirish — haydovchi haqida. */
  asManager?: boolean;
}) {
  const { t } = useTranslation();
  const decide = useDecideVehicleRequest();
  const [confirming, setConfirming] = useState(false);
  const reason = requestReasonText(t, r);
  const road = r.holderRoadOrders;

  return (
    <div className="space-y-2 bg-primary/5 px-4 py-3">
      <div className="flex flex-wrap items-center gap-3">
        <KeyRound className="size-4 shrink-0 text-primary" />
        <span className="min-w-0 flex-1 text-sm">
          <span className="font-semibold">
            {t("vehicles.handover.incomingTitle", {
              name: r.requester.name,
              vehicle: r.vehicleName,
            })}
          </span>
          {reason || r.note ? (
            <span className="block text-xs text-muted-foreground">
              {[reason, r.note].filter(Boolean).join(" · ")}
            </span>
          ) : null}
        </span>
        <div className="flex w-full gap-2 sm:w-auto [&>button]:flex-1 sm:[&>button]:flex-none">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={decide.isPending}
            onClick={() => decide.mutate({ id: r.id, approve: false })}
          >
            {t("vehicles.handover.reject")}
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={decide.isPending}
            onClick={() => setConfirming(true)}
          >
            {asManager
              ? t("vehicles.handover.approve")
              : t("vehicles.handover.give")}
          </Button>
        </div>
      </div>
      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title={t("vehicles.handover.giveTitle")}
        description={[
          t("vehicles.handover.giveText", {
            vehicle: r.vehicleName,
            name: r.requester.name,
          }),
          road > 0
            ? t(
                asManager
                  ? "vehicles.handover.roadWarnManager"
                  : "vehicles.handover.roadWarn",
                { count: road },
              )
            : null,
        ]
          .filter(Boolean)
          .join(" ")}
        confirmLabel={
          road > 0
            ? t("vehicles.handover.confirmRoad")
            : asManager
              ? t("vehicles.handover.approve")
              : t("vehicles.handover.give")
        }
        confirmVariant={road > 0 ? "destructive" : "default"}
        isLoading={decide.isPending}
        onConfirm={() =>
          decide.mutate(
            { id: r.id, approve: true, confirmRoadOrders: road > 0 },
            { onSuccess: () => setConfirming(false) },
          )
        }
      />
    </div>
  );
}
