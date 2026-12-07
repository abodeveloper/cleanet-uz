import { useState } from 'react';
import { ArrowLeft, Check, Factory, MapPin } from 'lucide-react';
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
import { toNumberValue } from '@/lib/number-format';
import { cn } from '@/lib/utils';
import {
  groupTemplates,
  toggleCategory,
  useCreateFromTemplates,
  useServiceTemplates,
  type TemplateCategory,
} from '@/modules/services';

type Rates = { washer: string; packager: string; onSite: string };
const NO_RATES: Rates = { washer: '', packager: '', onSite: '' };

/**
 * Tayyor kategoriyalar — ikki qadam: turlarni belgilash, so'ng narx. Ishchi
 * haqi kategoriyaga BIR marta so'raladi (har turga alohida so'ralsa 5 ta tur
 * 15 ta maydon bo'lardi), keyin turda o'zgartiriladi. Narx va tarif shablonda
 * ATAYLAB yo'q — faqat korxonaniki.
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
  const [rates, setRates] = useState<Record<string, Rates>>({});

  const close = (next: boolean) => {
    onOpenChange(next);
    if (!next) {
      setStep('pick');
      setPicked([]);
      setPrices({});
      setRates({});
    }
  };
  const categories = groupTemplates(templates ?? []);
  const chosen = categories
    .map((c) => ({ ...c, types: c.types.filter((x) => picked.includes(x.key)) }))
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
          pricePerUnit: toNumberValue(prices[x.key] ?? '') ?? 0,
          washerRate: toNumberValue(r.washer) ?? 0,
          packagerRate: toNumberValue(r.packager) ?? 0,
          onSiteWasherRate: toNumberValue(r.onSite) ?? 0,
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
        <DialogBody className="space-y-5">
          {step === 'price' ? (
            <>
              {chosen.map((c) => (
                <PriceCard
                  key={c.key}
                  category={c}
                  prices={prices}
                  onPrice={(key, v) => setPrices((m) => ({ ...m, [key]: v }))}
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
            ([false, true] as const).map((onSite) => {
              const items = categories.filter((c) => c.onSite === onSite);
              const Icon = onSite ? MapPin : Factory;
              return items.length ? (
                <section key={String(onSite)} className="space-y-2">
                  <p className="flex items-center gap-1.5 text-sm font-semibold text-muted-foreground">
                    <Icon className="size-4" />
                    {t(`servicesPage.templates.group.${onSite ? 'on_site' : 'workshop'}`)}
                  </p>
                  <div className="grid gap-3 sm:grid-cols-2">
                    {items.map((c) => (
                      <PickCard key={c.key} category={c} picked={picked} onChange={setPicked} />
                    ))}
                  </div>
                </section>
              ) : null;
            })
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

const rateKeys = (c: TemplateCategory): (keyof Rates)[] => (c.onSite ? ['onSite'] : ['washer', 'packager']);

function PriceCard({
  category: c,
  prices,
  onPrice,
  rates,
  onRates,
}: {
  category: TemplateCategory;
  prices: Record<string, string>;
  onPrice: (key: string, v: string) => void;
  rates: Rates;
  onRates: (r: Rates) => void;
}) {
  const { t } = useTranslation();
  const { serviceUnits } = useLabels();
  const unit = serviceUnits[c.unitType] ?? c.unitType;
  const label: Record<keyof Rates, string> = {
    washer: t('payrollSettings.washer'),
    packager: t('payrollSettings.packager'),
    onSite: t('roles.on_site_washer'),
  };
  const row = (key: string, text: string, value: string, onChange: (v: string) => void) => (
    <label key={key} className="flex items-center gap-3 text-sm">
      <span className="min-w-0 flex-1">{text}</span>
      <span className="w-32 shrink-0" data-field={key}>
        <MoneyInput value={value} onChange={onChange} />
      </span>
    </label>
  );
  return (
    <section className="overflow-hidden rounded-2xl border border-border/70" data-price={c.key}>
      <div className="flex items-center gap-3 p-4">
        <ServiceArt name={c.name} kind={c.kind} size={48} />
        <div>
          <p className="text-base font-semibold leading-tight">{c.name}</p>
          <p className="mt-0.5 text-xs text-muted-foreground">{t('servicesPage.templates.allPer', { unit })}</p>
        </div>
      </div>
      <div className="grid border-t border-border/70 sm:grid-cols-2">
        <div className="space-y-2 p-4">
          <p className="text-sm font-medium text-muted-foreground">{t('servicesPage.templates.price')}</p>
          {c.types.map((x) => row(x.key, x.variantName ?? c.name, prices[x.key] ?? '', (v) => onPrice(x.key, v)))}
        </div>
        <div className="space-y-2 border-t border-border/70 bg-muted/30 p-4 sm:border-l sm:border-t-0">
          <p className="text-sm font-medium text-muted-foreground">
            {t(c.types.length > 1 ? 'servicesPage.templates.ratesAll' : 'servicesPage.fields.workerRates')}
          </p>
          {rateKeys(c).map((k) => row(k, label[k], rates[k], (v) => onRates({ ...rates, [k]: v })))}
        </div>
      </div>
    </section>
  );
}
