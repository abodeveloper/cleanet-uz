import { Plus, X } from 'lucide-react';
import { useFieldArray, useFormContext } from 'react-hook-form';
import { FormInput, FormSelect } from '@/components/forms';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { useTranslation } from '@/i18n';
import { cn } from '@/lib/utils';
import { ADDON_LEGS, SERVICE_ADDONS_MAX, sameAddonName, type CreateServiceFormData } from '@/modules/services';

// Nomi hamma tilda o'zbekcha lotin: katalog matni shunday saqlanadi, mijozga
// tarjimani server lug'ati beradi (`localizedAddonName`).
const PRESETS = [
  { key: 'collect', leg: 'pickup' },
  { key: 'lay', leg: 'delivery' },
] as const;

/** Sarlavhasiz maydon: yorlig'i ekran o'quvchiga qoladi, ko'rinishi bir qator. */
const BARE = '[&_label]:sr-only space-y-1';

/**
 * Qo'shimchalar: ikkita odatiysi belgilab, yonida narxi yoziladi; boshqasi —
 * nomi, qachon bajarilishi va narxi bitta qatorda.
 */
export function ServiceAddonsFields({ unit }: { unit: string }) {
  const { t } = useTranslation();
  const { control } = useFormContext<CreateServiceFormData>();
  const { fields, append, remove } = useFieldArray({ control, name: 'addons', keyName: 'rowKey' });
  const presets = PRESETS.map((p) => ({ ...p, name: t(`serviceAddons.presets.${p.key}`) }));
  const isPreset = (name: string) => presets.some((p) => sameAddonName(p.name, name));
  const full = fields.length >= SERVICE_ADDONS_MAX;
  const price = (i: number) => (
    <div className="w-32 shrink-0">
      <FormInput<CreateServiceFormData> name={`addons.${i}.price`} label={t('serviceAddons.price', { unit })} money className={BARE} />
    </div>
  );
  return (
    <div className="space-y-2">
      {presets.map((p) => {
        // `defaultValues` dagi nom: rahbar yozgan shu nomli qo'shimcha ham shu qatorda.
        const i = fields.findIndex((f) => sameAddonName(f.name, p.name));
        const on = i >= 0;
        return (
          <div key={p.key} className="flex min-h-11 items-center gap-3" data-addon={p.key}>
            <label className="flex min-w-0 flex-1 cursor-pointer items-center gap-3">
              <Checkbox
                checked={on}
                disabled={!on && full}
                aria-label={p.name}
                onCheckedChange={() => (on ? remove(i) : append({ name: p.name, price: '', leg: p.leg }, { focusName: `addons.${fields.length}.price` }))}
              />
              <span className="min-w-0">
                <span className={cn('block text-sm', on && 'font-medium')}>{p.name}</span>
                <span className="block text-xs text-muted-foreground">{t(`serviceAddons.legs.${on ? fields[i].leg : p.leg}`)}</span>
              </span>
            </label>
            {on ? price(i) : null}
          </div>
        );
      })}
      {fields.map((f, i) =>
        // Qatorning O'Z nomi (qo'shilgan paytdagi): yozayotganda joyi almashmasin.
        isPreset(f.name) ? null : (
          <div key={f.rowKey} className="flex flex-wrap items-start gap-2 rounded-lg border border-border/70 p-3" data-addon="own">
            {/* Nomi o'z qatorida: to'rttasi bir qatorda bo'lsa «Mebelni su…» deb kesilardi. */}
            <div className="basis-full">
              <FormInput<CreateServiceFormData>
                name={`addons.${i}.name`}
                label={t('serviceAddons.name')}
                placeholder={t('serviceAddons.name')}
                className={BARE}
              />
            </div>
            <div className="min-w-0 flex-1 max-sm:basis-full">
              <FormSelect<CreateServiceFormData>
                name={`addons.${i}.leg`}
                label={t('serviceAddons.leg')}
                options={ADDON_LEGS.map((leg) => ({ value: leg, label: t(`serviceAddons.legs.${leg}`) }))}
                className={BARE}
              />
            </div>
            {price(i)}
            <button
              type="button"
              aria-label={t('common.actions.delete')}
              onClick={() => remove(i)}
              className="flex size-11 shrink-0 items-center justify-center rounded-md text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
            >
              <X className="size-4" />
            </button>
          </div>
        ),
      )}
      {full ? null : (
        <Button
          type="button"
          size="sm"
          variant="ghost"
          className="-ml-2 text-primary hover:text-primary"
          onClick={() => append({ name: '', price: '', leg: 'delivery' })}
        >
          <Plus className="size-4" />
          {t('serviceAddons.other')}
        </Button>
      )}
    </div>
  );
}
