import { useState } from 'react';
import { Check, Trash2 } from 'lucide-react';
import { ServiceArt } from '@/components/illustrations/ServiceArt';
import { Button } from '@/components/ui/button';
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useTranslation } from '@/i18n';
import { cn } from '@/lib/utils';
import {
  AREA_NOT_ASKED,
  DEFAULT_AREA_ID,
  useChangePlaceAreas,
  useChangeWashLines,
  usePlaceAreas,
  type PlaceStage,
  type WashLine,
  type WashLinesOverview,
} from '@/modules/services';

/** Bo'lim tanlaydigan joy bosqichlari. */
const PLACE_STAGES: PlaceStage[] = ['intake', 'drying', 'rack'];

/** Bo'lim: nomi va unga boradigan buyumlar. Boshqa bo'limdagisi belgilansa ko'chadi. */
export function WashLineDialog({
  data,
  line,
  onClose,
  onDelete,
}: {
  data: WashLinesOverview;
  /** `null` — yangi bo'lim. */
  line: WashLine | null;
  onClose: () => void;
  onDelete: () => void;
}) {
  const { t } = useTranslation();
  const change = useChangeWashLines();
  const { data: areas } = usePlaceAreas();
  const placesChange = useChangePlaceAreas({ silent: true });
  const current = areas?.lines.find((l) => l.id === line?.id)?.places;
  const [places, setPlaces] = useState<Partial<Record<PlaceStage, string>>>({});
  const placeOf = (stage: PlaceStage) => places[stage] ?? current?.[stage] ?? DEFAULT_AREA_ID;
  const currentHours = areas?.lines.find((l) => l.id === line?.id)?.dryingHours ?? null;
  // `undefined` — o'zgarmagan; '' — korxona bo'yicha.
  const [hours, setHours] = useState<string | undefined>(undefined);
  const hoursValue = hours ?? (currentHours === null ? '' : String(currentHours));
  const hoursChanged = hours !== undefined && hoursValue !== (currentHours === null ? '' : String(currentHours));
  const [name, setName] = useState(line?.name ?? '');
  const [picked, setPicked] = useState(() =>
    data.categories.filter((c) => line && c.lineId === line.id).map((c) => c.key),
  );
  const lineName = (id: string | null) => (id && id !== line?.id ? data.lines.find((l) => l.id === id)?.name : undefined);
  const toggle = (key: string) =>
    setPicked((keys) => (keys.includes(key) ? keys.filter((k) => k !== key) : [...keys, key]));
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-xl">
        <form
          className="flex min-h-0 flex-1 flex-col"
          onSubmit={(e) => {
            e.preventDefault();
            change.mutate(
              { kind: 'save', id: line?.id ?? null, name, categoryKeys: picked },
              {
                onSuccess: (saved) => {
                  const lineId =
                    line?.id ?? saved.lines.find((l) => l.name.toLowerCase() === name.trim().toLowerCase())?.id;
                  // Joy tanlovi va quritish vaqti o'zgarmagan bo'lsa ikkinchi so'rov yo'q.
                  if (!lineId || (!Object.keys(places).length && !hoursChanged)) return onClose();
                  placesChange.mutate(
                    {
                      kind: 'line',
                      lineId,
                      places: { ...current, ...places },
                      ...(hoursChanged
                        ? { dryingHours: hoursValue.trim() === '' ? null : Math.max(0, Math.min(72, Math.floor(Number(hoursValue)))) }
                        : {}),
                    },
                    { onSuccess: onClose },
                  );
                },
              },
            );
          }}
        >
          <DialogHeader>
            <DialogTitle>{t(line ? 'washLines.editTitle' : 'washLines.newTitle')}</DialogTitle>
            <DialogDescription>{t('washLines.dialogHint')}</DialogDescription>
          </DialogHeader>
          <DialogBody className="space-y-5">
            <div className="space-y-2">
              <Label htmlFor="wash-line-name">{t('washLines.name')}</Label>
              <Input
                id="wash-line-name"
                value={name}
                maxLength={40}
                placeholder={t('washLines.namePlaceholder')}
                onChange={(e) => setName(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <p className="text-sm font-medium">{t('washLines.categories')}</p>
              <div className="grid gap-2 sm:grid-cols-2">
                {data.categories.map((c) => {
                  const on = picked.includes(c.key);
                  const other = lineName(c.lineId);
                  return (
                    <button
                      key={c.key}
                      type="button"
                      aria-pressed={on}
                      onClick={() => toggle(c.key)}
                      className={cn(
                        'flex items-center gap-3 rounded-lg border p-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40',
                        on ? 'border-primary bg-primary/5' : 'border-border hover:bg-muted/50',
                      )}
                    >
                      <ServiceArt flat name={c.name} kind={c.kind} size={36} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm">{c.name}</span>
                        {other ? (
                          <span className="block truncate text-xs text-muted-foreground">{t('washLines.nowIn', { name: other })}</span>
                        ) : null}
                      </span>
                      {on ? <Check className="size-4 shrink-0 text-primary" /> : null}
                    </button>
                  );
                })}
              </div>
            </div>
            {areas ? (
              <div className="space-y-2">
                <p className="text-sm font-medium">{t('placeAreas.lineTitle')}</p>
                <div className="divide-y divide-border/60 rounded-lg border border-border/60">
                  {PLACE_STAGES.map((stage) => (
                    <div key={stage} className="flex flex-col gap-2 px-3 py-2.5 sm:flex-row sm:items-center sm:justify-between">
                      <span className="text-sm">{t(`placeAreas.stages.${stage}`)}</span>
                      <Select value={placeOf(stage)} onValueChange={(v) => setPlaces((p) => ({ ...p, [stage]: v }))}>
                        <SelectTrigger className="w-full sm:w-56">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {areas.stages[stage].map((area) => (
                            <SelectItem key={area.id} value={area.id}>
                              {area.isDefault ? t(`placeAreas.defaultName.${stage}`) : area.name}
                            </SelectItem>
                          ))}
                          <SelectItem value={AREA_NOT_ASKED}>{t('placeAreas.notAsked')}</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                  ))}
                </div>
                <p className="text-xs text-muted-foreground">{t('placeAreas.lineHint')}</p>
              </div>
            ) : null}
            {areas ? (
              <div className="space-y-2">
                <Label htmlFor="wash-line-drying">{t('placeAreas.dryingHours')}</Label>
                <Input
                  id="wash-line-drying"
                  type="number"
                  min={0}
                  max={72}
                  inputMode="numeric"
                  className="sm:w-40"
                  value={hoursValue}
                  placeholder={t('placeAreas.dryingHoursPlaceholder')}
                  onChange={(e) => setHours(e.target.value)}
                />
                <p className="text-xs text-muted-foreground">{t('placeAreas.dryingHoursHint')}</p>
              </div>
            ) : null}
          </DialogBody>
          <DialogFooter>
            {line ? (
              <Button
                type="button"
                variant="ghost"
                className="text-destructive hover:bg-destructive/10 hover:text-destructive max-sm:w-full sm:mr-auto"
                onClick={onDelete}
              >
                <Trash2 className="size-4" />
                {t('common.actions.delete')}
              </Button>
            ) : null}
            <Button type="button" variant="outline" onClick={onClose}>
              {t('common.actions.cancel')}
            </Button>
            <Button type="submit" disabled={!name.trim() || change.isPending || placesChange.isPending}>
              {t(change.isPending || placesChange.isPending ? 'common.actions.saving' : 'common.actions.save')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
