import { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm, useWatch } from 'react-hook-form';
import { FormDialog, FormInput, FormSelect, FormTextarea } from '@/components/forms';
import { RateEffectivePicker } from '@/components/payroll/RateEffectivePicker';
import { useRateChangeToast } from '@/components/payroll/PendingRateChanges';
import { ItemKindPicker } from '@/components/services/ItemKindPicker';
import { ServiceAddonsFields } from '@/components/services/ServiceAddonsFields';
import { ScopePicker } from '@/components/services/ScopePicker';
import { ServiceFormSection } from '@/components/services/ServiceFormSection';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { useTranslation } from '@/i18n';
import { useLabels } from '@/i18n/useLabels';
import { toNumberValue } from '@/lib/number-format';
import { cn } from '@/lib/utils';
import {
  DEFAULT_RATE_EFFECTIVE,
  isNumberReduced,
  rateEffectiveValue,
  useRateCorrectable,
  type RateEffectiveState,
} from '@/modules/payroll';
import {
  updateServiceSchema,
  useCreateService,
  useUpdateService,
  variantParts,
  variantProblem,
  type CatalogService,
  type ServiceCategory,
  type UpdateServiceFormData,
} from '@/modules/services';

type Form = UpdateServiceFormData;

/** Kam kerak bo'ladigan matnlar — to'ldirilgan yoki xatosi bor bo'lsa ochiq turadi. */
const TEXT_FIELDS = ['name', 'sizeNameRu', 'sizeNameEn', 'typeNameRu', 'typeNameEn', 'descriptionRu', 'descriptionEn'] as const;
const hasTexts = (s: CatalogService) =>
  !s.autoNamed || [s.translations?.ru, s.translations?.en].some((x) => x?.variantName || x?.description);

/** 0 tarif «belgilanmagan» degani — formada bo'sh ko'rsatiladi. */
const rateValue = (v: string | undefined) => (Number(v) > 0 ? String(v) : '');

function defaultsOf(category: ServiceCategory | null, service: CatalogService | null): Form {
  // Yangi tur birlik, doira va ishchi haqini kategoriyadagi birinchi turdan oladi.
  const parts = variantParts(service);
  // Eski yozuvda tarjima butun nomniki — nom qaysi maydonga tushsa, o'shanga.
  const partText = (lang: 'ru' | 'en', part: 'size' | 'type') => {
    const tr = service?.translations?.[lang];
    const legacy = !service?.sizeName && !service?.typeName && parts[part] ? tr?.variantName : null;
    return tr?.[`${part}Name`] ?? legacy ?? '';
  };
  const like = service ?? category?.types[0] ?? null;
  return {
    // Rahbar o'zi yozgan nomgina ko'rinadi; tizim tuzgani o'zgarishga ergashadi.
    name: service && !service.autoNamed ? service.name : '',
    sizeName: parts.size,
    typeName: parts.type,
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
    sizeNameRu: partText('ru', 'size'),
    typeNameRu: partText('ru', 'type'),
    descriptionRu: service?.translations?.ru?.description ?? '',
    nameEn: service?.translations?.en?.name ?? '',
    itemNameEn: service?.translations?.en?.itemName ?? '',
    sizeNameEn: partText('en', 'size'),
    typeNameEn: partText('en', 'type'),
    descriptionEn: service?.translations?.en?.description ?? '',
    isActive: service && !service.isActive ? 'false' : 'true',
    // Mavjud kategoriyada qo'shimchalar kategoriyaniki — bu forma yubormaydi.
    ...(category ? {} : { addons: [] }),
  };
}

/**
 * Bitta oyna uch holatga: yangi kategoriya (birinchi narxi bilan), kategoriyaga
 * yangi tur, turni tahrirlash. Hammasi ochiq bo'limlarda; faqat tarjima va
 * hisobotdagi nom so'ralganda ochiladi.
 */
export function ServiceTypeDialog({
  categories,
  category: initial,
  service,
  onClose,
  onDelete,
}: {
  categories: ServiceCategory[];
  /** `null` — yangi kategoriya. */
  category: ServiceCategory | null;
  service: CatalogService | null;
  onClose: () => void;
  /** Faqat tahrirda — ro'yxatda savatcha turmaydi. */
  onDelete?: () => void;
}) {
  const { t } = useTranslation();
  const { serviceUnits, serviceUnitOptions } = useLabels();
  const [key, setKey] = useState(initial?.key ?? null);
  const category = key ? (categories.find((c) => c.key === key) ?? initial) : null;
  const [textsOpen, setTextsOpen] = useState(() => Boolean(service && hasTexts(service)));
  const create = useCreateService();
  const update = useUpdateService(service?.id ?? '');
  const rateToast = useRateChangeToast();
  const [effective, setEffective] = useState<RateEffectiveState>(DEFAULT_RATE_EFFECTIVE);
  const form = useForm<Form>({ resolver: zodResolver(updateServiceSchema), defaultValues: defaultsOf(initial, service) });
  const [unitType, scope, washer, packager, onSite, isActive] = useWatch({
    control: form.control,
    name: ['unitType', 'fulfillmentScope', 'washerRate', 'packagerRate', 'onSiteWasherRate', 'isActive'],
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

  const variantFields = (
    <>
      <FormInput<Form> name="sizeName" label={t('servicesPage.type.size')} placeholder={t('servicesPage.grid.placeholder.sizes')} />
      <FormInput<Form> name="typeName" label={t('servicesPage.type.label')} placeholder={t('servicesPage.grid.placeholder.types')} />
    </>
  );

  const onSubmit = async (data: Form) => {
    const taken = !category && categories.some((c) => c.name.trim().toLowerCase() === data.itemName?.trim().toLowerCase());
    if (!category && (!data.itemName?.trim() || taken)) {
      form.setError('itemName', { message: t(taken ? 'servicesPage.category.exists' : 'servicesPage.category.nameRequired') });
      return;
    }
    const problem = variantProblem(category, data, service);
    if (problem) {
      form.setError('typeName', { message: t(`servicesPage.type.problem.${problem}`) });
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

  const errors = form.formState.errors;
  const showTexts = textsOpen || TEXT_FIELDS.some((f) => errors[f]);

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
      className="sm:max-w-2xl lg:max-w-4xl"
      footerStart={
        service && onDelete ? (
          <Button type="button" variant="ghost" className="text-destructive hover:bg-destructive/10 hover:text-destructive max-sm:w-full" onClick={onDelete}>
            <Trash2 className="size-4" />
            {t('common.actions.delete')}
          </Button>
        ) : undefined
      }
    >
      <div>
        <ServiceFormSection title={t('servicesPage.category.label')}>
          {category ? (
            <div className="grid gap-3 lg:grid-cols-3">
              <div className="space-y-2">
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
              {variantFields}
            </div>
          ) : (
            <>
              <div className="grid gap-3 lg:grid-cols-3">
                <FormInput<Form>
                  name="itemName"
                  label={t('servicesPage.category.name')}
                  placeholder={t('servicesPage.category.namePlaceholder')}
                />
                {variantFields}
              </div>
              <ItemKindPicker />
            </>
          )}
        </ServiceFormSection>

        <ServiceFormSection title={t('servicesPage.type.scope')}>
          <ScopePicker value={scope} onChange={(v) => form.setValue('fulfillmentScope', v, { shouldDirty: true })} />
        </ServiceFormSection>

        <ServiceFormSection title={t('servicesPage.sections.price')} hint={workshop ? t('servicesPage.type.pricesHint') : undefined}>
          <div className="grid gap-3 sm:grid-cols-2">
            <FormInput<Form> name="pricePerUnit" label={t('servicesPage.type.price', { unit })} money />
            <FormSelect<Form> name="unitType" label={t('servicesPage.fields.unitType')} options={serviceUnitOptions} />
            {workshop ? <FormInput<Form> name="expressPricePerUnit" label={t('servicesPage.type.expressPrice')} money /> : null}
            {scope === 'both' ? <FormInput<Form> name="onSitePricePerUnit" label={t('servicesPage.type.onSitePrice')} money /> : null}
          </div>
        </ServiceFormSection>

        <ServiceFormSection title={t('servicesPage.fields.workerRates')} hint={t('servicesPage.type.ratesHint', { unit })}>
          <div className={cn('grid gap-3', workshop && anySite ? 'sm:grid-cols-3' : 'sm:grid-cols-2')}>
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
        </ServiceFormSection>

        {!category && workshop ? (
          <ServiceFormSection title={t('serviceAddons.works')} hint={t('serviceAddons.worksHint')}>
            <ServiceAddonsFields unit={unit} unitType={unitType} />
          </ServiceFormSection>
        ) : null}

        <ServiceFormSection title={t('servicesPage.fields.description')} hint={t('servicesPage.type.descriptionHint')}>
          <FormTextarea<Form>
            name="description"
            label={t('servicesPage.fields.description')}
            placeholder={t('servicesPage.fields.descriptionPlaceholder')}
            className="[&_label]:sr-only"
          />
          {showTexts ? (
            <div className="space-y-3">
              <FormInput<Form>
                name="name"
                label={t('servicesPage.type.reportName')}
                hint={t('servicesPage.type.reportNameHint')}
                placeholder={service?.autoNamed ? service.name : undefined}
              />
              {(['Ru', 'En'] as const).map((L) => (
                <div key={L} className="space-y-3">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <FormInput<Form> name={`sizeName${L}`} label={`${t('servicesPage.type.size')} · ${t(`servicesPage.translations.lang${L}`)}`} />
                    <FormInput<Form> name={`typeName${L}`} label={`${t('servicesPage.type.label')} · ${t(`servicesPage.translations.lang${L}`)}`} />
                  </div>
                  <FormTextarea<Form>
                    name={`description${L}`}
                    label={`${t('servicesPage.fields.description')} · ${t(`servicesPage.translations.lang${L}`)}`}
                  />
                </div>
              ))}
            </div>
          ) : (
            <Button type="button" size="sm" variant="ghost" className="-ml-2 text-primary hover:text-primary" onClick={() => setTextsOpen(true)}>
              <Plus className="size-4" />
              {t('servicesPage.type.addTexts')}
            </Button>
          )}
        </ServiceFormSection>

        {service ? (
          <ServiceFormSection title={t('servicesPage.type.activeTitle')} hint={t('servicesPage.type.activeHint')}>
            <Switch
              checked={isActive === 'true'}
              onCheckedChange={(on) => form.setValue('isActive', on ? 'true' : 'false', { shouldDirty: true })}
              aria-label={t('servicesPage.type.activeTitle')}
            />
          </ServiceFormSection>
        ) : null}
      </div>
    </FormDialog>
  );
}
