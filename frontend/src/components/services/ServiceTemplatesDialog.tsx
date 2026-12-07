import { useState } from 'react';
import { ArrowLeft, Check } from 'lucide-react';
import { InfoCallout, LoadingState } from '@/components/common';
import { ServiceArt } from '@/components/illustrations/ServiceArt';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { MoneyInput } from '@/components/ui/money-input';
import { useTranslation } from '@/i18n';
import { useLabels } from '@/i18n/useLabels';
import { formatNumber, toNumberValue } from '@/lib/number-format';
import { cn } from '@/lib/utils';
import {
  groupTemplates,
  toggleCategory,
  useCreateFromTemplates,
  useServiceTemplates,
  type TemplateCategory,
} from '@/modules/services';

type Scope = TemplateCategory['scope'];
type Rates = { washer: string; packager: string; onSite: string };
const NO_RATES: Rates = { washer: '', packager: '', onSite: '' };

/**
 * Tayyor kategoriyalar — ikki qadam: turlarni belgilash, so'ng narx. Ishchi
 * haqi kategoriyaga BIR marta so'raladi (har turga alohida so'ralsa 5 ta tur
 * 15 ta maydon bo'lardi), keyin turda o'zgartiriladi. Narx va tarif shablonda
 * ATAYLAB yo'q — faqat korxonaniki. Qayerda yuvilishi ham korxonaniki: shablon
 * faqat odatiy javobni belgilab turadi (rad etilgan: ro'yxatni «sexda» va
 * «mijoz manzilida» ga bo'lish — «Gilam» ikki marta chiqar, matras esa faqat
 * bittasida turardi).
 */
export function ServiceTemplatesDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useTranslation();
  const { data: templates, isLoading } = useServiceTemplates(open);
  const create = useCreateFromTemplates();
  const [step, setStep] = useState<'pick' | 'price'>('pick');
  const [picked, setPicked] = useState<string[]>([]);
  const [prices, setPrices] = useState<Record<string, string>>({});
  const [onSitePrices, setOnSitePrices] = useState<Record<string, string>>({});
  const [scopes, setScopes] = useState<Record<string, Scope>>({});
  const [rates, setRates] = useState<Record<string, Rates>>({});

  const close = (next: boolean) => {
    onOpenChange(next);
    if (!next) {
      setStep('pick');
      setPicked([]);
      setPrices({});
      setOnSitePrices({});
      setScopes({});
      setRates({});
    }
  };
  const categories = groupTemplates(templates ?? []);
  const chosen = categories
    .map((c) => ({ ...c, scope: scopes[c.key] ?? c.scope, types: c.types.filter((x) => picked.includes(x.key)) }))
    .filter((c) => c.types.length > 0);
  const count = chosen.reduce((n, c) => n + c.types.length, 0);
  const missingPrice = chosen.some((c) => c.types.some((x) => !(toNumberValue(prices[x.key] ?? '') ?? 0)));
  const missingRate = chosen.some((c) =>
    rateKeys(c).some((k) => !(toNumberValue((rates[c.key] ?? NO_RATES)[k]) ?? 0)),
  );

  const submit = async () => {
    await create.mutateAsync(
      chosen.flatMap((c) => {
        const r = rates[c.key] ?? NO_RATES;
        return c.types.map((x) => ({
          key: x.key,
          scope: c.scope,
          pricePerUnit: toNumberValue(prices[x.key] ?? '') ?? 0,
          // Bo'sh — sexdagi narx bilan bir xil.
          onSitePricePerUnit: c.scope === 'both' ? toNumberValue(onSitePrices[x.key] ?? '') || null : null,
          washerRate: c.scope === 'on_site' ? 0 : (toNumberValue(r.washer) ?? 0),
          packagerRate: c.scope === 'on_site' ? 0 : (toNumberValue(r.packager) ?? 0),
          onSiteWasherRate: c.scope === 'workshop' ? 0 : (toNumberValue(r.onSite) ?? 0),
        }));
      }),
    );
    close(false);
  };

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="sm:max-w-3xl">
        <DialogHeader>
          <DialogTitle>{t(step === 'pick' ? 'servicesPage.templates.title' : 'servicesPage.templates.priceTitle')}</DialogTitle>
          <DialogDescription>
            {t(step === 'pick' ? 'servicesPage.templates.lead' : 'servicesPage.templates.priceLead')}
          </DialogDescription>
        </DialogHeader>
        {/* `key`: ikkinchi qadam birinchisining surilgan joyidan emas, tepadan ochilsin. */}
        <DialogBody key={step} className="space-y-5">
          {step === 'price' ? (
            <>
              {chosen.map((c) => (
                <PriceCard
                  key={c.key}
                  category={c}
                  prices={prices}
                  onPrice={(key, v) => setPrices((m) => ({ ...m, [key]: v }))}
                  onSitePrices={onSitePrices}
                  onOnSitePrice={(key, v) => setOnSitePrices((m) => ({ ...m, [key]: v }))}
                  onScope={(v) => setScopes((m) => ({ ...m, [c.key]: v }))}
                  rates={rates[c.key] ?? NO_RATES}
                  onRates={(r) => setRates((m) => ({ ...m, [c.key]: r }))}
                />
              ))}
              {/* Bitta joyda: har kartada takrorlansa hech kim o'qimasdi. */}
              <InfoCallout tone={missingRate ? 'warning' : 'info'}>
                {t(missingRate ? 'servicesPage.templates.noRate' : 'servicesPage.templates.editLater')}
              </InfoCallout>
            </>
          ) : isLoading ? (
            <LoadingState bare />
          ) : categories.length === 0 ? (
            <InfoCallout tone="info">{t('servicesPage.templates.allAdded')}</InfoCallout>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2">
              {categories.map((c) => (
                <PickCard key={c.key} category={c} picked={picked} onChange={setPicked} />
              ))}
            </div>
          )}
        </DialogBody>
        <DialogFooter className={cn(step === 'price' && 'sm:justify-between')}>
          {step === 'price' ? (
            <Button variant="outline" onClick={() => setStep('pick')}>
              <ArrowLeft size={16} />
              {t('common.actions.back')}
            </Button>
          ) : (
            <Button variant="outline" onClick={() => close(false)}>
              {t('common.actions.cancel')}
            </Button>
          )}
          {step === 'pick' ? (
            <Button disabled={!count} onClick={() => setStep('price')}>
              {t('servicesPage.templates.next', { count })}
            </Button>
          ) : (
            <Button disabled={missingPrice || create.isPending} onClick={() => void submit()}>
              {t('servicesPage.templates.add', { count })}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Kategoriya kartasi: ostida turlari; «Hammasi» — tur emas, shuning uchun alohida burchakda. */
function PickCard({
  category: c,
  picked,
  onChange,
}: {
  category: TemplateCategory;
  picked: string[];
  onChange: (next: string[]) => void;
}) {
  const { t } = useTranslation();
  const { serviceUnits } = useLabels();
  const chosen = c.types.filter((x) => picked.includes(x.key)).length;
  const all = chosen === c.types.length;
  return (
    <div
      data-template={c.key}
      className={cn(
        'rounded-2xl border p-4 transition-colors',
        chosen ? 'border-primary/60 bg-primary/5' : 'border-border/70',
      )}
    >
      <div className="flex items-center gap-3">
        <ServiceArt name={c.name} kind={c.kind} size={60} />
        <div className="min-w-0 flex-1">
          <p className="text-base font-semibold leading-tight">{c.name}</p>
          <p className="mt-0.5 text-xs text-muted-foreground">
            {t('servicesPage.templates.perUnit', { unit: serviceUnits[c.unitType] ?? c.unitType })}
          </p>
        </div>
        {c.types.length > 1 ? (
          <button
            type="button"
            onClick={() => onChange(toggleCategory(picked, c))}
            className="min-h-9 shrink-0 rounded-lg px-2 text-sm font-medium text-primary hover:bg-primary/10"
          >
            {t(all ? 'servicesPage.templates.none' : 'servicesPage.templates.all')}
          </button>
        ) : null}
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {c.types.map((x) => {
          const on = picked.includes(x.key);
          return (
            <button
              key={x.key}
              type="button"
              aria-pressed={on}
              onClick={() => onChange(on ? picked.filter((k) => k !== x.key) : [...picked, x.key])}
              className={cn(
                'inline-flex min-h-9 items-center gap-1.5 rounded-full px-3.5 text-sm transition-colors',
                on ? 'bg-primary font-medium text-primary-foreground' : 'bg-muted text-foreground hover:bg-muted/70',
              )}
            >
              {on ? <Check className="size-3.5" strokeWidth={3} /> : null}
              {x.variantName ?? t('servicesPage.templates.pick')}
            </button>
          );
        })}
      </div>
    </div>
  );
}

const rateKeys = (c: TemplateCategory): (keyof Rates)[] => [
  ...(c.scope === 'on_site' ? [] : (['washer', 'packager'] as const)),
  ...(c.scope === 'workshop' ? [] : (['onSite'] as const)),
];

function PriceCard({
  category: c,
  prices,
  onPrice,
  onSitePrices,
  onOnSitePrice,
  onScope,
  rates,
  onRates,
}: {
  category: TemplateCategory;
  prices: Record<string, string>;
  onPrice: (key: string, v: string) => void;
  onSitePrices: Record<string, string>;
  onOnSitePrice: (key: string, v: string) => void;
  onScope: (v: Scope) => void;
  rates: Rates;
  onRates: (r: Rates) => void;
}) {
  const { t } = useTranslation();
  const { serviceUnits } = useLabels();
  const unit = serviceUnits[c.unitType] ?? c.unitType;
  const both = c.scope === 'both';
  const label: Record<keyof Rates, string> = {
    washer: t('payrollSettings.washer'),
    packager: t('payrollSettings.packager'),
    onSite: t('roles.on_site_washer'),
  };
  // Ikkala narx ustuni nomi bilan; bittasida ortiqcha sarlavha yo'q.
  // Telefonda ikki narx nom bilan bir qatorga sig'maydi — nom o'z qatorida.
  const cols = both ? 'grid-cols-2 sm:grid-cols-[minmax(0,1fr)_7rem_7rem]' : 'grid-cols-[minmax(0,1fr)_8rem]';
  return (
    <section className="overflow-hidden rounded-2xl border border-border/70" data-price={c.key}>
      <div className="flex flex-wrap items-center gap-3 p-4">
        <ServiceArt name={c.name} kind={c.kind} size={48} />
        <div className="min-w-0 flex-1">
          <p className="text-base font-semibold leading-tight">{c.name}</p>
          <p className="mt-0.5 text-xs text-muted-foreground">{t('servicesPage.templates.allPer', { unit })}</p>
        </div>
        <div
          role="radiogroup"
          aria-label={t('servicesPage.templates.place')}
          className="flex w-full rounded-xl bg-muted p-1 sm:w-auto"
        >
          {(['workshop', 'on_site', 'both'] as const).map((v) => (
            <button
              key={v}
              type="button"
              role="radio"
              aria-checked={c.scope === v}
              onClick={() => onScope(v)}
              className={cn(
                'min-h-9 flex-1 rounded-lg px-3 text-sm transition-colors sm:flex-none',
                c.scope === v ? 'bg-background font-medium shadow-sm' : 'text-muted-foreground hover:text-foreground',
              )}
            >
              {t(`servicesPage.templates.places.${v}`)}
            </button>
          ))}
        </div>
      </div>
      <div className="space-y-2 border-t border-border/70 p-4">
        <div className={cn('grid items-end gap-3 text-sm text-muted-foreground', cols)}>
          <span className={cn('font-medium', both && 'col-span-2 sm:col-span-1')}>{t('servicesPage.templates.price')}</span>
          {both ? (
            <>
              <span>{t('servicesPage.templates.places.workshop')}</span>
              <span>{t('servicesPage.templates.places.on_site')}</span>
            </>
          ) : null}
        </div>
        {c.types.map((x) => {
          const name = x.variantName ?? c.name;
          return (
            <div key={x.key} className={cn('grid items-center gap-3 text-sm', cols)}>
              <span className={cn(both && 'col-span-2 -mb-1.5 sm:col-span-1 sm:mb-0')}>{name}</span>
              <span data-field={x.key}>
                <MoneyInput aria-label={name} value={prices[x.key] ?? ''} onChange={(v) => onPrice(x.key, v)} />
              </span>
              {both ? (
                <span data-onsite={x.key}>
                  <MoneyInput
                    aria-label={`${name}, ${t('servicesPage.templates.places.on_site')}`}
                    value={onSitePrices[x.key] ?? ''}
                    // Bo'sh qolsa shu narx olinadi — ko'rinib tursin.
                    placeholder={prices[x.key] ? formatNumber(prices[x.key]) : undefined}
                    onChange={(v) => onOnSitePrice(x.key, v)}
                  />
                </span>
              ) : null}
            </div>
          );
        })}
      </div>
      <div className="space-y-2 border-t border-border/70 bg-muted/30 p-4">
        <p className="text-sm font-medium text-muted-foreground">
          {t(c.types.length > 1 ? 'servicesPage.templates.ratesAll' : 'servicesPage.fields.workerRates')}
        </p>
        <div className="grid gap-3 sm:grid-cols-3">
          {rateKeys(c).map((k) => (
            <label key={k} className="space-y-1 text-sm" data-field={k}>
              <span>{label[k]}</span>
              <MoneyInput value={rates[k]} onChange={(v) => onRates({ ...rates, [k]: v })} />
            </label>
          ))}
        </div>
      </div>
    </section>
  );
}
