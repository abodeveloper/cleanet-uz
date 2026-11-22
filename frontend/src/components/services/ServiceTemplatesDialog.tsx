import { useState } from 'react';
import { ArrowLeft, Check, Factory, MapPin } from 'lucide-react';
import { ServiceArt } from '@/components/illustrations/ServiceArt';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { MoneyInput } from '@/components/ui/money-input';
import { InfoCallout } from '@/components/common';
import { useTranslation } from '@/i18n';
import { useLabels } from '@/i18n/useLabels';
import { toNumberValue } from '@/lib/number-format';
import { cn } from '@/lib/utils';
import {
  useCreateFromTemplates,
  useServiceTemplates,
  type ServiceTemplate,
} from '@/modules/services';

type Prices = { price: string; washer: string; packager: string; onSite: string };
const EMPTY: Prices = { price: '', washer: '', packager: '', onSite: '' };

/**
 * Tayyor xizmatlar — ikki qadam: belgilash, so'ng NARX va xodim haqi.
 * Nom, buyum nomi, turi, tavsif va tarjimalar shablondan; narx va tarif
 * ATAYLAB yo'q (faqat korxonaniki). Xodim haqisiz xizmat saqlanadi, lekin
 * «Ishga tayyorlik» da to'siq bo'lib turadi — bu oynada aytiladi.
 */
export function ServiceTemplatesDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useTranslation();
  const { serviceUnits } = useLabels();
  const { data: templates, isLoading } = useServiceTemplates(open);
  const create = useCreateFromTemplates();
  const [step, setStep] = useState<'pick' | 'price'>('pick');
  const [picked, setPicked] = useState<string[]>([]);
  const [prices, setPrices] = useState<Record<string, Prices>>({});

  const close = (next: boolean) => {
    onOpenChange(next);
    if (!next) {
      setStep('pick');
      setPicked([]);
      setPrices({});
    }
  };
  const list = templates ?? [];
  const chosen = list.filter((tpl) => picked.includes(tpl.key));
  const groups: { key: 'workshop' | 'on_site'; items: ServiceTemplate[] }[] = [
    { key: 'workshop', items: list.filter((x) => x.scope !== 'on_site') },
    { key: 'on_site', items: list.filter((x) => x.scope === 'on_site') },
  ];
  const priceOf = (key: string) => prices[key] ?? EMPTY;
  const setPrice = (key: string, field: keyof Prices, v: string) =>
    setPrices((m) => ({ ...m, [key]: { ...(m[key] ?? EMPTY), [field]: v } }));
  const missingPrice = chosen.some((x) => !(toNumberValue(priceOf(x.key).price) ?? 0));

  const submit = async () => {
    await create.mutateAsync(
      chosen.map((x) => {
        const p = priceOf(x.key);
        return {
          key: x.key,
          pricePerUnit: toNumberValue(p.price) ?? 0,
          washerRate: toNumberValue(p.washer) ?? 0,
          packagerRate: toNumberValue(p.packager) ?? 0,
          onSiteWasherRate: toNumberValue(p.onSite) ?? 0,
        };
      }),
    );
    close(false);
  };

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>
            {step === 'pick' ? t('servicesPage.templates.title') : t('servicesPage.templates.priceTitle')}
          </DialogTitle>
          <DialogDescription>
            {step === 'pick' ? t('servicesPage.templates.lead') : t('servicesPage.templates.priceLead')}
          </DialogDescription>
        </DialogHeader>
        <DialogBody className="space-y-4">
          {step === 'pick' ? (
            isLoading ? (
              <p className="text-sm text-muted-foreground">…</p>
            ) : list.length === 0 ? (
              <InfoCallout tone="info">{t('servicesPage.templates.allAdded')}</InfoCallout>
            ) : (
              groups
                .filter((g) => g.items.length)
                .map((g) => (
                  <div key={g.key} className="space-y-2">
                    <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      {g.key === 'workshop' ? <Factory className="size-3.5" /> : <MapPin className="size-3.5" />}
                      {t(`servicesPage.templates.group.${g.key}`)}
                    </p>
                    <div className="grid gap-2.5 sm:grid-cols-3">
                      {g.items.map((x) => {
                        const on = picked.includes(x.key);
                        return (
                          <button
                            key={x.key}
                            type="button"
                            aria-pressed={on}
                            onClick={() =>
                              setPicked((ids) => (on ? ids.filter((k) => k !== x.key) : [...ids, x.key]))
                            }
                            className={cn(
                              'relative flex flex-col items-start rounded-2xl border bg-card p-3.5 text-left shadow-sm transition-all',
                              on
                                ? 'border-primary ring-2 ring-primary/80'
                                : 'border-border/70 hover:-translate-y-0.5 hover:shadow-md',
                            )}
                          >
                            <span
                              className={cn(
                                'absolute right-3 top-3 flex size-6 items-center justify-center rounded-full transition-colors',
                                on ? 'bg-primary text-primary-foreground' : 'ring-2 ring-inset ring-border',
                              )}
                            >
                              {on ? <Check className="size-3.5" strokeWidth={3} /> : null}
                            </span>
                            <ServiceArt name={x.name} kind={x.itemKind} size={52} />
                            <span className="mt-2.5 text-[15px] font-bold leading-tight">{x.itemName}</span>
                            <span className="mt-0.5 text-xs text-muted-foreground">
                              {x.name} · {serviceUnits[x.unitType] ?? x.unitType}
                            </span>
                            <span className="mt-1.5 line-clamp-2 text-xs leading-snug text-muted-foreground/90">
                              {x.description}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))
            )
          ) : (
            <div className="space-y-2.5">
              {chosen.map((x) => {
                const p = priceOf(x.key);
                const unit = serviceUnits[x.unitType] ?? x.unitType;
                const onSite = x.scope === 'on_site';
                const noRate = onSite ? !(toNumberValue(p.onSite) ?? 0) : !(toNumberValue(p.washer) ?? 0);
                return (
                  <div
                    key={x.key}
                    className={cn('space-y-3 rounded-2xl border p-3.5', noRate ? 'border-amber-300 bg-amber-50/60 dark:bg-amber-500/10' : 'border-border')}
                  >
                    <div className="flex items-center gap-3">
                      <ServiceArt name={x.name} kind={x.itemKind} size={40} />
                      <div className="min-w-0">
                        <p className="text-sm font-semibold">{x.name}</p>
                        <p className="text-xs text-muted-foreground">
                          {t('servicesPage.templates.itemLine', { item: x.itemName, unit })}
                        </p>
                      </div>
                    </div>
                    <div className={cn('grid gap-2', onSite ? 'sm:grid-cols-2' : 'sm:grid-cols-3')}>
                      <Field label={t('servicesPage.templates.price')} unit={`so'm/${unit}`}>
                        <MoneyInput value={p.price} onChange={(v) => setPrice(x.key, 'price', v)} />
                      </Field>
                      {onSite ? (
                        <Field label={t('roles.on_site_washer')} unit={`so'm/${unit}`}>
                          <MoneyInput value={p.onSite} onChange={(v) => setPrice(x.key, 'onSite', v)} />
                        </Field>
                      ) : (
                        <>
                          <Field label={t('payrollSettings.washer')} unit={`so'm/${unit}`}>
                            <MoneyInput value={p.washer} onChange={(v) => setPrice(x.key, 'washer', v)} />
                          </Field>
                          <Field label={t('payrollSettings.packager')} unit={`so'm/${unit}`}>
                            <MoneyInput value={p.packager} onChange={(v) => setPrice(x.key, 'packager', v)} />
                          </Field>
                        </>
                      )}
                    </div>
                    {noRate ? (
                      <p className="text-xs text-amber-800 dark:text-amber-300">{t('servicesPage.templates.noRate')}</p>
                    ) : null}
                  </div>
                );
              })}
              <InfoCallout tone="info">{t('servicesPage.templates.editLater')}</InfoCallout>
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
            <Button disabled={!picked.length} onClick={() => setStep('price')}>
              {t('servicesPage.templates.next', { count: picked.length })}
            </Button>
          ) : (
            <Button disabled={missingPrice || create.isPending} onClick={() => void submit()}>
              {t('servicesPage.templates.add', { count: chosen.length })}
            </Button>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function Field({ label, unit, children }: { label: string; unit: string; children: React.ReactNode }) {
  return (
    <label className="block space-y-1">
      <span className="text-xs font-medium">{label}</span>
      {children}
      <span className="block text-[11px] text-muted-foreground">{unit}</span>
    </label>
  );
}
