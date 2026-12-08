import { Plus, X } from 'lucide-react';
import { useFieldArray, useFormContext, useWatch } from 'react-hook-form';
import { FormInput, FormSelect } from '@/components/forms';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useTranslation } from '@/i18n';
import { useLabels } from '@/i18n/useLabels';
import { ADDON_LEGS, SERVICE_ADDONS_MAX, isWorkshopLeg, sameAddonName, type CreateServiceFormData } from '@/modules/services';

// Nomi hamma tilda o'zbekcha lotin: katalog matni shunday saqlanadi, mijozga
// tarjimani server lug'ati beradi (`localizedAddonName`).
const PRESETS = [
  { name: 'Yig‘ib olish', leg: 'pickup' },
  { name: 'Chang qoqish', leg: 'before_wash' },
  { name: 'Dazmol', leg: 'after_wash' },
  { name: 'Solib berish', leg: 'delivery' },
  { name: 'Ilish', leg: 'delivery' },
] as const;

/**
 * Kategoriyaning qo'shimcha ishlari: odatiylari bir bosishda qo'shiladi, har
 * birida to'rtta savol — qachon, kimga, mijozga narxi va xodimga haqi.
 */
export function ServiceAddonsFields({ unit }: { unit: string }) {
  const { t } = useTranslation();
  const { control } = useFormContext<CreateServiceFormData>();
  const { fields, append, remove } = useFieldArray({ control, name: 'addons', keyName: 'rowKey' });
  const rows = useWatch({ control, name: 'addons' }) ?? [];
  const full = fields.length >= SERVICE_ADDONS_MAX;
  const add = (name: string, leg: (typeof ADDON_LEGS)[number]) =>
    append(
      // Sexdagi ish odatda shu buyumda doim qilinadi, uydagisini mijoz so'raydi.
      { name, leg, always: isWorkshopLeg(leg) ? 'yes' : 'no', price: '', pay: '' },
      { focusName: `addons.${fields.length}.${name ? 'pay' : 'name'}` },
    );
  return (
    <div className="space-y-3">
      {fields.map((f, i) => (
        <WorkFields key={f.rowKey} index={i} unit={unit} onRemove={() => remove(i)} />
      ))}
      {full ? null : (
        <div className="flex flex-wrap gap-2">
          {PRESETS.filter((p) => !rows.some((r) => sameAddonName(r?.name ?? '', p.name))).map((p) => (
            <Button key={p.name} type="button" size="sm" variant="outline" onClick={() => add(p.name, p.leg)}>
              <Plus className="size-4" />
              {p.name}
            </Button>
          ))}
          <Button type="button" size="sm" variant="outline" onClick={() => add('', 'after_wash')}>
            <Plus className="size-4" />
            {t('serviceAddons.other')}
          </Button>
        </div>
      )}
    </div>
  );
}

function WorkFields({ index, unit, onRemove }: { index: number; unit: string; onRemove: () => void }) {
  const { t } = useTranslation();
  const { serviceUnits } = useLabels();
  const { control } = useFormContext<CreateServiceFormData>();
  const row = useWatch({ control, name: `addons.${index}` });
  const workshop = isWorkshopLeg(row?.leg ?? 'pickup');
  return (
    <div className="grid gap-3 rounded-lg border border-border p-3 sm:grid-cols-2" data-addon={row?.name}>
      <div className="flex items-end gap-2 sm:col-span-2">
        <div className="min-w-0 flex-1">
          <FormInput<CreateServiceFormData> name={`addons.${index}.name`} label={t('serviceAddons.name')} />
        </div>
        <button
          type="button"
          aria-label={t('common.actions.delete')}
          onClick={onRemove}
          className="flex size-11 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
        >
          <X className="size-4" />
        </button>
      </div>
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
          { value: 'no', label: t('serviceAddons.onRequest') },
        ]}
      />
      {row?.always === 'yes' ? (
        <div className="space-y-2">
          <Label htmlFor={`addon-price-${index}`}>{t('serviceAddons.price', { unit })}</Label>
          <Input id={`addon-price-${index}`} disabled value={t('serviceAddons.included')} />
        </div>
      ) : (
        <FormInput<CreateServiceFormData> name={`addons.${index}.price`} label={t('serviceAddons.price', { unit })} money />
      )}
      <FormInput<CreateServiceFormData>
        name={`addons.${index}.pay`}
        label={t(workshop ? 'serviceAddons.payWorker' : 'serviceAddons.payDriver', {
          unit: workshop ? unit : serviceUnits.piece,
        })}
        money
      />
    </div>
  );
}
