import { useEffect } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { Controller, useFieldArray, useFormContext, useWatch } from 'react-hook-form';
import { FormInput, FormSelect } from '@/components/forms';
import { serviceKindOf } from '@/components/illustrations/service-kind';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useTranslation } from '@/i18n';
import { useLabels } from '@/i18n/useLabels';
import { cn } from '@/lib/utils';
import { useCompanyBranding } from '@/modules/companies/hooks/useCompanyBranding';
import {
  ADDON_LEGS,
  SERVICE_ADDONS_MAX,
  addonPresets,
  isWorkshopLeg,
  sameAddonName,
  type CreateServiceFormData,
} from '@/modules/services';

/**
 * Kategoriyaning qo'shimcha ishlari: odatiylari bir bosishda qo'shiladi, har
 * birida to'rtta savol — qachon, kimga, mijozga narxi va xodimga haqi.
 */
export function ServiceAddonsFields({ unit, unitType }: { unit: string; unitType: string }) {
  const { t } = useTranslation();
  const { control } = useFormContext<CreateServiceFormData>();
  const { fields, append, remove } = useFieldArray({ control, name: 'addons', keyName: 'rowKey' });
  const rows = useWatch({ control, name: 'addons' }) ?? [];
  const [kind, itemName] = useWatch({ control, name: ['itemKind', 'itemName'] });
  const presets = addonPresets(serviceKindOf(kind, itemName ?? '')).filter((p) => !rows.some((r) => sameAddonName(r?.name ?? '', p.name)));
  const full = fields.length >= SERVICE_ADDONS_MAX;
  const add = (name: string, leg: (typeof ADDON_LEGS)[number]) =>
    append(
      // Sexdagi ish ham: dazmol hammaga kerak emas, «Har doim» ni rahbar o'zi tanlaydi.
      { name, leg, always: 'no', per: 'unit', price: '', pay: '' },
      { focusName: `addons.${fields.length}.${name ? 'pay' : 'name'}` },
    );
  return (
    <div className="space-y-3">
      {fields.map((f, i) => (
        <WorkFields key={f.rowKey} index={i} unit={unit} unitType={unitType} onRemove={() => remove(i)} />
      ))}
      {full ? null : (
        <div className="flex flex-wrap gap-2">
          {presets.map((p) => (
            <Button key={p.name} type="button" size="sm" variant="outline" onClick={() => add(p.name, p.leg)}>
              <Plus className="size-4" />
              {p.name}
            </Button>
          ))}
          <Button type="button" size="sm" variant="outline" onClick={() => add('', 'after_wash')}>
            <Plus className="size-4" />
            {t(presets.length ? 'serviceAddons.other' : 'serviceAddons.add')}
          </Button>
        </div>
      )}
    </div>
  );
}

function WorkFields({
  index,
  unit,
  unitType,
  onRemove,
}: {
  index: number;
  unit: string;
  unitType: string;
  onRemove: () => void;
}) {
  const { t } = useTranslation();
  const { serviceUnits } = useLabels();
  const { control, setValue } = useFormContext<CreateServiceFormData>();
  const row = useWatch({ control, name: `addons.${index}` });
  const workshop = isWorkshopLeg(row?.leg ?? 'pickup');
  // «Odatda» — faqat sexdagi ishda; bosqich haydovchiga o'tsa tanlov bo'sh qolmasin.
  const misplaced = !workshop && row?.always === 'usual';
  useEffect(() => {
    if (misplaced) setValue(`addons.${index}.always`, 'no');
  }, [misplaced, index, setValue]);
  // Dona narxi faqat «Alohida qator» hisobida (server ham rad etadi); donalab
  // yuviladigan buyumda birlikning o'zi dona — tanlov ortiqcha.
  const { data: branding } = useCompanyBranding();
  const choosePer = unitType !== 'piece' && branding?.addonPricing?.mode === 'separate';
  const per = (u: string) => t('serviceAddons.perUnit', { unit: u });
  // Olti katak: beshta maydon va o'chirish — keng oynada ikki tekis qator.
  return (
    <div
      className="grid items-start gap-x-3 gap-y-4 rounded-lg border border-border p-4 sm:grid-cols-2 lg:grid-cols-3"
      data-addon={row?.name}
    >
      <FormInput<CreateServiceFormData> name={`addons.${index}.name`} label={t('serviceAddons.name')} />
      <FormSelect<CreateServiceFormData>
        name={`addons.${index}.leg`}
        label={t('serviceAddons.leg')}
        options={ADDON_LEGS.map((leg) => ({ value: leg, label: t(`serviceAddons.legs.${leg}`) }))}
      />
      <FormSelect<CreateServiceFormData>
        name={`addons.${index}.always`}
        label={t('serviceAddons.when')}
        options={[
          { value: 'yes', label: t('serviceAddons.always') },
          ...(workshop ? [{ value: 'usual', label: t('serviceAddons.usual') }] : []),
          { value: 'no', label: t('serviceAddons.onRequest') },
        ]}
      />
      {row?.always === 'yes' ? (
        <div className="space-y-2">
          <Label htmlFor={`addon-price-${index}`}>{t('serviceAddons.price')}</Label>
          <Input id={`addon-price-${index}`} disabled value={t('serviceAddons.included')} />
        </div>
      ) : (
        <div className={cn('grid gap-1.5', choosePer && 'grid-cols-[minmax(0,1fr)_5.25rem]')}>
          <FormInput<CreateServiceFormData>
            name={`addons.${index}.price`}
            label={t('serviceAddons.price')}
            // Katak tor: birlik yonidagi tanlovda, qo'shimcha yozuv raqamni yopib qo'yardi.
            suffix={choosePer ? undefined : per(unit)}
            money
          />
          {choosePer ? (
            <Controller
              control={control}
              name={`addons.${index}.per`}
              render={({ field }) => (
                <Select value={field.value} onValueChange={field.onChange}>
                  <SelectTrigger className="mt-6 px-3" aria-label={t('serviceAddons.per')}>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="unit">{unit}</SelectItem>
                    <SelectItem value="piece">{serviceUnits.piece}</SelectItem>
                  </SelectContent>
                </Select>
              )}
            />
          ) : null}
        </div>
      )}
      <FormInput<CreateServiceFormData>
        name={`addons.${index}.pay`}
        label={t(workshop ? 'serviceAddons.payWorker' : 'serviceAddons.payDriver')}
        suffix={per(workshop ? unit : serviceUnits.piece)}
        money
      />
      <Button
        type="button"
        variant="ghost"
        onClick={onRemove}
        className="justify-self-end text-muted-foreground hover:bg-destructive/10 hover:text-destructive sm:mt-[1.625rem]"
      >
        <Trash2 className="size-4" />
        {t('serviceAddons.remove')}
      </Button>
    </div>
  );
}
