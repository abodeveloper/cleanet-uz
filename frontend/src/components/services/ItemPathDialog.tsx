import { useState, type ReactNode } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { SlidersHorizontal } from 'lucide-react';
import { useForm, useWatch } from 'react-hook-form';
import { ChoiceRow, InfoCallout } from '@/components/common';
import { FormDialog, FormInput } from '@/components/forms';
import { DryingTimeFields } from '@/components/services/DryingTimeFields';
import { Button } from '@/components/ui/button';
import { Switch } from '@/components/ui/switch';
import { useTranslation } from '@/i18n';
import { useLabels } from '@/i18n/useLabels';
import {
  categoryFormValues,
  dryParts,
  serviceCategorySchema,
  useUpdateServiceCategory,
  type AddonLeg,
  type ServiceCategory,
  type ServiceCategoryFormData,
} from '@/modules/services';

const MODES = ['yes', 'usual', 'no'] as const;
/** Quritish yoqilganda taklif qilinadigan vaqt — rahbar o'zgartiradi. */
const DEFAULT_DRYING_MINUTES = 180;

function PathStep({ n, title, hint, action, children }: { n: number; title: string; hint?: string; action?: ReactNode; children?: ReactNode }) {
  return (
    <li className="flex gap-3" data-step={title}>
      <span className="flex size-7 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-semibold tabular-nums">{n}</span>
      <div className="min-w-0 flex-1 space-y-2.5">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 pt-0.5">
            <p className="text-sm font-medium">{title}</p>
            {hint ? <p className="mt-0.5 text-sm text-muted-foreground">{hint}</p> : null}
          </div>
          {action}
        </div>
        {children}
      </div>
    </li>
  );
}

/**
 * Bitta buyum turining sexdagi yo'li (maket: `2026-12-20-sex-4-yol-sozlash`).
 * Saqlash — kategoriyaning o'z so'rovi, shuning uchun forma ham o'shaniki;
 * narx, haq va yangi ish qo'shish to'liq oynada qoladi (`onFull`).
 */
export function ItemPathDialog({ category, onClose, onFull }: { category: ServiceCategory; onClose: () => void; onFull: () => void }) {
  const { t } = useTranslation();
  const { serviceUnits } = useLabels();
  const update = useUpdateServiceCategory();
  const unit = serviceUnits[category.types[0].unitType] ?? category.types[0].unitType;
  const form = useForm<ServiceCategoryFormData>({
    resolver: zodResolver(serviceCategorySchema),
    defaultValues: categoryFormValues(category),
  });
  const rows = useWatch({ control: form.control, name: 'addons' }) ?? [];
  const [dries, setDries] = useState(category.types.some((s) => s.dryingMinutes));
  const setDrying = (on: boolean) => {
    setDries(on);
    const parts = dryParts(on ? (category.types.find((s) => s.dryingMinutes)?.dryingMinutes ?? DEFAULT_DRYING_MINUTES) : null);
    form.setValue('dryHours', parts.dryHours, { shouldDirty: true });
    form.setValue('dryMinutes', parts.dryMinutes, { shouldDirty: true });
  };
  const works = (leg: AddonLeg) =>
    rows
      .map((row, index) => ({ row, index }))
      .filter((x) => x.row.leg === leg)
      .map(({ row, index }) => ({
        key: `work-${index}`,
        title: row.name,
        body: (
          <div className="space-y-2" role="radiogroup" aria-label={row.name}>
            {MODES.map((mode) => (
              <ChoiceRow
                key={mode}
                checked={row.always === mode}
                title={t(`washLines.path.modes.${mode}.title`)}
                hint={t(`washLines.path.modes.${mode}.hint`)}
                onSelect={() => {
                  // Narx ichida edi — endi alohida narxi kerak, 0 jim saqlanmasin.
                  if (row.always === 'yes' && mode !== 'yes' && !Number(row.price)) form.setValue(`addons.${index}.price`, '');
                  form.setValue(`addons.${index}.always`, mode, { shouldDirty: true, shouldValidate: form.formState.isSubmitted });
                }}
              />
            ))}
            {row.always !== 'yes' && category.addons[index]?.always ? (
              <div className="pt-1">
                <FormInput<ServiceCategoryFormData>
                  name={`addons.${index}.price`}
                  label={t('serviceAddons.price')}
                  suffix={t('serviceAddons.perUnit', { unit })}
                  money
                />
              </div>
            ) : null}
          </div>
        ),
      }));
  const steps: { key: string; title: string; hint?: string; action?: ReactNode; body?: ReactNode }[] = [
    ...works('before_wash'),
    { key: 'wash', title: t('washLines.job.wash'), hint: t('washLines.path.alwaysDone') },
    {
      key: 'dry',
      title: t('servicesPage.category.drying'),
      hint: t(dries ? 'washLines.path.dryingOn' : 'washLines.path.dryingOff'),
      action: <Switch checked={dries} onCheckedChange={setDrying} aria-label={t('servicesPage.category.drying')} className="mt-1" />,
      body: dries ? <DryingTimeFields /> : null,
    },
    ...works('after_wash'),
    { key: 'pack', title: t('washLines.job.pack'), hint: t('washLines.path.alwaysDone') },
  ];
  return (
    <FormDialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={t('washLines.path.title', { name: category.name })}
      form={form}
      onSubmit={async (data) => {
        await update.mutateAsync({ key: category.key, data });
        onClose();
      }}
      isSubmitting={update.isPending}
      submitLabel={t('common.actions.save')}
      loadingLabel={t('common.actions.saving')}
      className="sm:max-w-xl"
      footerStart={
        <Button type="button" variant="ghost" className="max-sm:w-full" onClick={onFull}>
          <SlidersHorizontal className="size-4" />
          {t('washLines.path.full')}
        </Button>
      }
    >
      {category.addonsMixed ? <InfoCallout tone="warning">{t('servicesPage.category.addonsMixed')}</InfoCallout> : null}
      <ol className="space-y-5">
        {steps.map((s, i) => (
          <PathStep key={s.key} n={i + 1} title={s.title} hint={s.hint} action={s.action}>
            {s.body}
          </PathStep>
        ))}
      </ol>
    </FormDialog>
  );
}
