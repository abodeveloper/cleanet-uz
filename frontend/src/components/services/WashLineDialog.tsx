import { useRef, useState } from 'react';
import { Archive, Check, Inbox, Sun, Trash2 } from 'lucide-react';
import { ServiceArt } from '@/components/illustrations/ServiceArt';
import { Button } from '@/components/ui/button';
import { Dialog, DialogBody, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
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
import { slotCodes } from '@/modules/orders/utils/slot-layouts';

const STAGE_ICON = { intake: Inbox, drying: Sun, rack: Archive } as const;

/** Bo'lim tanlaydigan joy bosqichlari. Qabulda bitta joy, qolganida bir nechta. */
const PLACE_STAGES: PlaceStage[] = ['intake', 'drying', 'rack'];
type LinePlaces = { intake: string; drying: string[]; rack: string[] };
const DEFAULT_PLACES: LinePlaces = { intake: DEFAULT_AREA_ID, drying: [DEFAULT_AREA_ID], rack: [DEFAULT_AREA_ID] };

/**
 * Bo'lim: nomi, unga boradigan buyumlar va sexdagi joylari. Boshqa bo'limdagi
 * buyum belgilansa ko'chadi. Joylar — belgilanadigan tugmalar (maket
 * `docs/mockups/2026-12-09-joylar-v2.png`, 2-ekran): kulrang tanlov qutilari
 * og'ir edi va bir nechta joyni ko'rsata olmasdi. «Joy so'ralsin» — alohida
 * tugma (`docs/mockups/2026-12-09-quritish-vaqti.png`, 1-ekran): u joy emas,
 * qoida; joylar qatorida tursa boshqalari bilan birga belgilanadigandek
 * ko'rinardi. Quritish vaqti bu yerda EMAS — buyum turida.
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
  // O'chirib-yoqilganda oldingi tanlov qaytsin (bir bosish bilan yo'qolmasin).
  const lastAsked = useRef<Partial<LinePlaces>>({});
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
      const next = list.includes(id) ? list.filter((v) => v !== id) : [...list, id];
      // Oxirgisini olib bo'lmaydi — joy so'ralsa, kamida bittasi bo'lsin.
      return next.length ? { ...now, [stage]: next } : now;
    });

  const isAsked = (p: LinePlaces, stage: PlaceStage) =>
    stage === 'intake' ? p.intake !== AREA_NOT_ASKED : !p[stage].includes(AREA_NOT_ASKED);

  /** «Joy so'ralsin»: o'chsa — `none`, yoqilsa — oldingi tanlov (yoki «Umumiy»). */
  const setAsked = (stage: PlaceStage, asked: boolean) =>
    setPlaces((prev) => {
      const now = prev ?? current;
      if (!asked) {
        if (isAsked(now, stage)) lastAsked.current = { ...lastAsked.current, [stage]: now[stage] };
        return { ...now, [stage]: stage === 'intake' ? AREA_NOT_ASKED : [AREA_NOT_ASKED] };
      }
      const back = lastAsked.current[stage] ?? DEFAULT_PLACES[stage];
      return { ...now, [stage]: back };
    });

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-xl">
        <form
          className="flex min-h-0 flex-1 flex-col"
          onSubmit={(e) => {
            e.preventDefault();
            // Siyosat pasportning «Xodimlar» bo'limida — bu oyna faqat
            // nom, buyumlar va joylar (egasi, 2026-12-16).
            change.mutate(
              {
                kind: 'save',
                id: line?.id ?? null,
                name,
                categoryKeys: picked,
              },
              {
                onSuccess: (saved) => {
                  const lineId =
                    line?.id ?? saved.lines.find((l) => l.name.toLowerCase() === name.trim().toLowerCase())?.id;
                  // Joylar o'zgarmagan bo'lsa ikkinchi so'rov yo'q.
                  if (!lineId || !placesChanged) return onClose();
                  placesChange.mutate({ kind: 'line', lineId, places: shown }, { onSuccess: onClose });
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
                        <span className="block break-words text-sm leading-tight">{c.name}</span>
                        {other ? <span className="block break-words text-xs text-muted-foreground">{other}</span> : null}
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
                  const asked = isAsked(shown, stage);
                  const selected = stage === 'intake' ? [shown.intake] : shown[stage];
                  const StageIcon = STAGE_ICON[stage];
                  return (
                    <div key={stage} className="rounded-xl border border-border/70 p-3">
                      {/* Sarlavha qatori balandligi doim bir xil — tugma bosilganda oyna sakramasin. */}
                      <div className="flex min-h-8 items-center gap-2">
                        <p className="min-w-0 flex-1 truncate text-sm">
                          <span className="font-medium">{t(`placeAreas.stages.${stage}`)}</span>
                          <span className="ml-2 text-xs text-muted-foreground">
                            {asked
                              ? t(stage === 'intake' ? 'placeAreas.pickOne' : 'placeAreas.pickMany')
                              : t(`placeAreas.notAskedStage.${stage}`)}
                          </span>
                        </p>
                        <span className="shrink-0 text-xs text-muted-foreground" aria-hidden>
                          {t('placeAreas.askPlace')}
                        </span>
                        <Switch
                          aria-label={`${t(`placeAreas.stages.${stage}`)}: ${t('placeAreas.askPlace')}`}
                          checked={asked}
                          onCheckedChange={(on) => setAsked(stage, on)}
                        />
                      </div>
                      {/* So'ralmasa ham kartochkalar joyida qoladi (xira) — balandlik o'zgarmaydi. */}
                      <div
                        className={cn(
                          'mt-2.5 grid gap-2 transition-opacity sm:grid-cols-2',
                          !asked && 'pointer-events-none opacity-40',
                        )}
                        aria-disabled={!asked}
                      >
                        {areas.stages[stage].map((area) => {
                          const at = asked ? selected.indexOf(area.id) : -1;
                          const on = at >= 0;
                          const off = !area.active;
                          const count = slotCodes(area.layout).length;
                          const label = area.isDefault ? t(`placeAreas.defaultName.${stage}`) : area.name;
                          return (
                            <button
                              key={area.id}
                              type="button"
                              aria-pressed={on}
                              tabIndex={asked ? 0 : -1}
                              onClick={() => choose(stage, area.id)}
                              className={cn(
                                'flex min-w-0 items-center gap-2 rounded-lg border px-2.5 py-2 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40',
                                on ? 'border-primary bg-primary/5' : 'border-border hover:bg-muted/50',
                                off && 'border-dashed',
                              )}
                            >
                              <span
                                className={cn(
                                  'flex size-8 shrink-0 items-center justify-center rounded-md',
                                  on && !off ? 'bg-primary/10 text-primary' : 'bg-muted text-muted-foreground',
                                )}
                              >
                                <StageIcon className="size-4" strokeWidth={1.75} />
                              </span>
                              <span className="min-w-0 flex-1">
                                <span className={cn('block truncate text-sm font-medium', off && 'text-muted-foreground')}>
                                  {label}
                                </span>
                                <span className="block truncate text-xs text-muted-foreground">
                                  {off
                                    ? t('placeAreas.offShort')
                                    : count
                                      ? t('placeAreas.cardSlots', { count })
                                      : t('placeAreas.cardFree')}
                                </span>
                              </span>
                              {on ? (
                                stage === 'intake' ? (
                                  <Check className="size-4 shrink-0 text-primary" />
                                ) : (
                                  <span
                                    className={cn(
                                      'inline-flex size-5 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold text-white',
                                      off ? 'bg-muted-foreground/60' : 'bg-primary',
                                    )}
                                  >
                                    {at + 1}
                                  </span>
                                )
                              ) : null}
                            </button>
                          );
                        })}
                      </div>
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
