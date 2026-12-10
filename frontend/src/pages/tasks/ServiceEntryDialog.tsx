import { useMemo, useState } from 'react';
import { ChevronLeft } from 'lucide-react';
import type { OrderFormService } from '@/modules/orders/types/order.types';
import type { OrderServiceAddon } from '@/modules/services/utils/service-addons';
import { ServiceArt } from '@/components/illustrations/ServiceArt';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { MoneyInput } from '@/components/ui/money-input';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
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
import { createPickupLine, type PickupLine } from './pickup-lines';
import {
  groupServiceTiles,
  pickAvailable,
  pickOfService,
  serviceForPick,
  serviceTitle,
  tileOfService,
  type ServiceTile,
  type TilePick,
} from './service-tiles';
import {
  agreedLineAddons,
  alwaysAddons,
  optionalAddons,
  resizeLineAddons,
  type LineAddon,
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
  initial,
  onSubmit,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  services: OrderFormService[];
  /** Operator kelishgan ishlar — yangi qatorda oldindan belgilanadi. */
  agreement?: OrderServiceAddon[] | null;
  /** Tahrir qilinayotgan qator; bo'lmasa — yangi. */
  initial?: PickupLine | null;
  onSubmit: (line: PickupLine) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        {open ? (
          <EntrySteps
            key={initial?.id ?? 'new'}
            services={services}
            agreement={agreement}
            initial={initial}
            onCancel={() => onOpenChange(false)}
            onSubmit={(line) => {
              onSubmit(line);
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
  initial,
  onCancel,
  onSubmit,
}: {
  services: OrderFormService[];
  agreement?: OrderServiceAddon[] | null;
  initial?: PickupLine | null;
  onCancel: () => void;
  onSubmit: (line: PickupLine) => void;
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
  const [width, setWidth] = useState(initial?.width ?? '');
  const [length, setLength] = useState(initial?.length ?? '');
  const [addons, setAddons] = useState<LineAddon[] | undefined>(initial?.addons);

  const tile = tiles.find((x) => x.key === tileKey);
  const service = tile ? serviceForPick(tile, pick) : undefined;
  const qty = Math.max(1, Math.floor(Number(quantity) || 1));
  const withAddons = (x: OrderFormService) => (x.addons?.length ?? 0) > 0;
  const hasExtras = !!service && withAddons(service);
  // Qadamlar soni tanlovdan oldin ham to'g'ri: buyum hali tanlanmagan bo'lsa
  // — katalogda ishi bor xizmat bormi, buyum tanlangan bo'lsa — uning turlarida.
  const extrasAhead = service
    ? hasExtras
    : (tile?.services ?? services).some(withAddons);
  const steps: Step[] = extrasAhead ? ['item', 'type', 'extras'] : ['item', 'type'];
  const stepTitle = {
    item: t('tasks.pickup.pickItem'),
    type: t('tasks.pickup.pickType'),
    extras: t('tasks.pickup.stepExtras'),
  }[step];
  // Ishlar: tanlangan xizmatga moslangan, yo'q bo'lsa — kelishuvdan.
  const lineAddons =
    service && addons && optionalAddons(service).every((a) => addons.some((x) => x.addonId === a.id))
      ? addons
      : service
        ? agreedLineAddons(service, qty, agreement)
        : [];

  const chooseTile = (next: ServiceTile) => {
    if (next.key !== tileKey) {
      setTileKey(next.key);
      setPick(EMPTY);
      setAddons(undefined);
    }
    setStep('type');
  };

  const choose = (axis: keyof TilePick, v: string) => {
    if (!tile) return;
    const next = { ...pick, [axis]: v };
    const other = axis === 'size' ? 'type' : 'size';
    if (next[other] && !pickAvailable(tile, other, next[other], next)) next[other] = '';
    setPick(next);
    setAddons(undefined);
  };

  const changeQuantity = (v: string) => {
    const to = Math.max(1, Math.floor(Number(v) || 1));
    setAddons(resizeLineAddons(lineAddons, qty, to));
    setQuantity(v);
  };

  const setCount = (addonId: string, count: number) =>
    setAddons(lineAddons.map((a) => (a.addonId === addonId ? { ...a, count } : a)));

  const submit = () => {
    if (!service) return;
    onSubmit({
      ...(initial ?? createPickupLine()),
      serviceId: service.id,
      quantity: String(qty),
      width: service.unitType === 'sq_meter' ? width : '',
      length: service.unitType === 'sq_meter' ? length : '',
      // Ish berilmasa (ishsiz xizmat) — kelishuvga ergashadi.
      addons: hasExtras ? lineAddons : undefined,
    });
  };

  const back = () => setStep(steps[steps.indexOf(step) - 1] ?? 'item');
  const isLast = steps.indexOf(step) === steps.length - 1;
  const unit = service ? serviceUnits[service.unitType] : '';

  const header = (
    <div className="mb-3 flex items-center gap-3">
      <ServiceArt flat name={tile?.name ?? ''} kind={tile?.kind} size={40} />
      <div className="min-w-0">
        <p className="text-base font-semibold break-words">
          {service ? serviceTitle(service) : tile?.name}
        </p>
        {step === 'extras' ? (
          <p className="text-xs text-muted-foreground">
            {t('tasks.pickup.lineCount', { count: qty })}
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
                      <div className="flex flex-wrap gap-2">
                        {options.map((o) => (
                          <Button
                            key={o}
                            type="button"
                            size="sm"
                            variant={pick[axis] === o ? 'default' : 'outline'}
                            aria-pressed={pick[axis] === o}
                            disabled={axis === 'type' && !!pick.size && !pickAvailable(tile, axis, o, pick)}
                            onClick={() => choose(axis, o)}
                          >
                            {o}
                          </Button>
                        ))}
                      </div>
                    </div>
                  );
                })
              : null}
            <div className="flex flex-col gap-1.5">
              <Label className="text-xs">{t('createOrder.fields.quantity')}</Label>
              <MoneyInput value={quantity} onChange={changeQuantity} className="w-full" />
              {service?.unitType === 'kg' ? (
                <p className="text-xs text-muted-foreground">{t('tasks.pickup.kgWeighedLater')}</p>
              ) : null}
            </div>
            {service?.unitType === 'sq_meter' ? (
              <div className="flex flex-col gap-1.5">
                <p className="text-xs text-muted-foreground">{t('tasks.pickup.optionalMeasure')}</p>
                <div className="grid grid-cols-2 gap-3">
                  <div className="flex flex-col gap-1.5">
                    <Label className="text-xs">{t('createOrder.fields.width')}</Label>
                    <MoneyInput placeholder="—" value={width} onChange={setWidth} />
                  </div>
                  <div className="flex flex-col gap-1.5">
                    <Label className="text-xs">{t('createOrder.fields.length')}</Label>
                    <MoneyInput placeholder="—" value={length} onChange={setLength} />
                  </div>
                </div>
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
            {optionalAddons(service).map((a) => {
              const count = lineAddons.find((x) => x.addonId === a.id)?.count ?? 0;
              const note = `+${formatMoney(a.price)} / ${unit}`;
              if (qty === 1) {
                return (
                  <label key={a.id} className="flex cursor-pointer items-center gap-3 rounded-lg border p-3">
                    <Checkbox checked={count > 0} onCheckedChange={(on) => setCount(a.id, on ? 1 : 0)} />
                    <span className="flex-1 text-sm font-medium">{a.name}</span>
                    <span className="text-xs text-muted-foreground">{note}</span>
                  </label>
                );
              }
              const value = count <= 0 ? '0' : count >= qty ? 'all' : 'some';
              return (
                <div key={a.id} className="flex flex-col gap-2 rounded-lg border p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-medium">{a.name}</span>
                    <span className="text-xs text-muted-foreground">{note}</span>
                  </div>
                  <Tabs
                    value={value}
                    onValueChange={(v) => setCount(a.id, v === '0' ? 0 : v === 'all' ? qty : Math.max(1, Math.min(count || 1, qty - 1)))}
                  >
                    <TabsList className="w-full">
                      <TabsTrigger value="0" className="flex-1">{t('tasks.pickup.extraNone')}</TabsTrigger>
                      <TabsTrigger value="some" className="flex-1">
                        {qty === 2 ? t('tasks.pickup.extraCount', { count: 1 }) : t('tasks.pickup.extraSome')}
                      </TabsTrigger>
                      <TabsTrigger value="all" className="flex-1">{t('tasks.pickup.extraAll')}</TabsTrigger>
                    </TabsList>
                  </Tabs>
                  {/* 3 va undan ko'p buyumda «qismi» — nechtasiga, son bilan. */}
                  {value === 'some' && qty > 2 ? (
                    <div className="flex items-center gap-2">
                      <Label className="text-xs">{t('tasks.pickup.extraHowMany')}</Label>
                      <MoneyInput
                        value={String(count)}
                        onChange={(v) => setCount(a.id, Math.max(1, Math.min(qty - 1, Math.floor(Number(v) || 1))))}
                        className="w-20"
                      />
                    </div>
                  ) : null}
                </div>
              );
            })}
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
