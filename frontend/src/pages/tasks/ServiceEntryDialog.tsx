import { useMemo, useState, type ReactNode } from 'react';
import { Camera, ChevronLeft, ChevronRight, Trash2 } from 'lucide-react';
import type { OrderFormService } from '@/modules/orders/types/order.types';
import type { OrderServiceAddon } from '@/modules/services/utils/service-addons';
import { ServiceArt } from '@/components/illustrations/ServiceArt';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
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
  focusDialogItself,
} from '@/components/ui/dialog';
import { InfoCallout } from '@/components/common';
import { useTranslation } from '@/i18n';
import { useLabels } from '@/i18n/useLabels';
import { cn, formatMeasureValue, formatMoney, formatNumber } from '@/lib/utils';
import { formatShortId } from '@/modules/orders/utils/short-id';
import type { PickupLine } from './pickup-lines';
import {
  groupServiceTiles,
  pickAvailable,
  pickOfService,
  serviceForPick,
  serviceNameParts,
  tileOfService,
  type ServiceTile,
  type TilePick,
} from './service-tiles';
import {
  agreedWorkIds,
  agreementGap,
  alwaysAddons,
  emptyUnit,
  entryCost,
  linesFromUnits,
  optionalAddons,
  pickPrice,
  unitsFromLine,
  type EntryUnit,
} from './service-entry';

const EMPTY: TilePick = { size: '', type: '' };
const MAX_ITEMS = 50;

export type EntryItemInfo = {
  shortId: string;
  /** «2 ta rasm» — bo'lmasa taklif matni chiqadi. */
  defect?: string | null;
  onDefect: () => void;
  /** Yagona buyum o'chirilmaydi: server bo'sh ro'yxatni qabul qilmaydi. */
  onDelete?: () => void;
};

type EntryProps = {
  services: OrderFormService[];
  /** Operator kelishgan ishlar — yangi qatorda oldindan belgilanadi. */
  agreement?: OrderServiceAddon[] | null;
  /** Kelishilgan narxlar — hisob-kitob uchun. */
  servicePriceOverrides?: { serviceId: string; unitPrice: string }[] | null;
  /** Tahrir qilinayotgan qator; bo'lmasa — yangi. */
  initial?: PickupLine | null;
  /** Saqlangan buyum: raqami, nuqsoni, o'chirish. */
  item?: EntryItemInfo | null;
  saving?: boolean;
  /**
   * Yangi buyum nima — sarlavha va «Yangi buyum» o'rnida (sexda «Ortiqcha
   * buyum»). Berilmasa — haydovchi matni.
   */
  heading?: string;
  /** Hisobdan keyin — masalan sexdagi izoh maydoni. */
  extra?: ReactNode;
  /** Tugmalar ostidagi bir qator («Haydovchi va rahbarga xabar ketadi»). */
  footnote?: string;
  /** Bir yoki bir nechta qator: o'lchami/ishi har xil buyumlar alohida. */
  onSubmit: (lines: PickupLine[]) => void;
};

/**
 * Buyum oynasi: hamma ma'lumot BITTA ekranda — turi, o'lchami, ishlari, nuqsoni
 * va hisob-kitob (egasi 2026-12-11, mockup
 * `docs/mockups/2026-12-11-buyum-oynasi-va-yorliq.png`). Yangi buyumda oldin
 * plitka (qaysi buyum). Rad etilgan: 3 qadam («juda ham qiyin») — bitta ishni
 * belgilash uchun ikki marta «Keyingi» bosilardi.
 */
export function ServiceEntryDialog({
  open,
  onOpenChange,
  ...props
}: EntryProps & { open: boolean; onOpenChange: (open: boolean) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      {/* Balandlik va o'rin o'zgarmaydi: plitkadan formaga o'tganda oyna
          sakrardi (egasi, 2026-12-10: «qimirlab ketyabdi»). */}
      <DialogContent
        onOpenAutoFocus={focusDialogItself}
        className="top-[max(1rem,calc(50dvh-23rem))] h-[min(46rem,calc(100dvh-2rem))] translate-y-0 data-[state=closed]:zoom-out-100 data-[state=open]:zoom-in-100 sm:max-w-md"
      >
        {open ? (
          <EntryForm
            key={props.initial?.id ?? 'new'}
            {...props}
            onCancel={() => onOpenChange(false)}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function EntryForm({
  services,
  agreement,
  servicePriceOverrides,
  initial,
  item,
  saving,
  heading,
  extra,
  footnote,
  onCancel,
  onSubmit,
}: EntryProps & { onCancel: () => void }) {
  const { t } = useTranslation();
  const tiles = useMemo(() => groupServiceTiles(services), [services]);
  const initialService = services.find((s) => s.id === initial?.serviceId);

  const [choosing, setChoosing] = useState(!initialService);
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
  const shown = units.slice(0, qty);
  const many = qty > 1;
  // Bir nechta buyum odatda BIR XIL: o'lcham va ishlar bir marta yoziladi
  // (egasi, 2026-12-11: «hammasini alohida kiritib chiqamanmi»). Har xil bo'lsa
  // — kalit bilan har biri o'z kartasida.
  const [apart, setApart] = useState(false);
  const canDiffer =
    !!service && (service.unitType !== 'piece' || optionalAddons(service).length > 0);
  const each = many && apart && canDiffer;

  const worksOf = (u: EntryUnit) =>
    u.works ?? (service ? agreedWorkIds(service, agreement) : []);
  const setUnit = (i: number, patch: Partial<EntryUnit>) =>
    setUnits((all) => all.map((u, j) => (j === i ? { ...u, ...patch } : u)));
  const toggleWork = (i: number, id: string, on: boolean) => {
    const works = worksOf(units[i]!).filter((w) => w !== id);
    setUnit(i, { works: on ? [...works, id] : works });
  };
  const toggleAll = (id: string, on: boolean) =>
    setUnits((all) =>
      all.map((u) => {
        const works = worksOf(u).filter((w) => w !== id);
        return { ...u, works: on ? [...works, id] : works };
      }),
    );
  const setAll = (patch: Partial<EntryUnit>) =>
    setUnits((all) => all.map((u) => ({ ...u, ...patch })));
  // O'chirilsa hammasi birinchisiniki bo'ladi — ekranda faqat u qoladi.
  const changeApart = (on: boolean) => {
    if (!on) setAll(units[0]!);
    setApart(on);
  };
  // Boshqa tur — boshqa ishlar; o'lcham va vazn joyida qoladi.
  const resetWorks = () =>
    setUnits((all) => all.map((u) => ({ ...u, works: undefined })));

  const chooseTile = (next: ServiceTile) => {
    if (next.key !== tileKey) {
      setTileKey(next.key);
      setPick(EMPTY);
      resetWorks();
    }
    setChoosing(false);
  };

  const choose = (axis: keyof TilePick, v: string) => {
    if (!tile || pick[axis] === v) return;
    const next = { ...pick, [axis]: v };
    const other = axis === 'size' ? 'type' : 'size';
    if (next[other] && !pickAvailable(tile, other, next[other], next)) next[other] = '';
    const nextService = serviceForPick(tile, next);
    setPick(next);
    // Ishlar nomi bo'yicha o'tadi: «Oddiy» da belgilangan «Yig'ib olish»
    // «Qalin» ga almashganda jimgina yo'qolmasin.
    setUnits((all) =>
      all.map((u) => {
        if (!u.works || !service || !nextService) return { ...u, works: undefined };
        const names = optionalAddons(service)
          .filter((a) => u.works!.includes(a.id))
          .map((a) => a.name);
        return {
          ...u,
          works: optionalAddons(nextService)
            .filter((a) => names.includes(a.name))
            .map((a) => a.id),
        };
      }),
    );
  };

  // Bir xil bo'lsa yangisi birinchisidan ko'chadi, har xilda — bo'sh o'lcham va
  // kelishuv ishlari bilan; kamaysa — oxirgilari ketadi.
  const changeQuantity = (v: string) => {
    const to = Math.min(MAX_ITEMS, Math.max(1, Math.floor(Number(v) || 1)));
    setUnits((all) =>
      to <= all.length
        ? all.slice(0, to)
        : [
            ...all,
            ...Array.from({ length: to - all.length }, () => (apart ? emptyUnit() : { ...all[0]! })),
          ],
    );
    setQuantity(Number(v) > MAX_ITEMS ? String(MAX_ITEMS) : v);
  };

  const gap = service ? agreementGap(service, services, agreement, servicePriceOverrides) : null;
  const typeName = (s: OrderFormService) => {
    const { item: name, variants } = serviceNameParts(s);
    return variants.length ? `${name} (${variants.join(', ')})` : name;
  };

  const title =
    choosing || !tile
      ? item
        ? t('tasks.pickup.changeItem')
        : (heading ?? t('tasks.pickup.addService'))
      : tile.name;

  return (
    <>
      <DialogHeader>
        <div className="flex items-center gap-3">
          {!choosing && tile ? (
            <ServiceArt flat name={tile.name} kind={tile.kind} size={40} />
          ) : null}
          <div className="min-w-0 flex-1 text-left">
            <DialogTitle>{title}</DialogTitle>
            {/* «Almashtirish» raqam yonida yozuv: ✕ yonidagi tugma u bilan
                bosh-boshdoq turardi (egasi, 2026-12-11). */}
            <div className="mt-1.5 flex items-center gap-2 text-sm leading-5">
              <DialogDescription className={cn(item && !choosing && 'font-mono font-semibold text-primary')}>
                {choosing
                  ? t('tasks.pickup.pickItem')
                  : item
                    ? formatShortId(item.shortId)
                    : (heading ?? t('tasks.pickup.newItem'))}
              </DialogDescription>
              {item && !choosing ? (
                <button
                  type="button"
                  className="rounded text-muted-foreground underline decoration-foreground/25 underline-offset-4 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40"
                  onClick={() => setChoosing(true)}
                >
                  {t('tasks.pickup.changeItem')}
                </button>
              ) : null}
            </div>
          </div>
        </div>
      </DialogHeader>

      <DialogBody>
        {choosing || !tile ? (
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
        ) : (
          <div className="flex flex-col gap-4">
            <VariantPicker
              tile={tile}
              pick={pick}
              onChoose={choose}
              priceOf={(axis, value) =>
                pickPrice(tile, pick, axis, value, agreement, servicePriceOverrides)
              }
            />

            {/* Saqlangan buyum — doim bitta: soni yangi qo'shishda so'raladi. */}
            {!item ? (
              <Field label={t('createOrder.fields.quantity')}>
                <MoneyInput value={quantity} onChange={changeQuantity} />
              </Field>
            ) : null}

            {service && many && canDiffer ? (
              <label className="flex cursor-pointer items-center justify-between gap-4 rounded-lg border p-3">
                <span className="min-w-0">
                  <span className="block text-sm font-medium">{t('tasks.pickup.eachApart')}</span>
                  <span className="block text-xs text-muted-foreground">
                    {t(each ? 'tasks.pickup.eachApartOn' : 'tasks.pickup.eachApartOff', { count: qty })}
                  </span>
                </span>
                <Switch checked={each} onCheckedChange={changeApart} />
              </label>
            ) : null}

            {service && !each ? (
              <>
                <MeasureFields
                  service={service}
                  unit={units[0]!}
                  onChange={setAll}
                  hint
                  one={many}
                />
                {service.addons?.length ? (
                  <div className="flex flex-col gap-2">
                    <p className="text-xs font-medium">{t('tasks.pickup.stepExtras')}</p>
                    <AlwaysWorks service={service} />
                    {optionalAddons(service).map((a) => (
                      <WorkRow
                        key={a.id}
                        name={a.name}
                        price={<UnitPrice service={service} price={a.price} per={a.per} plus />}
                        checked={worksOf(units[0]!).includes(a.id)}
                        onChange={(on) => toggleAll(a.id, on)}
                      />
                    ))}
                  </div>
                ) : null}
              </>
            ) : null}

            {service && each ? (
              <div className="flex flex-col gap-2">
                <AlwaysWorks service={service} />
                {optionalAddons(service).length ? (
                  <div className="flex flex-col gap-2 rounded-lg bg-muted/50 p-3">
                    <p className="text-xs font-medium text-muted-foreground">
                      {t('tasks.pickup.extraAllItems')}
                    </p>
                    <WorkChecks
                      service={service}
                      checked={(id) => shown.every((u) => worksOf(u).includes(id))}
                      onChange={toggleAll}
                    />
                  </div>
                ) : null}
                {shown.map((u, i) => (
                  <div key={i} className="flex flex-col gap-2.5 rounded-lg border p-3">
                    <p className="text-sm font-semibold">
                      {t('tasks.pickup.nthItem', {
                        n: i + 1,
                        name: tile.name.toLocaleLowerCase(),
                      })}
                    </p>
                    <MeasureFields
                      service={service}
                      unit={u}
                      onChange={(patch) => setUnit(i, patch)}
                    />
                    <WorkChecks
                      service={service}
                      checked={(id) => worksOf(u).includes(id)}
                      onChange={(id, on) => toggleWork(i, id, on)}
                    />
                  </div>
                ))}
              </div>
            ) : null}

            {item ? (
              <button
                type="button"
                onClick={item.onDefect}
                className="flex items-center gap-3 rounded-lg border p-3 text-left text-sm transition-colors hover:bg-muted/50"
              >
                <Camera className="size-4 shrink-0 text-muted-foreground" />
                <span className="flex-1 font-medium">{t('tasks.pickup.defect')}</span>
                <span className={cn('text-xs', item.defect ? 'text-amber-700 dark:text-amber-400' : 'text-muted-foreground')}>
                  {item.defect ?? t('tasks.pickup.defectAdd')}
                </span>
                <ChevronRight className="size-4 shrink-0 text-muted-foreground" />
              </button>
            ) : null}

            {gap ? (
              <InfoCallout tone="warning">
                {gap.works.length ? (
                  <p>
                    {t('tasks.pickup.gapWorks', {
                      works: gap.works.map((w) => w.name).join(', '),
                      type: typeName(gap.works[0]!.from),
                    })}
                  </p>
                ) : null}
                {gap.price ? (
                  <p>
                    {t('tasks.pickup.gapPrice', {
                      price: formatMoney(gap.price.value),
                      type: typeName(gap.price.from),
                    })}
                  </p>
                ) : null}
              </InfoCallout>
            ) : null}

            {service ? (
              <CostSummary
                service={service}
                cost={entryCost(shown, service, agreement, servicePriceOverrides)}
                single={!many}
              />
            ) : null}
            {service ? extra : null}
          </div>
        )}
      </DialogBody>

      <DialogFooter className="flex-col sm:flex-col">
        <div className="flex w-full gap-2">
          {choosing || !tile ? (
            <Button
              variant="outline"
              className="flex-1"
              onClick={() => (tile && item ? setChoosing(false) : onCancel())}
            >
              {t(tile && item ? 'common.actions.back' : 'common.actions.cancel')}
            </Button>
          ) : (
            <>
              {item ? (
                item.onDelete ? (
                  <Button
                    variant="outline"
                    className="text-destructive hover:text-destructive"
                    disabled={saving}
                    onClick={item.onDelete}
                  >
                    <Trash2 />
                    {t('common.actions.delete')}
                  </Button>
                ) : null
              ) : (
                <Button variant="outline" disabled={saving} onClick={() => setChoosing(true)}>
                  <ChevronLeft />
                  {t('common.actions.back')}
                </Button>
              )}
              <Button
                className="flex-1"
                disabled={!service || saving}
                onClick={() => service && onSubmit(linesFromUnits(shown, service, agreement, initial))}
              >
                {t(item ? 'common.actions.save' : 'common.actions.add')}
              </Button>
            </>
          )}
        </div>
        {footnote && service && !choosing ? (
          <p className="text-center text-xs text-muted-foreground">{footnote}</p>
        ) : null}
      </DialogFooter>
    </>
  );
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <Label className="text-xs">{label}</Label>
      {children}
    </div>
  );
}

/** Teng, katta tugmalar (egasi: chiplar «noqulay va xunuk»). */
function VariantPicker({
  tile,
  pick,
  onChoose,
  priceOf,
}: {
  tile: ServiceTile;
  pick: TilePick;
  onChoose: (axis: keyof TilePick, value: string) => void;
  /** Shu tugma bosilsa chiqadigan narx; aniq bo'lmasa `null` — yozilmaydi. */
  priceOf: (axis: keyof TilePick, value: string) => number | null;
}) {
  const { t } = useTranslation();
  const { serviceUnits } = useLabels();
  const unit = tile.services[0]?.unitType;
  if (tile.services.length <= 1) return null;
  return (['size', 'type'] as const).map((axis) => {
    const options = axis === 'size' ? tile.sizes : tile.types;
    if (!options.length) return null;
    return (
      <Field
        key={axis}
        label={t(axis === 'size' ? 'tasks.pickup.pickSize' : 'tasks.pickup.pickType')}
      >
        <div className="grid grid-cols-3 gap-2">
          {options.map((o) => {
            const on = pick[axis] === o;
            const disabled = axis === 'type' && !!pick.size && !pickAvailable(tile, axis, o, pick);
            const price = disabled ? null : priceOf(axis, o);
            return (
              <button
                key={o}
                type="button"
                aria-pressed={on}
                disabled={disabled}
                onClick={() => onChoose(axis, o)}
                className={cn(
                  'flex min-h-11 flex-col items-center justify-center rounded-lg border px-2 py-1.5 text-center text-sm font-medium leading-tight transition-colors disabled:opacity-40',
                  on ? 'border-primary bg-primary/5 ring-1 ring-primary' : 'border-border hover:bg-muted/50',
                )}
              >
                {o}
                {/* Kichik va kulrang: e'tibor nomda qolsin (egasi, 2026-12-12). */}
                {price != null ? (
                  <span className="mt-0.5 text-xs font-normal text-muted-foreground tabular-nums">
                    {formatNumber(price)}
                    {unit && unit !== 'piece' ? ` / ${serviceUnits[unit]}` : ''}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
      </Field>
    );
  });
}

function MeasureFields({
  service,
  unit,
  onChange,
  hint = false,
  one = false,
}: {
  service: OrderFormService;
  unit: EntryUnit;
  onChange: (patch: Partial<EntryUnit>) => void;
  hint?: boolean;
  /** Bir nechta bir xil buyum: vazn hammasiniki emas, BITTASINIKI ekani aytiladi. */
  one?: boolean;
}) {
  const { t } = useTranslation();
  if (service.unitType === 'piece') return null;
  const kg = service.unitType === 'kg';
  const fields = kg ? (['weight'] as const) : (['width', 'length'] as const);
  return (
    <div className="flex flex-col gap-1.5">
      <div className={cn('grid gap-3', !kg && 'grid-cols-2')}>
        {fields.map((f) => (
          <Field
            key={f}
            label={t(one && f === 'weight' ? 'tasks.pickup.weightOfOne' : `createOrder.fields.${f}`)}
          >
            <MoneyInput placeholder="—" value={unit[f]} onChange={(v) => onChange({ [f]: v })} />
          </Field>
        ))}
      </div>
      {hint ? (
        <p className="text-xs text-muted-foreground">
          {t(kg ? 'tasks.pickup.optionalWeight' : 'tasks.pickup.optionalMeasure')}
        </p>
      ) : null}
    </div>
  );
}

function UnitPrice({
  service,
  price,
  per,
  plus,
}: {
  service: OrderFormService;
  price: number;
  per?: 'piece';
  plus?: boolean;
}) {
  const { serviceUnits } = useLabels();
  return (
    <>
      {plus ? '+' : ''}
      {formatMoney(price)} / {serviceUnits[per ?? service.unitType]}
    </>
  );
}

function WorkRow({
  name,
  price,
  checked,
  onChange,
}: {
  name: string;
  price: ReactNode;
  checked: boolean;
  onChange: (on: boolean) => void;
}) {
  return (
    <label className="flex cursor-pointer items-center gap-3 rounded-lg border p-3">
      <Checkbox checked={checked} onCheckedChange={(on) => onChange(on)} />
      <span className="flex-1 text-sm font-medium">{name}</span>
      <span className="text-xs text-muted-foreground tabular-nums">{price}</span>
    </label>
  );
}

/** Yozuv, katakcha emas: o'chirib bo'lmaydigan belgi buzilgandek ko'rinardi. */
function AlwaysWorks({ service }: { service: OrderFormService }) {
  const { t } = useTranslation();
  const names = alwaysAddons(service).map((a) => a.name);
  if (!names.length) return null;
  return (
    <p className="text-sm text-muted-foreground">
      {t('tasks.pickup.extraIncluded', { names: names.join(', ') })}
    </p>
  );
}

function WorkChecks({
  service,
  checked,
  onChange,
}: {
  service: OrderFormService;
  checked: (id: string) => boolean;
  onChange: (id: string, on: boolean) => void;
}) {
  const works = optionalAddons(service);
  if (!works.length) return null;
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-2">
      {works.map((a) => (
        <label key={a.id} className="flex cursor-pointer items-center gap-2 text-sm">
          <Checkbox checked={checked(a.id)} onCheckedChange={(on) => onChange(a.id, on)} />
          {a.name}
        </label>
      ))}
    </div>
  );
}

function CostSummary({
  service,
  cost,
  single,
}: {
  service: OrderFormService;
  cost: ReturnType<typeof entryCost>;
  single: boolean;
}) {
  const { t } = useTranslation();
  const { serviceUnits } = useLabels();
  const unit = serviceUnits[service.unitType];
  return (
    <div className="flex flex-col gap-1 rounded-lg bg-muted/50 p-3 text-xs text-muted-foreground tabular-nums">
      {cost.rows.map((r) => (
        <div key={r.work ?? ''} className="flex justify-between gap-3">
          <span>{r.work ?? t('tasks.pickup.costWash')}</span>
          <span className="text-right">
            {formatMeasureValue(r.measure)} {r.per ? serviceUnits[r.per] : unit} × {formatNumber(r.price)} = {formatNumber(r.amount)}
          </span>
        </div>
      ))}
      <div
        className={cn(
          'flex justify-between gap-3 text-sm font-semibold text-foreground',
          cost.rows.length && 'mt-1 border-t pt-2',
        )}
      >
        <span>{t(single ? 'tasks.pickup.costItem' : 'tasks.pickup.costAll')}</span>
        <span className="text-right">
          {cost.rows.length ? (
            formatMoney(cost.total)
          ) : cost.unitPrice != null ? (
            <>
              <UnitPrice service={service} price={cost.unitPrice} />
              {cost.piecePrice ? ` + ${formatMoney(cost.piecePrice)}` : null}
            </>
          ) : (
            '—'
          )}
        </span>
      </div>
      {cost.pending ? (
        <p className="first-letter:uppercase">
          {single
            ? t(service.unitType === 'kg' ? 'tasks.pickup.lineWeighed' : 'tasks.pickup.lineMeasured')
            : t(service.unitType === 'kg' ? 'tasks.pickup.costPendingWeight' : 'tasks.pickup.costPendingSize', {
                count: cost.pending,
              })}
        </p>
      ) : null}
    </div>
  );
}
