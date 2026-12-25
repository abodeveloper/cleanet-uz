import { useState } from 'react';
import { ArrowLeft, Plus, X } from 'lucide-react';
import { InfoCallout, LoadingState } from '@/components/common';
import { ExtraPricesFields } from '@/components/services/ExtraPricesFields';
import { PriceGridFields } from '@/components/services/PriceGridFields';
import { ScopePicker, type Scope } from '@/components/services/ScopePicker';
import { TemplateRatesFields } from '@/components/services/TemplateRatesFields';
import { ServiceArt } from '@/components/illustrations/ServiceArt';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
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
import { MoneyInput } from '@/components/ui/money-input';
import { useTranslation } from '@/i18n';
import { useLabels } from '@/i18n/useLabels';
import { formatNumber, toNumberValue } from '@/lib/number-format';
import { cn } from '@/lib/utils';
import {
  buildGrid,
  existingVariants,
  extraPriceKeys,
  gridPairs,
  gridProblem,
  groupTemplates,
  NO_RATES,
  pricedCells,
  ratedPairs,
  rateInput,
  rowProblem,
  setCells,
  syncRows,
  toggleCategory,
  useCreateFromTemplates,
  useServiceTemplates,
  type PriceGrid,
  type ServiceCategory,
  type TemplateCategory,
  type TemplateRates,
  type TemplateRow,
  type TemplateServiceInput,
  type ExtraPriceKey,
} from '@/modules/services';

/**
 * Tayyor kategoriyalar — ikki qadam: belgilash, so'ng turlar va narxlar.
 * Shablon — BOSHLANISH, qolip emas: ikkinchi qadamda tur nomi o'zgartiriladi,
 * olib tashlanadi yoki o'ziniki qo'shiladi (egasi, 2026-12-08). Ishchi haqi
 * hammasiga bir xil yoki har turiga alohida. Narx va qayerda yuvilishi — korxonaniki: shablon
 * narx aytmaydi, joyni esa faqat oldindan belgilab turadi.
 */
export function ServiceTemplatesDialog({
  open,
  onOpenChange,
  existing,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Korxonadagi kategoriyalar — tur takrorlanmasin. */
  existing: ServiceCategory[];
}) {
  const { t } = useTranslation();
  const { data: templates, isLoading } = useServiceTemplates(open);
  const create = useCreateFromTemplates();
  const [step, setStep] = useState<'pick' | 'price'>('pick');
  const [picked, setPicked] = useState<string[]>([]);
  const [rows, setRows] = useState<TemplateRow[]>([]);
  const [grids, setGrids] = useState<Record<string, PriceGrid>>({});
  const [scopes, setScopes] = useState<Record<string, Scope>>({});
  const [rates, setRates] = useState<Record<string, TemplateRates>>({});
  /** Xatolar faqat «Qo'shish» bosilgach — bo'sh forma qip-qizil ochilmasin. */
  const [checked, setChecked] = useState(false);

  const close = (next: boolean) => {
    onOpenChange(next);
    if (!next) {
      setStep('pick');
      setPicked([]);
      setRows([]);
      setGrids({});
      setScopes({});
      setRates({});
      setChecked(false);
    }
  };
  const categories = groupTemplates(templates ?? []);
  const chosen = categories
    .map((c) => ({
      category: { ...c, scope: scopes[c.key] ?? c.scope },
      rows: rows.filter((r) => r.category === c.key),
      taken: existingVariants(existing, c.name),
    }))
    .filter((c) => c.rows.length > 0 || (c.category.grid && grids[c.category.key] && picked.includes(c.category.types[0].key)));
  const gridOf = (c: TemplateCategory) => (c.grid ? grids[c.key] : undefined);
  const total = rows.length + chosen.reduce((sum, { category }) => sum + (gridOf(category) ? pricedCells(grids[category.key]).length : 0), 0);
  const invalid = chosen.some((c) =>
    gridOf(c.category)
      ? gridProblem(grids[c.category.key])
      : c.rows.some((r) => rowProblem(r, c.rows, c.taken) || !(toNumberValue(r.price) ?? 0)),
  );

  const patch = (id: string, p: Partial<TemplateRow>) => setRows((all) => all.map((r) => (r.id === id ? { ...r, ...p } : r)));
  const removeRow = (row: TemplateRow) => {
    const left = rows.filter((r) => r.id !== row.id);
    setRows(left);
    if (!row.own) setPicked((keys) => keys.filter((k) => k !== row.key));
    if (!left.length) setStep('pick');
  };

  const submit = async () => {
    setChecked(true);
    if (invalid) return;
    await create.mutateAsync(
      chosen.flatMap(({ category: c, rows: list }) => {
        const r = rates[c.key] ?? NO_RATES;
        const grid = gridOf(c);
        // Joyi o'zgartirilgan bo'lsa ortiqcha yozilgan narx ketmasin; bo'sh — asosiy narx.
        const extra = (key: ExtraPriceKey, value: string | undefined) =>
          extraPriceKeys(c.scope).includes(key) ? toNumberValue(value ?? '') || null : null;
        const single = (grid ? gridPairs(grid) : list).length === 1;
        if (grid) {
          return pricedCells(grid).map(
            (x): TemplateServiceInput => ({
              key: c.types[0].key,
              sizeName: x.sizeName,
              typeName: x.typeName,
              pricePerUnit: x.pricePerUnit,
              onSitePricePerUnit: extra('onSite', grid.cells[x.key]?.onSite),
              expressPricePerUnit: extra('express', grid.cells[x.key]?.express),
              scope: c.scope,
              ...rateInput(r, x.key, c.scope, single),
            }),
          );
        }
        return list.map((x): TemplateServiceInput => ({
          key: x.key,
          variantName: x.variant.trim() || null,
          pricePerUnit: toNumberValue(x.price) ?? 0,
          onSitePricePerUnit: extra('onSite', x.onSitePrice),
          expressPricePerUnit: extra('express', x.expressPrice),
          scope: c.scope,
          ...rateInput(r, x.id, c.scope, single),
        }));
      }),
    );
    close(false);
  };

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="sm:max-w-3xl lg:max-w-4xl">
        <DialogHeader>
          <DialogTitle>{t(step === 'pick' ? 'servicesPage.templates.title' : 'servicesPage.templates.priceTitle')}</DialogTitle>
          <DialogDescription>
            {t(step === 'pick' ? 'servicesPage.templates.lead' : 'servicesPage.templates.priceLead')}
          </DialogDescription>
        </DialogHeader>
        {/* `key`: ikkinchi qadam birinchisining surilgan joyidan emas, tepadan ochilsin. */}
        <DialogBody key={step} className={step === 'price' ? 'space-y-4' : undefined}>
          {step === 'price' ? (
            chosen.map(({ category: c, rows: list, taken }) => (
              <PriceSection
                key={c.key}
                category={c}
                rows={list}
                taken={taken}
                checked={checked}
                grid={gridOf(c)}
                onGrid={(g) => setGrids((m) => ({ ...m, [c.key]: g }))}
                onScope={(v) => setScopes((m) => ({ ...m, [c.key]: v }))}
                onPatch={patch}
                onRemove={removeRow}
                onAdd={() =>
                  setRows((all) => [
                    ...all,
                    {
                      // `crypto.randomUUID` emas: u http manzilda (mahalliy tarmoq) yo'q.
                      id: `own-${c.key}-${Date.now()}-${all.length}`,
                      key: c.types[0].key,
                      category: c.key,
                      own: true,
                      variant: '',
                      price: '',
                      onSitePrice: '',
                      expressPrice: '',
                    },
                  ])
                }
                rates={rates[c.key] ?? NO_RATES}
                onRates={(r) => setRates((m) => ({ ...m, [c.key]: r }))}
              />
            ))
          ) : isLoading ? (
            <LoadingState bare />
          ) : categories.length === 0 ? (
            <InfoCallout tone="info">{t('servicesPage.templates.allAdded')}</InfoCallout>
          ) : (
            <div className="divide-y divide-border/70 rounded-lg border border-border/70">
              {categories.map((c) => (
                <PickRow key={c.key} category={c} picked={picked} onChange={setPicked} />
              ))}
            </div>
          )}
        </DialogBody>
        <DialogFooter className={cn(step === 'price' && 'sm:justify-between')}>
          {step === 'price' ? (
            <>
              <Button variant="outline" onClick={() => setStep('pick')}>
                <ArrowLeft size={16} />
                {t('common.actions.back')}
              </Button>
              <Button disabled={create.isPending} onClick={() => void submit()}>
                {t('servicesPage.templates.add', { count: total })}
              </Button>
            </>
          ) : (
            <>
              <Button variant="outline" onClick={() => close(false)}>
                {t('common.actions.cancel')}
              </Button>
              <Button
                disabled={!picked.length}
                onClick={() => {
                  setRows((all) => syncRows(all, categories, picked));
                  // Orqaga qaytib kelinganda yozilgan narxlar saqlanadi.
                  setGrids((all) => ({
                    ...Object.fromEntries(
                      categories
                        .filter((c) => c.grid)
                        .map((c) => [c.key, buildGrid(c.types.map((x) => ({ size: x.sizeName ?? '', type: x.typeName ?? '', price: '' })))]),
                    ),
                    ...all,
                  }));
                  setStep('price');
                }}
              >
                {t('servicesPage.templates.next', { count: picked.length })}
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Chapda kategoriya (bosilsa — hammasi), o'ngda turlari. */
function PickRow({
  category: c,
  picked,
  onChange,
}: {
  category: TemplateCategory;
  picked: string[];
  onChange: (next: string[]) => void;
}) {
  const { serviceUnits } = useLabels();
  const all = c.types.every((x) => picked.includes(x.key));
  const single = c.types.length === 1 && !c.types[0].variantName;
  return (
    <div data-template={c.key} className="grid gap-x-6 gap-y-2 px-4 py-3 sm:grid-cols-[15rem_minmax(0,1fr)] sm:items-center">
      <label className="flex cursor-pointer items-center gap-3">
        <Checkbox checked={all} aria-label={c.name} onCheckedChange={() => onChange(toggleCategory(picked, c))} />
        <ServiceArt flat name={c.name} kind={c.kind} size={40} />
        <span className="min-w-0">
          <span className="block text-sm font-semibold leading-tight">{c.name}</span>
          <span className="block text-xs text-muted-foreground">{serviceUnits[c.unitType] ?? c.unitType}</span>
        </span>
      </label>
      {c.grid ? (
        <p className="text-sm leading-relaxed text-muted-foreground max-sm:pl-8">
          {[...new Set(c.types.map((x) => x.sizeName))].join(', ')}
          <br />
          {[...new Set(c.types.map((x) => x.typeName))].join(', ')}
        </p>
      ) : single ? null : (
        <div className="flex flex-wrap gap-x-5 gap-y-1 max-sm:pl-8">
          {c.types.map((x) => {
            const on = picked.includes(x.key);
            return (
              <label key={x.key} className="flex min-h-9 cursor-pointer items-center gap-2 text-sm">
                <Checkbox
                  checked={on}
                  aria-label={`${c.name}: ${x.variantName}`}
                  onCheckedChange={() => onChange(on ? picked.filter((k) => k !== x.key) : [...picked, x.key])}
                />
                {x.variantName}
              </label>
            );
          })}
        </div>
      )}
    </div>
  );
}

function PriceSection({
  category: c,
  rows,
  taken,
  checked,
  grid,
  onGrid,
  onScope,
  onPatch,
  onRemove,
  onAdd,
  rates,
  onRates,
}: {
  category: TemplateCategory;
  rows: TemplateRow[];
  taken: (string | null | undefined)[];
  checked: boolean;
  grid: PriceGrid | undefined;
  onGrid: (g: PriceGrid) => void;
  onScope: (v: Scope) => void;
  onPatch: (id: string, p: Partial<TemplateRow>) => void;
  onRemove: (row: TemplateRow) => void;
  onAdd: () => void;
  rates: TemplateRates;
  onRates: (r: TemplateRates) => void;
}) {
  const { t } = useTranslation();
  const { serviceUnits } = useLabels();
  const unit = serviceUnits[c.unitType] ?? c.unitType;
  const both = c.scope === 'both';
  // Telefonda ikki narx nom bilan bir qatorga sig'maydi — nom o'z qatorida.
  const cols = both
    ? 'grid-cols-[minmax(0,1fr)_minmax(0,1fr)_2.25rem] sm:grid-cols-[minmax(0,1fr)_8rem_8rem_2.25rem]'
    : 'grid-cols-[minmax(0,1fr)_8rem_2.25rem]';
  return (
    <section data-price={c.key} className="rounded-lg border border-border/70">
      <div className="flex flex-wrap items-center gap-3 border-b border-border/70 bg-muted/40 px-4 py-2.5">
        <ServiceArt flat name={c.name} kind={c.kind} size={36} />
        <p className="min-w-0 flex-1 text-[15px] font-semibold">{c.name}</p>
        <ScopePicker value={c.scope} onChange={onScope} className="max-sm:w-full" />
      </div>

      {grid ? (
        <div className="px-4 py-3">
          <PriceGridFields grid={grid} onChange={onGrid} unit={unit} checked={checked} />
          {checked && gridProblem(grid) === 'price' ? <p className="mt-1 text-xs text-destructive">{t('servicesPage.grid.noPrice')}</p> : null}
        </div>
      ) : (
        <div className="space-y-2 px-4 py-3">
          <div className={cn('grid gap-2 text-xs text-muted-foreground', cols)}>
            <span className={cn(both && 'max-sm:hidden')}>{t('servicesPage.type.label')}</span>
            <span>{both ? `${t('servicesPage.templates.places.workshop')}, so‘m/${unit}` : t('servicesPage.type.price', { unit })}</span>
            {both ? <span>{`${t('servicesPage.templates.places.on_site')}, so‘m/${unit}`}</span> : null}
          </div>
          {rows.map((r) => {
            const problem = checked ? rowProblem(r, rows, taken) : null;
            const noPrice = checked && !(toNumberValue(r.price) ?? 0);
            return (
              <div key={r.id} data-row={r.id}>
                <div className={cn('grid items-center gap-2', cols)}>
                  <Input
                    value={r.variant}
                    maxLength={60}
                    autoFocus={r.own && !r.variant}
                    aria-label={t('servicesPage.templates.typeName')}
                    aria-invalid={problem ? true : undefined}
                    placeholder={t('servicesPage.templates.typeName')}
                    onChange={(e) => onPatch(r.id, { variant: e.target.value })}
                    className={cn('h-10 px-3', both && 'max-sm:order-1 max-sm:col-span-2', problem && 'border-destructive')}
                  />
                  <span className={cn(both && 'max-sm:order-3')} data-field="price">
                    <MoneyInput
                      aria-label={t('servicesPage.type.price', { unit })}
                      value={r.price}
                      onChange={(v) => onPatch(r.id, { price: v })}
                      className={cn('h-10 px-3', noPrice && 'border-destructive')}
                    />
                  </span>
                  {both ? (
                    <span className="max-sm:order-4" data-field="onSitePrice">
                      <MoneyInput
                        aria-label={t('servicesPage.templates.places.on_site')}
                        value={r.onSitePrice}
                        // Bo'sh qolsa shu narx olinadi — ko'rinib tursin.
                        placeholder={r.price ? formatNumber(r.price) : undefined}
                        onChange={(v) => onPatch(r.id, { onSitePrice: v })}
                        className="h-10 px-3"
                      />
                    </span>
                  ) : null}
                  <button
                    type="button"
                    aria-label={t('common.actions.delete')}
                    onClick={() => onRemove(r)}
                    className={cn(
                      'flex size-9 items-center justify-center rounded-md text-muted-foreground hover:bg-destructive/10 hover:text-destructive',
                      both && 'max-sm:order-2',
                    )}
                  >
                    <X className="size-4" />
                  </button>
                </div>
                {problem || noPrice ? (
                  <p className="mt-1 text-xs text-destructive">
                    {t(problem ? `servicesPage.type.problem.${problem}` : 'servicesPage.templates.priceRequired')}
                  </p>
                ) : null}
              </div>
            );
          })}
          <Button type="button" size="sm" variant="ghost" className="-ml-2 text-primary hover:text-primary" onClick={onAdd}>
            <Plus className="size-4" />
            {t('servicesPage.type.add')}
          </Button>
        </div>
      )}

      <ExtraPricesFields
        rows={
          grid
            ? // Narxi yozilmagan juftlik — bunday xizmat yo'q.
              ratedPairs(grid).map((p) => ({ ...p, ...grid.cells[p.id], id: p.id, keys: extraPriceKeys(c.scope) }))
            : rows.map((r) => ({
                id: r.id,
                name: r.variant.trim(),
                price: r.price,
                express: r.expressPrice,
                // Joyida narxi shu qatorlarning o'zida, asosiy narx yonida.
                keys: extraPriceKeys(c.scope).filter((k) => k === 'express'),
              }))
        }
        onChange={(key, values) =>
          grid
            ? onGrid(setCells(grid, key, values))
            : Object.entries(values).forEach(([id, expressPrice]) => onPatch(id, { expressPrice }))
        }
        unit={unit}
        className="px-4 py-3"
      />

      <TemplateRatesFields
        scope={c.scope}
        unit={unit}
        items={grid ? gridPairs(grid) : rows.map((r) => ({ id: r.id, name: r.variant.trim() }))}
        value={rates}
        onChange={onRates}
      />
    </section>
  );
}
