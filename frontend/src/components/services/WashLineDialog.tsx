import { useState } from 'react';
import { Check, Trash2 } from 'lucide-react';
import { ServiceArt } from '@/components/illustrations/ServiceArt';
import { Button } from '@/components/ui/button';
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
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

/** Bo'lim tanlaydigan joy bosqichlari. Qabulda bitta joy, qolganida bir nechta. */
const PLACE_STAGES: PlaceStage[] = ['intake', 'drying', 'rack'];
type LinePlaces = { intake: string; drying: string[]; rack: string[] };
const DEFAULT_PLACES: LinePlaces = { intake: DEFAULT_AREA_ID, drying: [DEFAULT_AREA_ID], rack: [DEFAULT_AREA_ID] };

/**
 * Bo'lim: nomi, unga boradigan buyumlar va sexdagi joylari. Boshqa bo'limdagi
 * buyum belgilansa ko'chadi. Joylar — belgilanadigan tugmalar (maket
 * `docs/mockups/2026-12-09-joylar-v2.png`, 2-ekran): kulrang tanlov qutilari
 * og'ir edi va bir nechta joyni ko'rsata olmasdi.
 */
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
  const stored = areas?.lines.find((l) => l.id === line?.id);
  const current: LinePlaces = stored?.places ?? DEFAULT_PLACES;
  const [places, setPlaces] = useState<LinePlaces | null>(null);
  const shown = places ?? current;
  const placesChanged = places !== null && JSON.stringify(places) !== JSON.stringify(current);
  const currentHours = stored?.dryingHours ?? null;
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

  /** Tugma bosildi: qabulda — almashtiradi; quritish/javonda — qo'shadi/olib tashlaydi. */
  const choose = (stage: PlaceStage, id: string) =>
    setPlaces((prev) => {
      const now = prev ?? current;
      if (stage === 'intake') return { ...now, intake: id };
      const list = now[stage];
      let next: string[];
      if (id === AREA_NOT_ASKED) next = [AREA_NOT_ASKED];
      else if (list.includes(id)) next = list.filter((v) => v !== id);
      else next = [...list.filter((v) => v !== AREA_NOT_ASKED), id];
      // Oxirgisini olib bo'lmaydi — bo'lim joysiz qolmasin.
      return next.length ? { ...now, [stage]: next } : now;
    });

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
                  // Joylar va quritish vaqti o'zgarmagan bo'lsa ikkinchi so'rov yo'q.
                  if (!lineId || (!placesChanged && !hoursChanged)) return onClose();
                  placesChange.mutate(
                    {
                      kind: 'line',
                      lineId,
                      places: shown,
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
            <DialogTitle>{line ? line.name : t('washLines.newTitle')}</DialogTitle>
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
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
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
                        'flex min-w-0 items-center gap-2 rounded-lg border px-2 py-1.5 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40',
                        on ? 'border-primary bg-primary/5' : 'border-border hover:bg-muted/50',
                      )}
                    >
                      <ServiceArt flat name={c.name} kind={c.kind} size={28} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm">{c.name}</span>
                        {other ? <span className="block truncate text-xs text-muted-foreground">{other}</span> : null}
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
                {PLACE_STAGES.map((stage) => {
                  const selected = stage === 'intake' ? [shown.intake] : shown[stage];
                  return (
                    <div key={stage} className="space-y-2.5 rounded-lg border border-border/70 px-3 py-3">
                      <p className="flex flex-wrap items-baseline gap-x-2 text-sm font-medium">
                        {t(`placeAreas.stages.${stage}`)}
                        <span className="text-xs font-normal text-muted-foreground">
                          {t(stage === 'intake' ? 'placeAreas.pickOne' : 'placeAreas.pickMany')}
                        </span>
                      </p>
                      <div className="flex flex-wrap gap-1.5">
                        {[...areas.stages[stage], null].map((area) => {
                          const id = area?.id ?? AREA_NOT_ASKED;
                          const at = selected.indexOf(id);
                          const on = at >= 0;
                          const off = area ? !area.active : false;
                          const label = area
                            ? area.isDefault
                              ? t(`placeAreas.defaultName.${stage}`)
                              : area.name
                            : t('placeAreas.notAsked');
                          return (
                            <button
                              key={id}
                              type="button"
                              aria-pressed={on}
                              onClick={() => choose(stage, id)}
                              className={cn(
                                'inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40',
                                on ? 'border-primary bg-primary/10 font-medium text-primary' : 'border-border hover:bg-muted/50',
                                off && 'border-dashed text-muted-foreground',
                              )}
                            >
                              {on && stage !== 'intake' && area ? (
                                <span
                                  className={cn(
                                    'inline-flex size-4 items-center justify-center rounded-full text-[10px] font-semibold text-white',
                                    off ? 'bg-muted-foreground/60' : 'bg-primary',
                                  )}
                                >
                                  {at + 1}
                                </span>
                              ) : null}
                              {label}
                              {off ? <span className="text-xs font-normal">· {t('placeAreas.offShort')}</span> : null}
                            </button>
                          );
                        })}
                      </div>
                      {stage === 'drying' ? (
                        <div className="flex flex-wrap items-center gap-2 border-t border-dashed border-border/70 pt-2.5 text-sm">
                          <Label htmlFor="wash-line-drying" className="font-normal">
                            {t('placeAreas.dryingHours')}
                          </Label>
                          <Input
                            id="wash-line-drying"
                            type="number"
                            min={0}
                            max={72}
                            inputMode="numeric"
                            className="h-8 w-20 text-center"
                            value={hoursValue}
                            placeholder="—"
                            onChange={(e) => setHours(e.target.value)}
                          />
                          <span>{t('placeAreas.hoursUnit')}</span>
                          <span className="text-xs text-muted-foreground">{t('placeAreas.dryingHoursHint')}</span>
                        </div>
                      ) : null}
                    </div>
                  );
                })}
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
