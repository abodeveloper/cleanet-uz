import { lowerFirst } from "@/modules/text/join-text";
import { useState } from "react";
import {
  ChevronRight,
  House,
  Loader2,
  MapPin,
  Plus,
  Trash2,
} from "lucide-react";
import {
  useRemoveVehicleZone,
  useSaveVehicleZone,
  useVehicleZones,
  type VehicleZone,
} from "@/modules/driver-tracking";
import {
  WorkshopLocationPicker,
  type WorkshopLocation,
} from "@/components/attendance/WorkshopLocationPicker";
import { ConfirmDialog, InfoCallout, LoadingState } from "@/components/common";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { useTranslation } from "@/i18n";

/** Tahrirlanayotgan hudud: mavjudi yoki yangisi (`id: null`). */
type Draft = {
  id: string | null;
  kind: VehicleZone["kind"];
  name: string;
  point: WorkshopLocation | null;
  isBase: boolean;
};

const DEFAULT_RADIUS = 150;

/**
 * Hududlar (geozona) — DIALOG, «Qoidalar» bilan yonma-yon. Ikki qadam:
 * ro'yxat → hudud (xaritada doira, nom, «Baza»). «Sex» hududi sex
 * nuqtasidan o'zi yaratiladi: uning markazi bu yerda ko'chirilmaydi
 * (`pointLocked`) va u o'chirilmaydi — sex nuqtasi BITTA joyda turadi.
 */
export function VehicleZonesDialog({ onBack }: { onBack: () => void }) {
  const { t } = useTranslation();
  const { data, isLoading } = useVehicleZones();
  const [draft, setDraft] = useState<Draft | null>(null);
  const [removing, setRemoving] = useState<VehicleZone | null>(null);
  const remove = useRemoveVehicleZone();

  const startNew = () =>
    setDraft({
      id: null,
      kind: "custom",
      name: "",
      point: null,
      isBase: false,
    });
  const startEdit = (z: VehicleZone) =>
    setDraft({
      id: z.id,
      kind: z.kind,
      name: z.name,
      point: { lat: z.lat, lng: z.lng, radius: z.radiusM },
      isBase: z.isBase,
    });

  return (
    <Dialog open onOpenChange={(open) => !open && onBack()}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>
            {draft
              ? draft.id
                ? t("vehicles.zones.edit")
                : t("vehicles.zones.newTitle")
              : t("vehicles.zones.title")}
          </DialogTitle>
        </DialogHeader>
        {draft ? (
          <ZoneForm draft={draft} onDone={() => setDraft(null)} />
        ) : (
          <>
            <DialogBody className="space-y-3">
              <p className="text-sm text-muted-foreground">
                {t("vehicles.zones.hint")}
              </p>
              {data?.workshopMissing ? (
                <InfoCallout tone="warning">
                  {t("vehicles.zones.workshopMissing")}
                </InfoCallout>
              ) : null}
              {isLoading || !data ? (
                <LoadingState bare />
              ) : data.zones.length === 0 ? (
                <p className="rounded-xl bg-muted/40 px-4 py-6 text-center text-sm text-muted-foreground">
                  {t("vehicles.zones.empty")}
                </p>
              ) : (
                <ul className="divide-y divide-border/60 rounded-xl border border-border/60">
                  {data.zones.map((z) => (
                    <li key={z.id} className="flex items-center gap-1 pr-1">
                      <button
                        type="button"
                        onClick={() => startEdit(z)}
                        className="flex min-w-0 flex-1 items-center gap-3 px-3.5 py-3 text-left transition hover:bg-muted/40"
                      >
                        <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-indigo-500/10 text-indigo-600 dark:text-indigo-400">
                          {z.isBase ? (
                            <House className="size-4" />
                          ) : (
                            <MapPin className="size-4" />
                          )}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="flex flex-wrap items-center gap-1.5">
                            <span className="truncate text-sm font-semibold">
                              {z.name}
                            </span>
                            {z.isBase ? (
                              <span className="rounded-md bg-primary/10 px-1.5 py-0.5 text-[11px] font-medium text-primary">
                                {t("vehicles.zones.base")}
                              </span>
                            ) : null}
                          </span>
                          <span className="block text-xs text-muted-foreground">
                            {t("vehicles.zones.meters", { meters: z.radiusM })}
                            {z.kind === "workshop"
                              ? `, ${lowerFirst(t("vehicles.zones.workshopBadge"))}`
                              : ""}
                          </span>
                        </span>
                        <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
                      </button>
                      {z.kind === "custom" ? (
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon"
                          aria-label={t("vehicles.zones.removeTitle")}
                          title={t("vehicles.zones.removeTitle")}
                          onClick={() => setRemoving(z)}
                        >
                          <Trash2 className="size-4" />
                        </Button>
                      ) : null}
                    </li>
                  ))}
                </ul>
              )}
            </DialogBody>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={onBack}>
                {t("common.actions.close")}
              </Button>
              <Button type="button" onClick={startNew}>
                <Plus className="size-4" />
                {t("vehicles.zones.add")}
              </Button>
            </DialogFooter>
          </>
        )}
        <ConfirmDialog
          open={Boolean(removing)}
          onOpenChange={(open) => !open && setRemoving(null)}
          title={t("vehicles.zones.removeTitle")}
          description={t("vehicles.zones.removeText", {
            name: removing?.name ?? "",
          })}
          confirmLabel={t("common.actions.delete")}
          isLoading={remove.isPending}
          onConfirm={() =>
            removing &&
            remove.mutate(removing.id, { onSuccess: () => setRemoving(null) })
          }
        />
      </DialogContent>
    </Dialog>
  );
}

function ZoneForm({ draft, onDone }: { draft: Draft; onDone: () => void }) {
  const { t } = useTranslation();
  const save = useSaveVehicleZone();
  const [name, setName] = useState(draft.name);
  const [point, setPoint] = useState<WorkshopLocation | null>(draft.point);
  const [isBase, setIsBase] = useState(draft.isBase);
  const workshop = draft.kind === "workshop";
  const valid = name.trim().length > 0 && point !== null;

  const submit = () => {
    if (!point) return;
    save.mutate(
      {
        id: draft.id,
        input: {
          name: name.trim(),
          radiusM: point.radius,
          // Sex markazi korxona sex nuqtasidan — yuborilmaydi.
          ...(workshop ? {} : { lat: point.lat, lng: point.lng, isBase }),
        },
      },
      { onSuccess: onDone },
    );
  };

  return (
    <>
      <DialogBody className="space-y-4">
        <div className="space-y-1.5">
          <Label htmlFor="zone-name">{t("vehicles.zones.name")}</Label>
          <Input
            id="zone-name"
            value={name}
            maxLength={60}
            placeholder={t("vehicles.zones.namePlaceholder")}
            onChange={(e) => setName(e.target.value)}
          />
        </div>
        {workshop ? (
          <InfoCallout tone="info">
            {t("vehicles.zones.workshopHint")}
          </InfoCallout>
        ) : null}
        <WorkshopLocationPicker
          value={point}
          onChange={(next) =>
            setPoint(
              next ? { ...next, radius: next.radius || DEFAULT_RADIUS } : null,
            )
          }
          pointLocked={workshop}
          radiusHint={t("vehicles.zones.radiusHint")}
          emptyText={t("vehicles.zones.pointRequired")}
        />
        {!workshop ? (
          <label className="flex items-start gap-3 rounded-xl border border-border/60 p-3.5">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <House className="size-4" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold">
                {t("vehicles.zones.base")}
              </span>
              <span className="block text-xs text-muted-foreground">
                {t("vehicles.zones.baseHint")}
              </span>
            </span>
            <Switch
              checked={isBase}
              onCheckedChange={setIsBase}
              aria-label={t("vehicles.zones.base")}
              className="mt-1"
            />
          </label>
        ) : null}
      </DialogBody>
      <DialogFooter>
        <Button
          type="button"
          variant="outline"
          onClick={onDone}
          disabled={save.isPending}
        >
          {t("common.actions.back")}
        </Button>
        <Button
          type="button"
          onClick={submit}
          disabled={!valid || save.isPending}
        >
          {save.isPending && <Loader2 className="size-4 animate-spin" />}
          {t("common.actions.save")}
        </Button>
      </DialogFooter>
    </>
  );
}
