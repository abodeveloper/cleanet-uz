import { Plus, Trash2 } from 'lucide-react';
import { useFieldArray, useFormContext } from 'react-hook-form';
import { FormInput, FormSelect } from '@/components/forms';
import { Button } from '@/components/ui/button';
import { useTranslation } from '@/i18n';
import { ADDON_LEGS, SERVICE_ADDONS_MAX, type CreateServiceFormData } from '@/modules/services';

// Nomi hamma tilda o'zbekcha lotin: katalog matni shunday saqlanadi, mijozga
// tarjimani server lug'ati beradi (`localizedAddonName`).
const PRESETS = [
  { key: 'collect', leg: 'pickup' },
  { key: 'lay', leg: 'delivery' },
] as const;

/** Xizmat formasidagi qo'shimchalar: nomi, birlikka narxi va kim bajarishi. */
export function ServiceAddonsFields({ unit }: { unit: string }) {
  const { t } = useTranslation();
  const { control } = useFormContext<CreateServiceFormData>();
  const { fields, append, remove } = useFieldArray({ control, name: 'addons', keyName: 'rowKey' });
  const names = fields.map((f) => f.name);
  return (
    <div className="space-y-3">
      {fields.map((f, i) => (
        <div key={f.rowKey} className="space-y-2 rounded-lg border border-border/70 bg-background p-3">
          <div className="flex items-end gap-2">
            <div className="min-w-0 flex-1">
              <FormInput<CreateServiceFormData> name={`addons.${i}.name`} label={t('serviceAddons.name')} />
            </div>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label={t('common.actions.delete')}
              className="text-destructive"
              onClick={() => remove(i)}
            >
              <Trash2 className="size-4" />
            </Button>
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            <FormInput<CreateServiceFormData>
              name={`addons.${i}.price`}
              label={t('serviceAddons.price', { unit })}
              money
            />
            <FormSelect<CreateServiceFormData>
              name={`addons.${i}.leg`}
              label={t('serviceAddons.leg')}
              options={ADDON_LEGS.map((leg) => ({ value: leg, label: t(`serviceAddons.legs.${leg}`) }))}
            />
          </div>
        </div>
      ))}
      {fields.length < SERVICE_ADDONS_MAX ? (
        <div className="flex flex-wrap gap-2">
          {PRESETS.filter((p) => !names.includes(t(`serviceAddons.presets.${p.key}`))).map((p) => (
            <Button
              key={p.key}
              type="button"
              size="sm"
              variant="outline"
              onClick={() => append({ name: t(`serviceAddons.presets.${p.key}`), price: '', leg: p.leg })}
            >
              <Plus className="size-3.5" />
              {t(`serviceAddons.presets.${p.key}`)}
            </Button>
          ))}
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={() => append({ name: '', price: '', leg: 'delivery' })}
          >
            <Plus className="size-3.5" />
            {t('serviceAddons.other')}
          </Button>
        </div>
      ) : null}
    </div>
  );
}
