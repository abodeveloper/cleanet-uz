import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm, useWatch } from 'react-hook-form';
import { FormDialog, FormInput, FormSelect, FormTextarea } from '@/components/forms';
import { RateEffectivePicker } from '@/components/payroll/RateEffectivePicker';
import { useRateChangeToast } from '@/components/payroll/PendingRateChanges';
import { ItemKindPicker } from '@/components/services/ItemKindPicker';
import { ServiceAddonsFields } from '@/components/services/ServiceAddonsFields';
import { ServiceFormFold } from '@/components/services/ServiceFormFold';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useTranslation } from '@/i18n';
import { useLabels } from '@/i18n/useLabels';
import { toNumberValue } from '@/lib/number-format';
import { formatMoney } from '@/lib/utils';
import {
  DEFAULT_RATE_EFFECTIVE,
  isNumberReduced,
  rateEffectiveValue,
  useRateCorrectable,
  type RateEffectiveState,
} from '@/modules/payroll';
import {
  FULFILLMENT_SCOPE_OPTIONS,
  updateServiceSchema,
  useCreateService,
  useUpdateService,
  variantProblem,
  type CatalogService,
  type ServiceCategory,
  type UpdateServiceFormData,
} from '@/modules/services';

type Form = UpdateServiceFormData;

/** 0 tarif «belgilanmagan» degani — formada bo'sh ko'rsatiladi. */
const rateValue = (v: string | undefined) => (Number(v) > 0 ? String(v) : '');

function defaultsOf(category: ServiceCategory | null, service: CatalogService | null): Form {
  // Yangi tur birlik, doira va ishchi haqini kategoriyadagi birinchi turdan oladi.
  const like = service ?? category?.types[0] ?? null;
  return {
    // Rahbar o'zi yozgan nomgina ko'rinadi; tizim tuzgani o'zgarishga ergashadi.
    name: service && !service.autoNamed ? service.name : '',
    variantName: service?.variantName ?? '',
    itemName: category?.name ?? '',
    itemKind: category ? (category.kind as Form['itemKind']) : undefined,
    pricePerUnit: service ? String(service.pricePerUnit) : '',
    onSitePricePerUnit: service?.onSitePricePerUnit != null ? String(service.onSitePricePerUnit) : '',
    expressPricePerUnit: service?.expressPricePerUnit != null ? String(service.expressPricePerUnit) : '',
    unitType: like?.unitType ?? 'sq_meter',
    fulfillmentScope: like?.fulfillmentScope ?? 'workshop',
    washerRate: rateValue(like?.washerRate),
    packagerRate: rateValue(like?.packagerRate),
    onSiteWasherRate: rateValue(like?.onSiteWasherRate),
    description: service?.description ?? '',
    nameRu: service?.translations?.ru?.name ?? '',
    itemNameRu: service?.translations?.ru?.itemName ?? '',
    variantNameRu: service?.translations?.ru?.variantName ?? '',
    descriptionRu: service?.translations?.ru?.description ?? '',
    nameEn: service?.translations?.en?.name ?? '',
    itemNameEn: service?.translations?.en?.itemName ?? '',
    variantNameEn: service?.translations?.en?.variantName ?? '',
    descriptionEn: service?.translations?.en?.description ?? '',
    isActive: service && !service.isActive ? 'false' : 'true',
    // Mavjud kategoriyada qo'shimchalar kategoriyaniki — bu forma yubormaydi.
    ...(category ? {} : { addons: [] }),
  };
}

/**
 * Bitta oyna uch holatga: yangi kategoriya (birinchi narxi bilan), kategoriyaga
 * yangi tur, turni tahrirlash. Ko'rinib turgani — faqat kategoriya, turi va
 * narxi; qolgani yopiq bo'limlarda (egasi, 2026-12-08: «adashib ketdim»).
 */
export function ServiceTypeDialog({
  categories,
  category: initial,
  service,
  onClose,
}: {
  categories: ServiceCategory[];
  /** `null` — yangi kategoriya. */
  category: ServiceCategory | null;
  service: CatalogService | null;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const { serviceUnits, serviceUnitOptions } = useLabels();
  const [key, setKey] = useState(initial?.key ?? null);
  const category = key ? (categories.find((c) => c.key === key) ?? initial) : null;
  const create = useCreateService();
  const update = useUpdateService(service?.id ?? '');
  const rateToast = useRateChangeToast();
  const [effective, setEffective] = useState<RateEffectiveState>(DEFAULT_RATE_EFFECTIVE);
  const form = useForm<Form>({ resolver: zodResolver(updateServiceSchema), defaultValues: defaultsOf(initial, service) });
  const [unitType, scope, washer, packager, onSite, express, onSitePrice] = useWatch({
    control: form.control,
    name: ['unitType', 'fulfillmentScope', 'washerRate', 'packagerRate', 'onSiteWasherRate', 'expressPricePerUnit', 'onSitePricePerUnit'],
  });
  const unit = serviceUnits[unitType] ?? unitType;
  const workshop = scope !== 'on_site';
  const anySite = scope !== 'workshop';

  const num = (v: string | undefined) => toNumberValue(v ?? '') ?? 0;
  const saved = [service?.washerRate, service?.packagerRate, service?.onSiteWasherRate].map((v) => Number(v) || 0);
  const next = [washer, packager, onSite].map(num);
  const rateChanged = !!service && next.some((v, i) => v !== saved[i]);
  const rateReduced = !!service && next.some((v, i) => isNumberReduced(saved[i], v));
  const correctable = useRateCorrectable('service_rates', { enabled: rateReduced }).data ?? false;
  const needed = [...(workshop ? next.slice(0, 2) : []), ...(anySite ? [next[2]] : [])];
  const rateMissing = needed.some((v) => v <= 0);

  const scopeOptions = FULFILLMENT_SCOPE_OPTIONS.map((o) => ({ value: o.value, label: t(o.labelKey) }));
  const scopeField = (
    <FormSelect<Form> name="fulfillmentScope" label={t('servicesPage.type.scope')} options={scopeOptions} />
  );
  const unitField = <FormSelect<Form> name="unitType" label={t('servicesPage.fields.unitType')} options={serviceUnitOptions} />;

  const onSubmit = async (data: Form) => {
    const taken = !category && categories.some((c) => c.name.trim().toLowerCase() === data.itemName?.trim().toLowerCase());
    if (!category && (!data.itemName?.trim() || taken)) {
      form.setError('itemName', { message: t(taken ? 'servicesPage.category.exists' : 'servicesPage.category.nameRequired') });
      return;
    }
    const problem = variantProblem(category, data.variantName, service);
    if (problem) {
      form.setError('variantName', { message: t(`servicesPage.type.problem.${problem}`) });
      return;
    }
    const payload = { ...data, itemName: category?.name ?? data.itemName };
    if (service) {
      const res = await update.mutateAsync({
        // Tizim tuzgan nom yuborilmaydi — server uni kategoriya va turiga moslaydi.
        ...payload,
        name: service.autoNamed && !data.name?.trim() ? undefined : data.name,
        rateEffectiveFrom: rateEffectiveValue(effective),
      });
      rateToast(res.rateChange);
    } else {
      await create.mutateAsync(payload);
    }
    onClose();
  };

  const extras = [
    workshop && express ? t('servicesPage.fields.expressPriceShort', { price: formatMoney(num(express)) }) : null,
    scope === 'both' && onSitePrice ? t('servicesPage.fields.onSitePriceShort', { price: formatMoney(num(onSitePrice)) }) : null,
  ].filter(Boolean);

  return (
    <FormDialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={t(service ? 'servicesPage.type.editTitle' : category ? 'servicesPage.type.newTitle' : 'servicesPage.category.newTitle')}
      form={form}
      onSubmit={onSubmit}
      isSubmitting={create.isPending || update.isPending}
      submitLabel={t('common.actions.save')}
      loadingLabel={t('common.actions.saving')}
      className="sm:max-w-md"
    >
      {category ? (
        <div className="space-y-1.5">
          <Label htmlFor="service-category">{t('servicesPage.category.label')}</Label>
          <Select value={category.key} onValueChange={setKey}>
            <SelectTrigger id="service-category" className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {categories.map((c) => (
                <SelectItem key={c.key} value={c.key}>
                  {c.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      ) : (
        <>
          <FormInput<Form>
            name="itemName"
            label={t('servicesPage.category.name')}
            placeholder={t('servicesPage.category.namePlaceholder')}
          />
          <ItemKindPicker />
          <div className="grid gap-3 sm:grid-cols-2">
            {unitField}
            {scopeField}
          </div>
        </>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        <FormInput<Form>
          name="variantName"
          label={t(category ? 'servicesPage.type.label' : 'servicesPage.fields.variantName')}
          placeholder={t('servicesPage.fields.variantNamePlaceholder')}
        />
        <FormInput<Form> name="pricePerUnit" label={t('servicesPage.type.price', { unit })} money />
      </div>

      <div>
        <ServiceFormFold
          title={t(category ? 'servicesPage.type.morePrices' : 'servicesPage.type.otherPrices')}
          summary={extras.length ? extras.join(' · ') : category ? t(`servicesPage.scopes.${scope}`) : undefined}
          fields={['expressPricePerUnit', 'onSitePricePerUnit', 'unitType', 'fulfillmentScope']}
        >
          {category ? (
            <div className="grid gap-3 sm:grid-cols-2">
              {unitField}
              {scopeField}
            </div>
          ) : null}
          {workshop ? (
            <FormInput<Form>
              name="expressPricePerUnit"
              label={t('servicesPage.fields.expressPrice')}
              hint={t('servicesPage.type.emptySame')}
              money
            />
          ) : null}
          {scope === 'both' ? (
            <FormInput<Form>
              name="onSitePricePerUnit"
              label={t('servicesPage.fields.onSitePrice')}
              hint={t('servicesPage.type.emptySame')}
              money
            />
          ) : null}
        </ServiceFormFold>

        <ServiceFormFold
          title={t('servicesPage.fields.workerRates')}
          summary={rateMissing ? t('payrollSettings.rateNotSet') : needed.map((v) => formatMoney(v)).join(' · ')}
          warn={rateMissing}
          fields={['washerRate', 'packagerRate', 'onSiteWasherRate']}
        >
          <p className="text-xs text-muted-foreground">{t('servicesPage.fields.workerRatesHint', { unit })}</p>
          <div className="grid gap-3 sm:grid-cols-2">
            {workshop ? (
              <>
                <FormInput<Form> name="washerRate" label={t('payrollSettings.washer')} money />
                <FormInput<Form> name="packagerRate" label={t('payrollSettings.packager')} money />
              </>
            ) : null}
            {anySite ? <FormInput<Form> name="onSiteWasherRate" label={t('roles.on_site_washer')} money /> : null}
          </div>
          {rateChanged ? (
            <RateEffectivePicker value={effective} onChange={setEffective} reduction={rateReduced} correctable={correctable} />
          ) : null}
        </ServiceFormFold>

        {!category && workshop ? (
          <ServiceFormFold title={t('serviceAddons.title')} fields={['addons']}>
            <p className="text-xs text-muted-foreground">{t('serviceAddons.hint')}</p>
            <ServiceAddonsFields unit={unit} />
          </ServiceFormFold>
        ) : null}

        <ServiceFormFold
          title={t('servicesPage.type.texts')}
          fields={['description', 'name', 'nameRu', 'nameEn', 'variantNameRu', 'variantNameEn', 'descriptionRu', 'descriptionEn']}
        >
          <FormTextarea<Form>
            name="description"
            label={t('servicesPage.fields.description')}
            hint={t('servicesPage.fields.descriptionHint')}
            placeholder={t('servicesPage.fields.descriptionPlaceholder')}
          />
          <FormInput<Form>
            name="name"
            label={t('servicesPage.type.reportName')}
            hint={t('servicesPage.type.reportNameHint')}
            placeholder={service?.autoNamed ? service.name : undefined}
          />
          {(['Ru', 'En'] as const).map((L) => (
            <div key={L} className="space-y-3 border-t border-border/70 pt-3">
              <p className="text-xs font-semibold text-muted-foreground">{t(`servicesPage.translations.lang${L}`)}</p>
              <FormInput<Form> name={`variantName${L}`} label={t('servicesPage.type.label')} />
              <FormTextarea<Form> name={`description${L}`} label={t('servicesPage.fields.description')} />
            </div>
          ))}
        </ServiceFormFold>
      </div>

      {service ? (
        <FormSelect<Form>
          name="isActive"
          label={t('common.fields.status')}
          options={[
            { value: 'true', label: t('common.status.active') },
            { value: 'false', label: t('common.status.inactive') },
          ]}
        />
      ) : null}
    </FormDialog>
  );
}
