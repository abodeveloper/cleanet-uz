import { useState, type ReactNode } from 'react';
import { Archive, MapPin, Pencil, Plus, Sun, Trash2, X, Zap } from 'lucide-react';
import { Link } from 'react-router-dom';
import {
  ConfirmDialog,
  InfoCallout,
  segmentTabsCountBadge,
  segmentTabsList,
  segmentTabsShell,
  segmentTabsTrigger,
} from '@/components/common';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useTranslation } from '@/i18n';
import { cn } from '@/lib/utils';
import {
  defaultSlotCodes,
  slotCodes,
  slotKey,
  SLOT_NAME_MAX,
  SLOT_MAX_COLUMNS,
  SLOT_MAX_ROWS,
  useDryingLocations,
  useIntakeLocations,
  usePackagingRacks,
} from '@/modules/orders';
import {
  AREA_NOT_ASKED,
  intakeAreaItemNames,
  useChangePlaceAreas,
  usePlaceAreas,
  useWashLines,
  type PlaceAreaLayout,
  type PlaceAreaRow,
  type PlaceMode,
  type PlaceStage,
} from '@/modules/services';

/**
 * «Sexdagi joylar» — tasdiqlangan maket (`docs/mockups/2026-12-09-joy-hududlari.png`,
 * 1-ekran): bosqich yorlig'i → shu bosqichning joylari kartochka bo'lib.
 * «Umumiy» joy ham oddiy kartochka — alohida tepadagi rejim qatori va
 * sxema kartasi YO'Q (egasi 2026-12-09: «bir yerida hudud, tepasida qabul
 * joylari — tushunmadim»). Bitta fakt — bitta joy: rejim, joylar va
 * «Ishlatadi» shu kartochkada; bo'lim joyni o'z oynasida tanlaydi.
 */
const STAGES: PlaceStage[] = ['intake', 'drying', 'rack'];
const MODES: PlaceMode[] = ['off', 'optional', 'required'];
const STAGE_ICON = { intake: MapPin, drying: Sun, rack: Archive } as const;
type Tab = PlaceStage | 'warehouse';

export function WorkshopPlaces({ warehouse }: { warehouse: ReactNode }) {
  const { t } = useTranslation();
  const { data } = usePlaceAreas();
  const { data: lines } = useWashLines();
  const [tab, setTab] = useState<Tab>('intake');
  const [editing, setEditing] = useState<{ stage: PlaceStage; area: PlaceAreaRow | null } | null>(null);

  return (
    <Tabs value={tab} onValueChange={(v) => setTab(v as Tab)} className="space-y-4">
      <div className={segmentTabsShell}>
        <TabsList className={segmentTabsList}>
          {STAGES.map((s) => (
            <TabsTrigger key={s} value={s} className={segmentTabsTrigger}>
              {t(`placeAreas.stages.${s}`)}
              {data ? <span className={segmentTabsCountBadge}>{data.stages[s].length}</span> : null}
            </TabsTrigger>
          ))}
          <TabsTrigger value="warehouse" className={segmentTabsTrigger}>
            {t('placeAreas.stages.warehouse')}
          </TabsTrigger>
        </TabsList>
      </div>

      {data
        ? STAGES.map((stage) => {
            const areas = data.stages[stage];
            const notAsked = data.lines
              .filter((l) => [l.places[stage]].flat().includes(AREA_NOT_ASKED))
              .map((l) => l.name);
            const hasLoose = Boolean(lines?.categories.some((c) => !c.lineId));
            const lineName = (id: string) => data.lines.find((l) => l.id === id)?.name ?? '';
            return (
              <TabsContent key={stage} value={stage} className="mt-0 space-y-3">
                <div className="flex flex-wrap items-center gap-3">
                  <p className="min-w-0 flex-1 text-sm text-muted-foreground">{t(`placeAreas.stageHint.${stage}`)}</p>
                  <Button type="button" size="sm" onClick={() => setEditing({ stage, area: null })}>
                    <Plus className="size-4" />
                    {t(`placeAreas.add.${stage}`)}
                  </Button>
                </div>
                {areas.map((area) => (
                  <AreaCard
                    key={area.id}
                    stage={stage}
                    area={area}
                    users={[
                      ...area.lineIds.map(lineName),
                      ...(area.isDefault && hasLoose ? [t('placeAreas.looseItems')] : []),
                    ]}
                    onEdit={() => setEditing({ stage, area })}
                  />
                ))}
                {notAsked.length ? (
                  <p className="text-xs text-muted-foreground">
                    {t(`placeAreas.notAskedNote.${stage}`, { names: notAsked.map((n) => `«${n}»`).join(', ') })}
                  </p>
                ) : null}
                <p className="text-xs text-muted-foreground">
                  {t('placeAreas.linesHintBefore')}{' '}
                  <Link to="/workshop/lines" className="font-medium text-foreground underline underline-offset-2">
                    {t('placeAreas.linesHintLink')}
                  </Link>{' '}
                  {t('placeAreas.linesHintAfter')}
                </p>
              </TabsContent>
            );
          })
        : null}

      <TabsContent value="warehouse" className="mt-0">
        {warehouse}
      </TabsContent>

      {editing ? (
        <PlaceAreaDialog stage={editing.stage} area={editing.area} onClose={() => setEditing(null)} />
      ) : null}
    </Tabs>
  );
}

/** «Umumiy» joy nomi bosqichga qarab: «Umumiy qabul», «Umumiy quritish», «Umumiy javon». */
function useAreaName() {
  const { t } = useTranslation();
  return (stage: PlaceStage, area: Pick<PlaceAreaRow, 'isDefault' | 'name'>) =>
    area.isDefault ? t(`placeAreas.defaultName.${stage}`) : area.name;
}

function AreaCard({
  stage,
  area,
  users,
  onEdit,
}: {
  stage: PlaceStage;
  area: PlaceAreaRow;
  users: string[];
  onEdit: () => void;
}) {
  const { t } = useTranslation();
  const nameOf = useAreaName();
  const change = useChangePlaceAreas();
  const Icon = STAGE_ICON[stage];
  const codes = slotCodes(area.layout);
  const isGrid = area.layout.mode === 'grid' && stage === 'rack';
  const express = area.layout.express ?? [];
  const off = !area.active;
  // O'chirilgan joyda hali turgan buyumlar — «olinganda bo'shaydi».
  const occupied = useOccupied(stage, off ? area.id : null);
  return (
    <Card>
      <CardContent className="space-y-3 py-4">
        <div className="flex flex-wrap items-center gap-3">
          {/* Nom o‘z qatorini oladi: telefonda belgi va tugmalar uni «U…» qilib qo‘yardi. */}
          <div className="flex min-w-0 grow basis-48 items-center gap-3">
            <span
              className={cn(
                'flex size-9 shrink-0 items-center justify-center rounded-lg',
                off ? 'bg-muted text-muted-foreground' : 'bg-primary/10 text-primary',
              )}
            >
              <Icon className="size-4" />
            </span>
            <p className={cn('min-w-0 flex-1 truncate text-base font-semibold', off && 'text-muted-foreground')}>
              {nameOf(stage, area)}
            </p>
          </div>
          <Badge variant={off ? 'muted' : area.mode === 'required' ? 'default' : 'muted'}>
            {off ? t('placeAreas.offBadge') : t(`settings.company.fieldRules.modes.${area.mode}`)}
          </Badge>
          {area.isDefault ? null : (
            <label className="inline-flex items-center gap-2 text-sm">
              {t('placeAreas.active')}
              <Switch
                checked={area.active}
                disabled={change.isPending}
                onCheckedChange={(active) =>
                  change.mutate({
                    kind: 'save',
                    stage,
                    id: area.id,
                    name: area.name,
                    mode: area.mode,
                    layout: area.layout,
                    active,
                  })
                }
              />
            </label>
          )}
          <Button type="button" variant="outline" size="sm" onClick={onEdit}>
            <Pencil className="size-4" />
            {t('common.actions.edit')}
          </Button>
        </div>
        {area.mode === 'off' ? (
          <p className="text-sm text-muted-foreground">{t(`placeAreas.offText.${stage}`)}</p>
        ) : (
          <div className="flex flex-wrap gap-x-8 gap-y-3">
            <div className="space-y-1.5">
              <p className="text-xs text-muted-foreground">
                {codes.length ? t('placeAreas.slotCount', { count: codes.length }) : t('placeAreas.slotsTitle')}
              </p>
              {codes.length ? (
                <div
                  className={cn(isGrid ? 'inline-grid gap-1.5' : 'flex flex-wrap gap-1.5')}
                  style={isGrid ? { gridTemplateColumns: `repeat(${area.layout.columns}, minmax(2.25rem, 1fr))` } : undefined}
                >
                  {codes.map((code) => (
                    <SlotChip key={code} code={code} express={!off && express.includes(code)} muted={off} />
                  ))}
                </div>
              ) : (
                <p className="text-sm">{t('placeAreas.freeText')}</p>
              )}
              {!off && express.some((c) => codes.includes(c)) ? (
                <p className="text-xs text-muted-foreground">{t('placeAreas.expressLegend')}</p>
              ) : null}
            </div>
            <div className="space-y-1.5">
              <p className="text-xs text-muted-foreground">
                {t(off ? 'placeAreas.markedByTitle' : 'placeAreas.usedByTitle')}
              </p>
              {users.length ? (
                <div className="flex flex-wrap gap-1.5">
                  {users.map((name) => (
                    <span
                      key={name}
                      className={cn('rounded-md border border-border/70 px-2 py-1 text-sm', off && 'text-muted-foreground')}
                    >
                      {name}
                    </span>
                  ))}
                </div>
              ) : (
                <p className="text-sm text-muted-foreground">{t('placeAreas.unused')}</p>
              )}
            </div>
          </div>
        )}
        {off ? (
          <p className="rounded-lg bg-muted/60 px-3 py-2 text-sm text-muted-foreground">
            {occupied.length
              ? t('placeAreas.offWithItems', {
                  count: occupied.reduce((n, s) => n + s.itemCount, 0),
                  slots: occupied.map((s) => s.code).join(', '),
                })
              : t('placeAreas.offEmpty')}
          </p>
        ) : null}
      </CardContent>
    </Card>
  );
}

function SlotChip({ code, express, muted }: { code: string; express?: boolean; muted?: boolean }) {
  return (
    <span
      className={cn(
        'inline-flex h-8 min-w-8 items-center justify-center rounded-md border px-1.5 text-xs font-medium',
        muted && 'text-muted-foreground',
        express && 'border-amber-500 bg-amber-50 text-amber-900 dark:bg-amber-400/12 dark:text-amber-100',
      )}
    >
      {code}
    </span>
  );
}

/** Joyda hozir buyum turgan o'rinlar (sxemadagi va undan tashqaridagi). `null` — so'ralmaydi. */
function useOccupied(stage: PlaceStage, areaId: string | null) {
  const id = areaId ?? undefined;
  const intake = useIntakeLocations(stage === 'intake' && areaId !== null, id);
  const drying = useDryingLocations(stage === 'drying' && areaId !== null, id);
  const rack = usePackagingRacks(stage === 'rack' && areaId !== null, id);
  const map = stage === 'intake' ? intake.data : stage === 'drying' ? drying.data : rack.data;
  if (!areaId || !map) return [];
  return [...map.slots, ...(map.outside ?? [])].filter((s) => s.itemCount > 0);
}

/** Sxemadan tashqarida qolgan joylardagi buyumlar — kichraytirilganda ogohlantirish. */
function useOutside(stage: PlaceStage, areaId: string | null) {
  const id = areaId ?? undefined;
  const intake = useIntakeLocations(stage === 'intake' && areaId !== null, id);
  const drying = useDryingLocations(stage === 'drying' && areaId !== null, id);
  const rack = usePackagingRacks(stage === 'rack' && areaId !== null, id);
  const map = stage === 'intake' ? intake.data : stage === 'drying' ? drying.data : rack.data;
  return map?.outside ?? [];
}

function PlaceAreaDialog({
  stage,
  area,
  onClose,
}: {
  stage: PlaceStage;
  area: PlaceAreaRow | null;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const nameOf = useAreaName();
  const change = useChangePlaceAreas();
  const outside = useOutside(stage, area?.id ?? null);
  const isDefault = Boolean(area?.isDefault);
  const [name, setName] = useState(area?.name ?? '');
  const [mode, setMode] = useState<PlaceMode>(area?.mode ?? 'required');
  const fallbackLayout: PlaceAreaLayout =
    stage === 'rack' ? { mode: 'grid', rows: 3, columns: 4 } : { mode: 'linear', rows: 5, columns: 1, express: [] };
  const [layout, setLayout] = useState<PlaceAreaLayout>(() => {
    const stored = area?.layout;
    if (!stored) return fallbackLayout;
    // Saqlangan «0 ta joy» — ro'yxat o'chiq; yoqqanda kutilgan namuna chiqsin.
    return slotCodes(stored).length ? stored : { ...fallbackLayout, mode: stored.mode, express: stored.express ?? [] };
  });
  const [withSlots, setWithSlots] = useState(() => !area || slotCodes(area.layout).length > 0);
  const [removing, setRemoving] = useState(false);
  const isGrid = layout.mode === 'grid';
  // «Tezkor uchun» joy TARTIBI bo'yicha: nom o'zgarsa belgi yo'qolmasin.
  const [expressAt, setExpressAt] = useState<Set<number>>(() => {
    const keys = new Set((layout.express ?? []).map(slotKey));
    return new Set(slotCodes(layout).flatMap((c, i) => (keys.has(slotKey(c)) ? [i] : [])));
  });
  // Qaysi o'ringa qaysi buyum (faqat qabulda) — tartib bo'yicha, nom o'zgarsa yo'qolmasin.
  const [kindsAt, setKindsAt] = useState<Map<number, string[]>>(() => {
    const byKey = new Map(Object.entries(layout.kinds ?? {}).map(([c, n]) => [slotKey(c), n]));
    return new Map(slotCodes(layout).flatMap((c, i) => (byKey.has(slotKey(c)) ? [[i, byKey.get(slotKey(c))!]] : [])));
  });
  const { data: places } = usePlaceAreas();
  const { data: lines } = useWashLines();
  const itemNames = intakeAreaItemNames(places, lines, area);
  const letters = withSlots ? defaultSlotCodes(layout) : [];
  const names = letters.map((_, i) => layout.names?.[i] ?? '');
  const codes = letters.map((letter, i) => names[i].trim() || letter);
  // Bitta kod ikki joyni ko'rsatmasin: takror nom — xato (serverda ham tashlanadi).
  const taken = codes.map((code, i) => codes.findIndex((c) => slotKey(c) === slotKey(code)) !== i);
  const hasTaken = taken.some(Boolean);
  const renamed = Boolean(area) && codes.some((c, i) => {
    const was = slotCodes(area?.layout)[i];
    return was !== undefined && slotKey(was) !== slotKey(c);
  });
  const clamp = (v: string, max: number) => Math.max(0, Math.min(max, Math.floor(Number(v) || 0)));
  const toggleExpress = (index: number) =>
    setExpressAt((prev) => {
      const next = new Set(prev);
      if (next.has(index)) next.delete(index);
      else next.add(index);
      return next;
    });
  const setName_ = (index: number, value: string) =>
    setLayout((l) => {
      const list = defaultSlotCodes(l).map((_, i) => l.names?.[i] ?? '');
      list[index] = value.slice(0, SLOT_NAME_MAX);
      return { ...l, names: list };
    });
  const title = area ? nameOf(stage, area) : t(`placeAreas.newTitle.${stage}`);

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <form
          className="flex min-h-0 flex-1 flex-col"
          onSubmit={(e) => {
            e.preventDefault();
            // Oyna portalda, lekin React hodisasi Sozlamalar <form>iga ko'tariladi —
            // to'xtatilmasa korxona formasi ham saqlanib ketadi.
            e.stopPropagation();
            change.mutate(
              {
                kind: 'save',
                stage,
                id: area?.id ?? null,
                name: isDefault ? '' : name,
                mode,
                // Ro'yxat o'chiq — 0 ta joy, xodim joyni qo'lda yozadi.
                // Joylar sonidan tashqaridagi tezkor belgisi saqlanmaydi (serverda ham).
                layout: withSlots
                  ? {
                      ...layout,
                      names: names.map((n) => n.trim()),
                      express: codes.filter((_, i) => expressAt.has(i)),
                      kinds: Object.fromEntries(
                        codes.flatMap((c, i) => (kindsAt.get(i)?.length ? [[c, kindsAt.get(i)!]] : [])),
                      ),
                    }
                  : { ...layout, rows: 0, express: [], names: [], kinds: {} },
              },
              { onSuccess: onClose },
            );
          }}
        >
          <DialogHeader>
            <DialogTitle>{title}</DialogTitle>
            <DialogDescription>{t(`placeAreas.dialogHint.${stage}`)}</DialogDescription>
          </DialogHeader>
          <DialogBody className="space-y-5">
            {isDefault ? null : (
              <div className="space-y-2">
                <Label htmlFor="place-area-name">{t('placeAreas.name')}</Label>
                <Input
                  id="place-area-name"
                  value={name}
                  maxLength={40}
                  placeholder={t(`placeAreas.namePlaceholder.${stage}`)}
                  onChange={(e) => setName(e.target.value)}
                />
              </div>
            )}
            <div className="space-y-2">
              <Label>{t('placeAreas.mode')}</Label>
              <Select value={mode} onValueChange={(v) => setMode(v as PlaceMode)}>
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {MODES.map((m) => (
                    <SelectItem key={m} value={m}>
                      {t(`settings.company.fieldRules.modes.${m}`)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <p className="text-xs text-muted-foreground">{t(`placeAreas.modeHint.${mode}`)}</p>
            </div>
            {mode === 'off' ? null : (
              <>
                <div className="flex items-start justify-between gap-4 rounded-lg border border-border/60 px-3 py-2.5">
                  <div className="space-y-0.5">
                    <p className="text-sm font-medium">{t('placeAreas.withSlots')}</p>
                    <p className="text-xs text-muted-foreground">
                      {t(withSlots ? 'placeAreas.withSlotsOn' : 'placeAreas.withSlotsOff')}
                    </p>
                  </div>
                  <Switch checked={withSlots} onCheckedChange={setWithSlots} />
                </div>
                {withSlots ? (
                  <>
                    {stage === 'rack' ? (
                      <div className="space-y-2">
                        <Label>{t('placeAreas.rackShape')}</Label>
                        <Select
                          value={layout.mode}
                          onValueChange={(v) =>
                            setLayout((l) => ({
                              ...l,
                              mode: v as 'grid' | 'linear',
                              columns: v === 'linear' ? 1 : Math.max(l.columns, 1),
                            }))
                          }
                        >
                          <SelectTrigger className="w-full">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            <SelectItem value="grid">{t('placeAreas.shape.grid')}</SelectItem>
                            <SelectItem value="linear">{t('placeAreas.shape.linear')}</SelectItem>
                          </SelectContent>
                        </Select>
                      </div>
                    ) : null}
                    <div className={cn('grid gap-3', isGrid && 'grid-cols-2')}>
                      <div className="space-y-2">
                        <Label htmlFor="place-area-rows">{t(isGrid ? 'placeAreas.rows' : 'placeAreas.count')}</Label>
                        <Input
                          id="place-area-rows"
                          type="number"
                          min={1}
                          max={SLOT_MAX_ROWS}
                          value={layout.rows}
                          onChange={(e) => setLayout((l) => ({ ...l, rows: clamp(e.target.value, SLOT_MAX_ROWS) }))}
                        />
                      </div>
                      {isGrid ? (
                        <div className="space-y-2">
                          <Label htmlFor="place-area-cols">{t('placeAreas.columns')}</Label>
                          <Input
                            id="place-area-cols"
                            type="number"
                            min={1}
                            max={SLOT_MAX_COLUMNS}
                            value={layout.columns}
                            onChange={(e) =>
                              setLayout((l) => ({ ...l, columns: clamp(e.target.value, SLOT_MAX_COLUMNS) }))
                            }
                          />
                        </div>
                      ) : null}
                    </div>
                    {letters.length ? (
                      <div className="space-y-2">
                        <div>
                          <p className="text-sm font-medium">{t('placeAreas.slotNames')}</p>
                          <p className="text-xs text-muted-foreground">
                            {t(stage === 'rack' ? 'placeAreas.slotNamesHint' : stage === 'intake' ? 'placeAreas.slotNamesHintIntake' : 'placeAreas.slotNamesHintExpress')}
                          </p>
                        </div>
                        {stage === 'intake' ? (
                          <IntakeSlotRows
                            letters={letters}
                            names={names}
                            codes={codes}
                            taken={taken}
                            express={expressAt}
                            kinds={kindsAt}
                            itemNames={itemNames}
                            onName={setName_}
                            onExpress={toggleExpress}
                            onKinds={(i, list) =>
                              setKindsAt((prev) => new Map(prev).set(i, list))
                            }
                          />
                        ) : (
                        <div className="grid max-h-72 grid-cols-2 gap-1.5 overflow-y-auto p-0.5">
                            {letters.map((letter, i) => {
                              const express = expressAt.has(i);
                              return (
                                <div
                                  key={letter}
                                  className={cn(
                                    'flex h-9 min-w-0 items-center gap-1 rounded-md border bg-background pl-1 pr-1',
                                    taken[i] ? 'border-destructive' : express ? 'border-amber-500' : 'border-border',
                                  )}
                                >
                                  <span className="flex h-6 min-w-6 shrink-0 items-center justify-center rounded bg-muted px-1 text-[11px] font-semibold text-muted-foreground">
                                    {letter}
                                  </span>
                                  <input
                                    aria-label={t('placeAreas.slotNameAria', { code: letter })}
                                    value={names[i]}
                                    maxLength={SLOT_NAME_MAX}
                                    placeholder={letter}
                                    onChange={(e) => setName_(i, e.target.value)}
                                    className="h-full min-w-0 flex-1 bg-transparent px-1 text-sm outline-none placeholder:text-muted-foreground/60"
                                  />
                                  {stage === 'rack' ? null : (
                                    <button
                                      type="button"
                                      aria-pressed={express}
                                      aria-label={t('placeAreas.expressToggle', { code: codes[i] })}
                                      title={t('placeAreas.expressToggle', { code: codes[i] })}
                                      onClick={() => toggleExpress(i)}
                                      className={cn(
                                        'flex size-6 shrink-0 items-center justify-center rounded transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40',
                                        express ? 'bg-amber-100 text-amber-700 dark:bg-amber-400/15 dark:text-amber-300' : 'text-muted-foreground/50 hover:bg-muted',
                                      )}
                                    >
                                      <Zap className="size-3.5" />
                                    </button>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        )}
                        {hasTaken ? (
                          <p className="text-xs text-destructive">{t('placeAreas.slotNameTaken')}</p>
                        ) : renamed ? (
                          <p className="text-xs text-muted-foreground">{t('placeAreas.slotRenameNote')}</p>
                        ) : null}
                      </div>
                    ) : null}
                  </>
                ) : null}
                {outside.length ? (
                  <InfoCallout tone="warning">
                    {t('placeAreas.outsideWarning', {
                      slots: outside.map((s) => `${s.code} (${s.itemCount})`).join(', '),
                    })}
                  </InfoCallout>
                ) : null}
              </>
            )}
          </DialogBody>
          <DialogFooter>
            {area && !isDefault ? (
              <Button
                type="button"
                variant="ghost"
                className="text-destructive hover:bg-destructive/10 hover:text-destructive max-sm:w-full sm:mr-auto"
                onClick={() => setRemoving(true)}
              >
                <Trash2 className="size-4" />
                {t('common.actions.delete')}
              </Button>
            ) : null}
            <Button type="button" variant="outline" onClick={onClose}>
              {t('common.actions.cancel')}
            </Button>
            <Button type="submit" disabled={(!isDefault && !name.trim()) || hasTaken || change.isPending}>
              {t(change.isPending ? 'common.actions.saving' : 'common.actions.save')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
      <ConfirmDialog
        open={removing}
        onOpenChange={setRemoving}
        title={t('placeAreas.deleteTitle')}
        description={t('placeAreas.deleteText', {
          name: area?.name ?? '',
          fallback: t(`placeAreas.defaultName.${stage}`),
        })}
        confirmLabel={t('common.actions.delete')}
        isLoading={change.isPending}
        onConfirm={() =>
          area && change.mutate({ kind: 'remove', stage, id: area.id }, { onSuccess: onClose })
        }
      />
    </Dialog>
  );
}

/**
 * Qabul joyining o'rinlari — har birida nomi, qaysi buyumlar qo'yilishi va
 * «tezkor uchun» (egasi, 2026-12-12, maket `docs/mockups/2026-12-12-qabul-joyi.png`).
 * Bir buyum faqat BITTA o'rinda: ikkitasida bo'lsa qaysi biri taklif qilinishi
 * noaniq — boshqa o'rindagi buyum ro'yxatda o'sha o'rin bilan ko'rsatiladi.
 */
function IntakeSlotRows({
  letters,
  names,
  codes,
  taken,
  express,
  kinds,
  itemNames,
  onName,
  onExpress,
  onKinds,
}: {
  letters: string[];
  names: string[];
  codes: string[];
  taken: boolean[];
  express: Set<number>;
  kinds: Map<number, string[]>;
  itemNames: string[];
  onName: (index: number, value: string) => void;
  onExpress: (index: number) => void;
  onKinds: (index: number, list: string[]) => void;
}) {
  const { t } = useTranslation();
  const ownerOf = (name: string) =>
    [...kinds.entries()].find(([, list]) =>
      list.some((n) => n.toLocaleLowerCase('uz') === name.toLocaleLowerCase('uz')),
    )?.[0];
  return (
    <div className="max-h-80 divide-y overflow-y-auto rounded-lg border">
      {letters.map((letter, i) => {
        const mine = kinds.get(i) ?? [];
        return (
          <div key={letter} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2.5">
            <div
              className={cn(
                'flex h-9 w-28 shrink-0 items-center gap-1 rounded-md border bg-background pl-1 pr-1',
                taken[i] ? 'border-destructive' : 'border-border',
              )}
            >
              <span className="flex h-6 min-w-6 shrink-0 items-center justify-center rounded bg-muted px-1 text-[11px] font-semibold text-muted-foreground">
                {letter}
              </span>
              <input
                aria-label={t('placeAreas.slotNameAria', { code: letter })}
                value={names[i]}
                maxLength={SLOT_NAME_MAX}
                placeholder={letter}
                onChange={(e) => onName(i, e.target.value)}
                className="h-full min-w-0 flex-1 bg-transparent px-1 text-sm outline-none placeholder:text-muted-foreground/60"
              />
            </div>
            <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1.5">
              {mine.map((name) => (
                <Badge key={name} variant="success" className="gap-1 pr-1">
                  {name}
                  <button
                    type="button"
                    aria-label={t('placeAreas.kindRemove', { name })}
                    onClick={() => onKinds(i, mine.filter((n) => n !== name))}
                    className="rounded-full p-0.5 hover:bg-black/10"
                  >
                    <X className="size-3" />
                  </button>
                </Badge>
              ))}
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={!itemNames.length}
                    className="h-7 border-dashed px-2 text-xs shadow-none"
                  >
                    <Plus className="size-3" />
                    {t('placeAreas.kindAdd')}
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="start" className="max-h-72 overflow-y-auto">
                  {itemNames.map((name) => {
                    const owner = ownerOf(name);
                    return (
                      <DropdownMenuItem
                        key={name}
                        disabled={owner !== undefined}
                        onSelect={() => onKinds(i, [...mine, name])}
                      >
                        {name}
                        {owner !== undefined ? (
                          <span className="ml-auto pl-3 text-xs text-muted-foreground">{codes[owner]}</span>
                        ) : null}
                      </DropdownMenuItem>
                    );
                  })}
                </DropdownMenuContent>
              </DropdownMenu>
              {mine.length ? null : (
                <span className="text-xs text-muted-foreground">{t('placeAreas.kindAny')}</span>
              )}
            </div>
            <label className="flex shrink-0 items-center gap-2 text-xs text-muted-foreground">
              {t('placeAreas.expressShort')}
              <Switch checked={express.has(i)} onCheckedChange={() => onExpress(i)} />
            </label>
          </div>
        );
      })}
    </div>
  );
}
