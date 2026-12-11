import { useMemo, useState } from 'react';
import { ChevronLeft } from 'lucide-react';
import type { OrderFormService } from '@/modules/orders/types/order.types';
import type { OrderServiceAddon } from '@/modules/services/utils/service-addons';
import { ServiceArt } from '@/components/illustrations/ServiceArt';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { MoneyInput } from '@/components/ui/money-input';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { useTranslation } from '@/i18n';
import { useLabels } from '@/i18n/useLabels';
import { cn, formatMoney } from '@/lib/utils';
import type { PickupLine } from './pickup-lines';
import { ServiceName } from './ServiceName';
import {
  groupServiceTiles,
  pickAvailable,
  pickOfService,
  serviceForPick,
  tileOfService,
  type ServiceTile,
  type TilePick,
} from './service-tiles';
import {
  agreedWorkIds,
  alwaysAddons,
  emptyUnit,
  linesFromUnits,
  optionalAddons,
  unitsFromLine,
  washUnitPrice,
  type EntryUnit,
} from './service-entry';

type Step = 'item' | 'type' | 'extras';
const EMPTY: TilePick = { size: '', type: '' };

/**
 * Haydovchining «Xizmat qo'shish» oynasi: buyum → turi va miqdor → qo'shimcha
 * ishlar (egasi 2026-12-10; mockup `docs/mockups/2026-12-10-xizmat-qoshish-modal.jpg`,
 * `…-qoshimcha-ish-buyumga.jpg`). Ish bir nechta buyumli qatorda «Yo'q · 1 ta ·
 * Hammasi» — mijoz «bittasini yig'ib bering» deydi. Ichki qismlar ilovadagilar:
 * plitka — `ItemKindPicker`, tugmalar — `DateRangeChips`, segment — `Tabs`.
 */
export function ServiceEntryDialog({
  open,
  onOpenChange,
  services,
  agreement,
  servicePriceOverrides,
  initial,
  onSubmit,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  services: OrderFormService[];
  /** Operator kelishgan ishlar — yangi qatorda oldindan belgilanadi. */
  agreement?: OrderServiceAddon[] | null;
  /** Kelishilgan narxlar — sarlavhadagi birlik narxi uchun. */
  servicePriceOverrides?: { serviceId: string; unitPrice: string }[] | null;
  /** Tahrir qilinayotgan qator; bo'lmasa — yangi. */
  initial?: PickupLine | null;
  /** Bir yoki bir nechta qator: o'lchami/ishi har xil buyumlar alohida. */
  onSubmit: (lines: PickupLine[]) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {/* Balandlik va o'rin hamma qadamda bir xil: o'rtaga tekislangan oyna
          qadam almashganda sakrardi (egasi, 2026-12-10: «qimirlab ketyabdi»). */}
      <DialogContent className="top-[max(1rem,calc(50dvh-17.5rem))] h-[min(35rem,calc(100dvh-2rem))] translate-y-0 data-[state=closed]:zoom-out-100 data-[state=open]:zoom-in-100 sm:max-w-md">
        {open ? (
          <EntrySteps
            key={initial?.id ?? 'new'}
            services={services}
            agreement={agreement}
            servicePriceOverrides={servicePriceOverrides}
            initial={initial}
            onCancel={() => onOpenChange(false)}
            onSubmit={(lines) => {
              onSubmit(lines);
              onOpenChange(false);
            }}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function EntrySteps({
  services,
  agreement,
  servicePriceOverrides,
  initial,
  onCancel,
  onSubmit,
}: {
  services: OrderFormService[];
  agreement?: OrderServiceAddon[] | null;
  servicePriceOverrides?: { serviceId: string; unitPrice: string }[] | null;
  initial?: PickupLine | null;
  onCancel: () => void;
  onSubmit: (lines: PickupLine[]) => void;
}) {
  const { t } = useTranslation();
  const { serviceUnits } = useLabels();
  const tiles = useMemo(() => groupServiceTiles(services), [services]);
  const initialService = services.find((s) => s.id === initial?.serviceId);

  const [step, setStep] = useState<Step>(initialService ? 'type' : 'item');
  const [tileKey, setTileKey] = useState(() =>
    initialService ? tileOfService(tiles, initialService.id)?.key : undefined,
  );
  const [pick, setPick] = useState<TilePick>(() =>
    initialService ? pickOfService(initialService) : EMPTY,
  );
  const [quantity, setQuantity] = useState(initial?.quantity ?? '1');
  // Har buyum o'z o'lchami va ishlari bilan (egasi: «qaysi gilamda?»).
  const [units, setUnits] = useState<EntryUnit[]>(() =>
    initial ? unitsFromLine(initial) : [emptyUnit()],
  );

  const tile = tiles.find((x) => x.key === tileKey);
  const service = tile ? serviceForPick(tile, pick) : undefined;
  const qty = Math.max(1, Math.floor(Number(quantity) || 1));
  const many = qty > 1;
  const withAddons = (x: OrderFormService) => (x.addons?.length ?? 0) > 0;
  const sqm = service?.unitType === 'sq_meter';
  const kg = service?.unitType === 'kg';
  // Bir nechta buyumda o'lcham (vazn) har biriga alohida — 3-qadamda.
  const thirdStep = (x: OrderFormService | undefined) =>
    !!x && (withAddons(x) || (many && x.unitType !== 'piece'));
  // Qadamlar soni tanlovdan oldin ham to'g'ri: xizmat hali aniq bo'lmasa —
  // shu buyumning (yoki katalogning) birorta turida kerakmi.
  const extrasAhead = service
    ? thirdStep(service)
    : (tile?.services ?? services).some((x) => thirdStep(x));
  const steps: Step[] = extrasAhead ? ['item', 'type', 'extras'] : ['item', 'type'];
  const stepTitle = {
    item: t('tasks.pickup.pickItem'),
    type: t('tasks.pickup.pickType'),
    extras:
      many && tile
        ? t('tasks.pickup.stepEach', { name: tile.name })
        : t('tasks.pickup.stepExtras'),
  }[step];
  const worksOf = (u: EntryUnit) =>
    u.works ?? (service ? agreedWorkIds(service, agreement) : []);
  const setUnit = (i: number, patch: Partial<EntryUnit>) =>
    setUnits((all) => all.map((u, j) => (j === i ? { ...u, ...patch } : u)));
  const toggleWork = (i: number, id: string, on: boolean) => {
    const works = worksOf(units[i]!);
    setUnit(i, { works: on ? [...works, id] : works.filter((w) => w !== id) });
  };
  const toggleAll = (id: string, on: boolean) =>
    setUnits((all) =>
      all.map((u) => {
        const works = worksOf(u).filter((w) => w !== id);
        return { ...u, works: on ? [...works, id] : works };
      }),
    );

  const chooseTile = (next: ServiceTile) => {
    if (next.key !== tileKey) {
      setTileKey(next.key);
      setPick(EMPTY);
      setUnits((all) => all.map((u) => ({ ...u, works: undefined })));
    }
    setStep('type');
  };

  const choose = (axis: keyof TilePick, v: string) => {
    if (!tile) return;
    const next = { ...pick, [axis]: v };
    const other = axis === 'size' ? 'type' : 'size';
    if (next[other] && !pickAvailable(tile, other, next[other], next)) next[other] = '';
    setPick(next);
    setUnits((all) => all.map((u) => ({ ...u, works: undefined })));
  };

  // Yangi buyum bo'sh o'lcham va kelishuv ishlari bilan; kamaysa — oxirgilari ketadi.
  const changeQuantity = (v: string) => {
    const to = Math.min(50, Math.max(1, Math.floor(Number(v) || 1)));
    setUnits((all) =>
      to <= all.length
        ? all.slice(0, to)
        : [...all, ...Array.from({ length: to - all.length }, emptyUnit)],
    );
    setQuantity(v);
  };

  const submit = () => {
    if (!service) return;
    onSubmit(linesFromUnits(units.slice(0, qty), service, agreement, initial));
  };

  const back = () => setStep(steps[steps.indexOf(step) - 1] ?? 'item');
  const isLast = steps.indexOf(step) === steps.length - 1;
  const unit = service ? serviceUnits[service.unitType] : '';

  const header = (
    <div className="mb-3 flex items-center gap-3">
      <ServiceArt flat name={tile?.name ?? ''} kind={tile?.kind} size={40} />
      <div className="min-w-0">
        <ServiceName service={service} fallback={tile?.name} className="text-base" />
        {service ? (
          <p className="mt-0.5 text-sm text-muted-foreground tabular-nums">
            {formatMoney(washUnitPrice(service, agreement, servicePriceOverrides))} / {unit}
          </p>
        ) : null}
      </div>
    </div>
  );

  return (
    <>
      <DialogHeader>
        <DialogTitle>
          {initial?.serviceId ? t('tasks.pickup.editService') : t('tasks.pickup.addService')}
        </DialogTitle>
        <DialogDescription>
          {t('tasks.pickup.stepOf', { step: steps.indexOf(step) + 1, total: steps.length })} ·{' '}
          {stepTitle}
        </DialogDescription>
      </DialogHeader>

      <DialogBody>
        {step === 'item' ? (
          <div className="grid grid-cols-3 gap-2">
            {tiles.map((x) => {
              const on = x.key === tileKey;
              return (
                <button
                  key={x.key}
                  type="button"
                  aria-pressed={on}
                  onClick={() => chooseTile(x)}
                  className={cn(
                    'flex min-w-0 flex-col items-center gap-1 rounded-lg border p-1.5 text-center transition-colors',
                    on ? 'border-primary bg-primary/5 ring-1 ring-primary' : 'border-border hover:bg-muted/50',
                  )}
                >
                  <ServiceArt flat name={x.name} kind={x.kind} size={44} />
                  <span className="w-full text-xs leading-tight text-foreground">{x.name}</span>
                </button>
              );
            })}
          </div>
        ) : null}

        {step === 'type' && tile ? (
          <div className="flex flex-col gap-4">
            {header}
            {tile.services.length > 1
              ? (['size', 'type'] as const).map((axis) => {
                  const options = axis === 'size' ? tile.sizes : tile.types;
                  if (!options.length) return null;
                  return (
                    <div key={axis} className="flex flex-col gap-1.5">
                      <Label className="text-xs">
                        {t(axis === 'size' ? 'tasks.pickup.pickSize' : 'tasks.pickup.pickType')}
                      </Label>
                      {/* Teng, katta tugmalar — 1-qadamdagi plitka uslubi (egasi: chiplar «noqulay va xunuk»). */}
                      <div className="grid grid-cols-3 gap-2">
                        {options.map((o) => {
                          const on = pick[axis] === o;
                          const off =
                            axis === 'type' && !!pick.size && !pickAvailable(tile, axis, o, pick);
                          return (
                            <button
                              key={o}
                              type="button"
                              aria-pressed={on}
                              disabled={off}
                              onClick={() => choose(axis, o)}
                              className={cn(
                                'flex min-h-11 items-center justify-center rounded-lg border px-2 py-1.5 text-center text-sm font-medium leading-tight transition-colors disabled:opacity-40',
                                on
                                  ? 'border-primary bg-primary/5 ring-1 ring-primary'
                                  : 'border-border hover:bg-muted/50',
                              )}
                            >
                              {o}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })
              : null}
            <div className="flex flex-col gap-1.5">
              <Label className="text-xs">{t('createOrder.fields.quantity')}</Label>
              <MoneyInput value={quantity} onChange={changeQuantity} className="w-full" />
            </div>
            {kg && !many ? (
              <div className="flex flex-col gap-1.5">
                <Label className="text-xs">{t('createOrder.fields.weight')}</Label>
                <MoneyInput
                  placeholder="—"
                  value={units[0]!.weight}
                  onChange={(v) => setUnit(0, { weight: v })}
                />
                <p className="text-xs text-muted-foreground">{t('tasks.pickup.optionalWeight')}</p>
              </div>
            ) : null}
            {sqm && !many ? (
              <div className="flex flex-col gap-1.5">
                <div className="grid grid-cols-2 gap-3">
                  <div className="flex flex-col gap-1.5">
                    <Label className="text-xs">{t('createOrder.fields.width')}</Label>
                    <MoneyInput
                      placeholder="—"
                      value={units[0]!.width}
                      onChange={(v) => setUnit(0, { width: v })}
                    />
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <Label className="text-xs">{t('createOrder.fields.length')}</Label>
                    <MoneyInput
                      placeholder="—"
                      value={units[0]!.length}
                      onChange={(v) => setUnit(0, { length: v })}
                    />
                  </div>
                </div>
                <p className="text-xs text-muted-foreground">{t('tasks.pickup.optionalMeasure')}</p>
              </div>
            ) : null}
          </div>
        ) : null}

        {step === 'extras' && service ? (
          <div className="flex flex-col gap-2">
            {header}
            {alwaysAddons(service).map((a) => (
              <div key={a.id} className="flex items-center gap-3 rounded-lg border bg-muted/40 p-3">
                <Checkbox checked disabled aria-label={a.name} />
                <span className="flex-1 text-sm font-medium">{a.name}</span>
                <span className="text-xs text-muted-foreground">{t('tasks.pickup.extraIncluded')}</span>
              </div>
            ))}
            {!many
              ? optionalAddons(service).map((a) => (
                  <label key={a.id} className="flex cursor-pointer items-center gap-3 rounded-lg border p-3">
                    <Checkbox
                      checked={worksOf(units[0]!).includes(a.id)}
                      onCheckedChange={(on) => toggleWork(0, a.id, on)}
                    />
                    <span className="flex-1 text-sm font-medium">{a.name}</span>
                    <span className="text-xs text-muted-foreground">
                      +{formatMoney(a.price)} / {unit}
                    </span>
                  </label>
                ))
              : null}
            {many && optionalAddons(service).length ? (
              <div className="flex flex-col gap-2 rounded-lg bg-muted/50 p-3">
                <p className="text-xs font-medium text-muted-foreground">
                  {t('tasks.pickup.extraAllItems')}
                </p>
                <div className="flex flex-wrap gap-x-4 gap-y-2">
                  {optionalAddons(service).map((a) => (
                    <label key={a.id} className="flex cursor-pointer items-center gap-2 text-sm">
                      <Checkbox
                        checked={units.slice(0, qty).every((u) => worksOf(u).includes(a.id))}
                        onCheckedChange={(on) => toggleAll(a.id, on)}
                      />
                      {a.name}
                    </label>
                  ))}
                </div>
              </div>
            ) : null}
            {many
              ? units.slice(0, qty).map((u, i) => (
                  <div key={i} className="flex flex-col gap-2.5 rounded-lg border p-3">
                    <p className="text-sm font-semibold">
                      {t('tasks.pickup.nthItem', {
                        n: i + 1,
                        name: (tile?.name ?? '').toLocaleLowerCase(),
                      })}
                    </p>
                    {sqm ? (
                      <div className="grid grid-cols-2 gap-2">
                        <div className="flex flex-col gap-1">
                          <Label className="text-xs">{t('createOrder.fields.width')}</Label>
                          <MoneyInput
                            placeholder="—"
                            value={u.width}
                            onChange={(v) => setUnit(i, { width: v })}
                          />
                        </div>
                        <div className="flex flex-col gap-1">
                          <Label className="text-xs">{t('createOrder.fields.length')}</Label>
                          <MoneyInput
                            placeholder="—"
                            value={u.length}
                            onChange={(v) => setUnit(i, { length: v })}
                          />
                        </div>
                      </div>
                    ) : null}
                    {kg ? (
                      <div className="flex flex-col gap-1">
                        <Label className="text-xs">{t('createOrder.fields.weight')}</Label>
                        <MoneyInput
                          placeholder="—"
                          value={u.weight}
                          onChange={(v) => setUnit(i, { weight: v })}
                        />
                      </div>
                    ) : null}
                    {optionalAddons(service).length ? (
                      <div className="flex flex-wrap gap-x-4 gap-y-2">
                        {optionalAddons(service).map((a) => (
                          <label key={a.id} className="flex cursor-pointer items-center gap-2 text-sm">
                            <Checkbox
                              checked={worksOf(u).includes(a.id)}
                              onCheckedChange={(on) => toggleWork(i, a.id, on)}
                            />
                            {a.name}
                          </label>
                        ))}
                      </div>
                    ) : null}
                  </div>
                ))
              : null}
            {many ? (
              <p className="text-xs text-muted-foreground">
                {[
                  optionalAddons(service)
                    .map((a) => `${a.name} +${formatMoney(a.price)} / ${unit}`)
                    .join(', '),
                  sqm ? t('tasks.pickup.optionalMeasure') : '',
                  kg ? t('tasks.pickup.optionalWeight') : '',
                ]
                  .filter(Boolean)
                  .join('. ')}
              </p>
            ) : null}
          </div>
        ) : null}
      </DialogBody>

      <DialogFooter>
        <div className="flex w-full gap-2">
          {step === 'item' ? (
            <Button variant="outline" className="flex-1" onClick={onCancel}>
              {t('common.actions.cancel')}
            </Button>
          ) : (
            <>
              <Button variant="outline" onClick={back}>
                <ChevronLeft />
                {t('common.actions.back')}
              </Button>
              <Button
                className="flex-1"
                disabled={!service}
                onClick={() => (isLast ? submit() : setStep('extras'))}
              >
                {isLast
                  ? initial?.serviceId
                    ? t('common.actions.save')
                    : t('common.actions.add')
                  : t('tasks.pickup.next')}
              </Button>
            </>
          )}
        </div>
      </DialogFooter>
    </>
  );
}
