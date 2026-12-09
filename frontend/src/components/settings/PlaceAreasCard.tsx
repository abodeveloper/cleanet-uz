import { useState } from 'react';
import { Layers, Pencil, Plus, Trash2 } from 'lucide-react';
import { ConfirmDialog, SectionHeader, segmentTabsList, segmentTabsShell, segmentTabsTrigger } from '@/components/common';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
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
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useTranslation } from '@/i18n';
import { cn } from '@/lib/utils';
import { slotCodes, SLOT_MAX_COLUMNS, SLOT_MAX_ROWS } from '@/modules/orders';
import {
  areaSlotCount,
  useChangePlaceAreas,
  usePlaceAreas,
  type PlaceAreaLayout,
  type PlaceAreaRow,
  type PlaceMode,
  type PlaceStage,
} from '@/modules/services';

/**
 * Bo'limlar uchun qo'shimcha joy hududlari (quritish, qadoqlash javoni).
 * «Umumiy» hudud — shu sahifadagi yuqoridagi sozlamalar: u bu yerda
 * takrorlanmaydi (bitta fakt — bitta joy). Hududni qaysi bo'lim ishlatishi
 * bo'lim oynasida tanlanadi. Qabul hududi — keyingi bosqichda.
 */
const STAGES: Extract<PlaceStage, 'drying' | 'rack'>[] = ['drying', 'rack'];
const MODES: PlaceMode[] = ['off', 'optional', 'required'];

export function PlaceAreasCard() {
  const { t } = useTranslation();
  const { data } = usePlaceAreas();
  const change = useChangePlaceAreas();
  const [stage, setStage] = useState<(typeof STAGES)[number]>('drying');
  const [editing, setEditing] = useState<{ area: PlaceAreaRow | null } | null>(null);
  const [removing, setRemoving] = useState<PlaceAreaRow | null>(null);
  if (!data) return null;
  const extra = data.stages[stage].filter((a) => !a.isDefault);
  const lineName = (id: string) => data.lines.find((l) => l.id === id)?.name ?? '';

  return (
    <Card>
      <SectionHeader
        icon={Layers}
        title={t('placeAreas.title')}
        description={t('placeAreas.description')}
        action={
          <Button type="button" size="sm" onClick={() => setEditing({ area: null })}>
            <Plus className="size-4" />
            {t('placeAreas.add')}
          </Button>
        }
      />
      <CardContent className="space-y-3">
        <Tabs value={stage} onValueChange={(v) => setStage(v as typeof stage)}>
          <div className={segmentTabsShell}>
            <TabsList className={segmentTabsList}>
              {STAGES.map((s) => (
                <TabsTrigger key={s} value={s} className={segmentTabsTrigger}>
                  {t(`placeAreas.stages.${s}`)}
                </TabsTrigger>
              ))}
            </TabsList>
          </div>
        </Tabs>
        {extra.length === 0 ? (
          <p className="rounded-xl border border-dashed border-border px-4 py-5 text-center text-sm text-muted-foreground">
            {t('placeAreas.empty')}
          </p>
        ) : (
          <ul className="divide-y divide-border/60 overflow-hidden rounded-xl border border-border/60">
            {extra.map((area) => (
              <li key={area.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="flex flex-wrap items-center gap-2 text-sm font-medium">
                    {area.name}
                    <Badge variant="muted">{t(`settings.company.fieldRules.modes.${area.mode}`)}</Badge>
                  </p>
                  <p className="text-xs text-muted-foreground">
                    {areaSlotCount(area.layout) > 0
                      ? t('placeAreas.slotCount', { count: areaSlotCount(area.layout) })
                      : t('placeAreas.freeText')}
                    {' · '}
                    {area.lineIds.length
                      ? t('placeAreas.usedBy', { names: area.lineIds.map(lineName).join(', ') })
                      : t('placeAreas.unused')}
                  </p>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={t('common.actions.edit')}
                  onClick={() => setEditing({ area })}
                >
                  <Pencil className="size-4" />
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={t('common.actions.delete')}
                  onClick={() => setRemoving(area)}
                >
                  <Trash2 className="size-4" />
                </Button>
              </li>
            ))}
          </ul>
        )}
        <p className="text-xs text-muted-foreground">{t('placeAreas.defaultHint')}</p>
      </CardContent>
      {editing ? (
        <PlaceAreaDialog stage={stage} area={editing.area} onClose={() => setEditing(null)} />
      ) : null}
      <ConfirmDialog
        open={Boolean(removing)}
        onOpenChange={(open) => !open && setRemoving(null)}
        title={t('placeAreas.deleteTitle')}
        description={t('placeAreas.deleteText', { name: removing?.name ?? '' })}
        confirmLabel={t('common.actions.delete')}
        isLoading={change.isPending}
        onConfirm={() =>
          removing &&
          change.mutate({ kind: 'remove', stage, id: removing.id }, { onSuccess: () => setRemoving(null) })
        }
      />
    </Card>
  );
}

function PlaceAreaDialog({
  stage,
  area,
  onClose,
}: {
  stage: 'drying' | 'rack';
  area: PlaceAreaRow | null;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const change = useChangePlaceAreas();
  const [name, setName] = useState(area?.name ?? '');
  const [mode, setMode] = useState<PlaceMode>(area?.mode ?? 'required');
  const [layout, setLayout] = useState<PlaceAreaLayout>(
    area?.layout ??
      (stage === 'rack'
        ? { mode: 'grid', rows: 3, columns: 4 }
        : { mode: 'linear', rows: 5, columns: 1, express: [] }),
  );
  const isGrid = layout.mode === 'grid';
  const codes = slotCodes(layout);
  const clamp = (v: string, max: number) => Math.max(0, Math.min(max, Math.floor(Number(v) || 0)));
  const toggleExpress = (code: string) =>
    setLayout((l) => ({
      ...l,
      express: l.express?.includes(code) ? l.express.filter((c) => c !== code) : [...(l.express ?? []), code],
    }));

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-lg">
        <form
          className="flex min-h-0 flex-1 flex-col"
          onSubmit={(e) => {
            e.preventDefault();
            change.mutate(
              {
                kind: 'save',
                stage,
                id: area?.id ?? null,
                name,
                mode,
                // Joylar sonidan tashqaridagi tezkor belgisi saqlanmaydi (serverda ham).
                layout: { ...layout, express: layout.express?.filter((c) => codes.includes(c)) },
              },
              { onSuccess: onClose },
            );
          }}
        >
          <DialogHeader>
            <DialogTitle>{t(area ? 'placeAreas.editTitle' : 'placeAreas.newTitle', { stage: t(`placeAreas.stages.${stage}`) })}</DialogTitle>
            <DialogDescription>{t('placeAreas.dialogHint')}</DialogDescription>
          </DialogHeader>
          <DialogBody className="space-y-5">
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
            </div>
            {stage === 'rack' ? (
              <div className="space-y-2">
                <Label>{t('placeAreas.rackShape')}</Label>
                <Select
                  value={layout.mode}
                  onValueChange={(v) =>
                    setLayout((l) => ({ ...l, mode: v as 'grid' | 'linear', columns: v === 'linear' ? 1 : Math.max(l.columns, 1) }))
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
                  min={0}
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
                    min={0}
                    max={SLOT_MAX_COLUMNS}
                    value={layout.columns}
                    onChange={(e) => setLayout((l) => ({ ...l, columns: clamp(e.target.value, SLOT_MAX_COLUMNS) }))}
                  />
                </div>
              ) : null}
            </div>
            {codes.length ? (
              <div className="space-y-2">
                <p className="text-xs text-muted-foreground">
                  {stage === 'rack' ? t('placeAreas.preview') : t('placeAreas.expressHint')}
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {codes.map((code) => {
                    const on = layout.express?.includes(code);
                    return stage === 'rack' ? (
                      <span key={code} className="inline-flex h-8 min-w-8 items-center justify-center rounded-md border px-1.5 text-xs font-medium">
                        {code}
                      </span>
                    ) : (
                      <button
                        key={code}
                        type="button"
                        aria-pressed={on}
                        onClick={() => toggleExpress(code)}
                        className={cn(
                          'inline-flex h-8 min-w-8 items-center justify-center rounded-md border px-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40',
                          on ? 'border-amber-500 bg-amber-50 text-amber-900 dark:bg-amber-950/40 dark:text-amber-100' : 'hover:bg-muted/60',
                        )}
                      >
                        {code}
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">{t('placeAreas.freeTextHint')}</p>
            )}
          </DialogBody>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              {t('common.actions.cancel')}
            </Button>
            <Button type="submit" disabled={!name.trim() || change.isPending}>
              {t(change.isPending ? 'common.actions.saving' : 'common.actions.save')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
