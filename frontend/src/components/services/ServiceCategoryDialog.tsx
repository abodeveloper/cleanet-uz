import { zodResolver } from '@hookform/resolvers/zod';
import { Trash2 } from 'lucide-react';
import { Controller, useForm } from 'react-hook-form';
import { InfoCallout } from '@/components/common';
import { FormDialog, FormInput } from '@/components/forms';
import { DryingTimeFields } from '@/components/services/DryingTimeFields';
import { ItemKindPicker } from '@/components/services/ItemKindPicker';
import { ServiceAddonsFields } from '@/components/services/ServiceAddonsFields';
import { ServiceFormSection } from '@/components/services/ServiceFormSection';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useTranslation } from '@/i18n';
import { useLabels } from '@/i18n/useLabels';
import {
  categoryFormValues,
  serviceCategorySchema,
  useUpdateServiceCategory,
  useWashLines,
  type ServiceCategory,
  type ServiceCategoryFormData,
} from '@/modules/services';

/** Kategoriyaning umumiy qismi — hamma turiga birdan. Narxlar turning o'zida. */
export function ServiceCategoryDialog({
  category,
  onClose,
  onDelete,
}: {
  category: ServiceCategory;
  onClose: () => void;
  onDelete: () => void;
}) {
  const { t } = useTranslation();
  const { serviceUnits } = useLabels();
  const update = useUpdateServiceCategory();
  const first = category.types[0];
  const unit = serviceUnits[first.unitType] ?? first.unitType;
  const form = useForm<ServiceCategoryFormData>({
    resolver: zodResolver(serviceCategorySchema),
    defaultValues: categoryFormValues(category),
  });
  const workshop = category.types.some((s) => s.fulfillmentScope !== 'on_site');
  const lines = useWashLines(workshop).data?.lines ?? [];
  return (
    <FormDialog
      open
      onOpenChange={(open) => !open && onClose()}
      title={t('servicesPage.category.editTitle')}
      description={t('servicesPage.category.editHint', { count: category.types.length })}
      form={form}
      onSubmit={async (data) => {
        await update.mutateAsync({ key: category.key, data });
        onClose();
      }}
      isSubmitting={update.isPending}
      submitLabel={t('common.actions.save')}
      loadingLabel={t('common.actions.saving')}
      className="sm:max-w-2xl lg:max-w-4xl"
      footerStart={
        <Button type="button" variant="ghost" className="text-destructive hover:bg-destructive/10 hover:text-destructive max-sm:w-full" onClick={onDelete}>
          <Trash2 className="size-4" />
          {t('common.actions.delete')}
        </Button>
      }
    >
      <div>
        <ServiceFormSection title={t('servicesPage.category.label')}>
          <FormInput<ServiceCategoryFormData> name="itemName" label={t('servicesPage.category.name')} />
          <ItemKindPicker />
        </ServiceFormSection>
        {workshop && lines.length ? (
          <ServiceFormSection title={t('washLines.field')} hint={t('washLines.dialogHint')}>
            <Controller
              control={form.control}
              name="washLineId"
              render={({ field }) => (
                <div className="space-y-2">
                  <Label htmlFor="category-wash-line">{t('washLines.field')}</Label>
                  <Select value={field.value || 'none'} onValueChange={(v) => field.onChange(v === 'none' ? '' : v)}>
                    <SelectTrigger id="category-wash-line" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="none">{t('washLines.none')}</SelectItem>
                      {lines.map((l) => (
                        <SelectItem key={l.id} value={l.id}>
                          {l.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}
            />
          </ServiceFormSection>
        ) : null}
        {workshop ? (
          <ServiceFormSection title={t('servicesPage.category.drying')} hint={t('servicesPage.category.dryingHint')}>
            <DryingTimeFields />
            <p className="text-xs text-muted-foreground">{t('servicesPage.category.dryingNote')}</p>
          </ServiceFormSection>
        ) : null}
        {workshop ? (
          <ServiceFormSection title={t('serviceAddons.works')} hint={t('serviceAddons.worksHint')}>
            {category.addonsMixed ? <InfoCallout tone="warning">{t('servicesPage.category.addonsMixed')}</InfoCallout> : null}
            <ServiceAddonsFields unit={unit} unitType={first.unitType} />
          </ServiceFormSection>
        ) : null}
        <ServiceFormSection title={t('servicesPage.category.translation')}>
          <div className="grid gap-3 sm:grid-cols-2">
            <FormInput<ServiceCategoryFormData> name="itemNameRu" label={t('servicesPage.category.nameRu')} />
            <FormInput<ServiceCategoryFormData> name="itemNameEn" label={t('servicesPage.category.nameEn')} />
          </div>
        </ServiceFormSection>
      </div>
    </FormDialog>
  );
}
