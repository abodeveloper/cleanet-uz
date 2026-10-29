import { useState } from "react";
import {
  ArrowLeftRight,
  Car,
  ChevronRight,
  KeyRound,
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
  type MyVehicleState,
  type VehicleHandoverRequest,
} from "@/modules/driver-tracking";
import { ConfirmDialog, InfoCallout } from "@/components/common";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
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
 * «Bugungi ishim» kartasi (vazifalar sahifasi tepasida): mashina va safar
 * BITTA kartada — ilgari ikki alohida panel edi va tepani to'ldirib
 * qo'yardi. Mashina qatori IXCHAM (nomi, raqami, qachondan beri); bosilsa
 * mashina varag'i ochiladi («Boshqa mashinaga o'tish», «Topshirish») —
 * kuniga bir marta kerak bo'ladigan amal har kuni ko'z oldida turmasin.
 * Safar (`children` — `DriverTripBar embedded`) ostida; so'rovlar (yuborgan
 * va menga kelgan) eng pastda, javob kutadi — doim ochiq. Korxonada
 * mashina bo'lmasa faqat safar qoladi.
 */
export function MyVehicleStrip({
  children,
  header,
}: {
  children?: React.ReactNode;
  /** Eng tepadagi qator — haydovchining ish kuni (`DriverDutyRow`). */
  header?: React.ReactNode;
}) {
  const { t } = useTranslation();
  const { data } = useMyVehicle(true);
  const cancel = useCancelVehicleRequest();
  const [picking, setPicking] = useState(false);
  const [sheetOpen, setSheetOpen] = useState(false);
  // «… daqiqa qoldi» — har daqiqada yangilanadi.
  const now = useNow();
  const hasVehicles = Boolean(data && data.vehicles.length > 0);
  const current = data?.current ?? null;
  const outgoing = data?.outgoing ?? null;
  const incoming = data?.incoming ?? [];
  // Ko'rsatadigan hech narsa yo'q — bo'sh chegarali karta chizilmasin.
  if (!header && !hasVehicles && !children && !outgoing && incoming.length === 0) return null;

  return (
    <>
      <Card className="divide-y divide-border/60 overflow-hidden p-0">
        {header}
        {hasVehicles ? (
          current ? (
            <button
              type="button"
              onClick={() => setSheetOpen(true)}
              aria-label={t("vehicles.mine.open")}
              className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-muted/40 dark:hover:bg-white/5"
            >
              <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <Car className="size-4" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm font-semibold">
                  {current.name}
                  <PlateNumber value={current.plateNumber} />
                </span>
                <span className="flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
                  {t("vehicles.driverSince", { time: timeFmt.format(new Date(current.since)) })}
                  {current.keepsOvernight ? (
                    <span className="inline-flex items-center gap-1 text-indigo-700 dark:text-indigo-300">
                      <MoonStar className="size-3" />
                      {t("vehicles.mine.overnight")}
                    </span>
                  ) : null}
                </span>
              </span>
              <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
            </button>
          ) : (
            <div className="flex items-center gap-3 px-4 py-3">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground dark:bg-white/10">
                <Car className="size-4" />
              </span>
              <span className="min-w-0 flex-1 text-sm text-muted-foreground">{t("vehicles.mine.none")}</span>
              <Button type="button" variant="outline" size="sm" onClick={() => setPicking(true)}>
                {t("vehicles.mine.pick")}
              </Button>
            </div>
          )
        ) : null}

        {children}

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
      {data ? (
        <>
          <MyVehicleSheet
            open={sheetOpen}
            onOpenChange={setSheetOpen}
            current={current}
            onSwitch={() => {
              setSheetOpen(false);
              setPicking(true);
            }}
          />
          <VehiclePickDialog
            open={picking}
            onOpenChange={setPicking}
            state={data}
            dismissLabel={t("common.actions.cancel")}
          />
        </>
      ) : null}
    </>
  );
}

/**
 * Mashina varag'i — kartadagi qator bosilganda. Kuniga bir-ikki marta
 * kerak bo'ladigan amallar shu yerda: boshqa mashinaga o'tish va topshirish
 * (tasdiq bilan — topshirilgan mashina darrov bo'sh bo'ladi).
 */
function MyVehicleSheet({
  open,
  onOpenChange,
  current,
  onSwitch,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  current: MyVehicleState["current"];
  onSwitch: () => void;
}) {
  const { t } = useTranslation();
  const release = useReleaseMyVehicle();
  const [locating, setLocating] = useState(false);
  const [confirming, setConfirming] = useState(false);
  // Topshirish joyi izda qolsin — trackersiz mashinada telefon joyi olinadi.
  const releaseHere = async () => {
    setLocating(true);
    try {
      release.mutate(await getDriverLocation(8_000), {
        onSuccess: () => {
          setConfirming(false);
          onOpenChange(false);
        },
      });
    } finally {
      setLocating(false);
    }
  };
  if (!current) return null;
  return (
    <>
      <Sheet open={open} onOpenChange={onOpenChange}>
        <SheetContent side="right" className="w-full gap-0 bg-card p-0 text-foreground sm:max-w-sm">
          <SheetHeader className="space-y-3 p-5 pr-12 text-left">
            <span className="flex size-11 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <Car className="size-5" />
            </span>
            <div className="space-y-1.5">
              <SheetTitle className="text-lg">{current.name}</SheetTitle>
              <PlateNumber value={current.plateNumber} />
              <SheetDescription>
                {t("vehicles.driverSince", { time: timeFmt.format(new Date(current.since)) })}
              </SheetDescription>
            </div>
          </SheetHeader>
          <div className="space-y-4 px-5 pb-5">
            {current.keepsOvernight ? (
              <InfoCallout tone="info" icon={MoonStar}>
                {t("vehicles.mine.overnightHint")}
              </InfoCallout>
            ) : null}
            <div className="space-y-2">
              <Button type="button" variant="outline" className="w-full justify-start" onClick={onSwitch}>
                <ArrowLeftRight className="size-4" />
                {t("vehicles.mine.switch")}
              </Button>
              <Button
                type="button"
                variant="outline"
                className="w-full justify-start"
                onClick={() => setConfirming(true)}
              >
                <LogOut className="size-4" />
                {t("vehicles.mine.releaseFull")}
              </Button>
              <p className="px-1 text-xs text-muted-foreground">{t("vehicles.mine.releaseHint")}</p>
            </div>
          </div>
        </SheetContent>
      </Sheet>
      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title={t("vehicles.mine.releaseTitle", { name: current.name })}
        description={t("vehicles.mine.releaseText")}
        confirmVariant="default"
        confirmLabel={t("vehicles.mine.release")}
        isLoading={release.isPending || locating}
        onConfirm={() => void releaseHere()}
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
