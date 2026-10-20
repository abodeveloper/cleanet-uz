import { Plus, Trash2 } from 'lucide-react';
import type { UseFormReturn } from 'react-hook-form';
import { useTranslation } from '@/i18n';
import { FormInput } from '@/components/forms';
import { Button } from '@/components/ui/button';
import type { CompanySettingsFormData } from '@/modules/auth';
import { CONTACT_PHONES_MAX } from '@/modules/auth/schemas/contact-links-form';

/**
 * Mijozlar uchun qo'shimcha aloqa: Telegram, Instagram va asosiy raqamdan
 * tashqari raqamlar. Mijoz ularni botdagi «Aloqa» va «Kabinet» da ko'radi.
 * Havola emas, nom saqlanadi — `t.me/...` yoki `@...` ham qabul qilinadi.
 */
export function CompanyContactLinksFields({
  form,
}: {
  form: UseFormReturn<CompanySettingsFormData>;
}) {
  const { t } = useTranslation();
  const phones = form.watch('contactLinks.phones') ?? [];

  const setPhones = (next: string[]) =>
    form.setValue('contactLinks.phones', next, { shouldDirty: true, shouldValidate: true });

  return (
    <div className="space-y-4 border-t border-border/60 pt-5">
      <div>
        <p className="text-sm font-medium">{t('settings.company.contactLinks.title')}</p>
        <p className="text-xs text-muted-foreground">
          {t('settings.company.contactLinks.description')}
        </p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <FormInput<CompanySettingsFormData>
          name="contactLinks.telegram"
          label="Telegram"
          placeholder="@navoiy_gilam"
          autoComplete="off"
        />
        <FormInput<CompanySettingsFormData>
          name="contactLinks.instagram"
          label="Instagram"
          placeholder="@navoiy.gilam"
          autoComplete="off"
        />
      </div>
      {phones.length > 0 ? (
        <div className="grid gap-4 sm:grid-cols-2">
          {phones.map((_, index) => (
            <div key={index} className="flex items-end gap-2">
              <FormInput<CompanySettingsFormData>
                name={`contactLinks.phones.${index}`}
                label={t('settings.company.contactLinks.extraPhone')}
                phone
                className="min-w-0 flex-1"
              />
              <Button
                type="button"
                variant="ghost"
                size="icon"
                className="mb-0.5 shrink-0 text-muted-foreground hover:text-destructive"
                aria-label={t('settings.company.contactLinks.removePhone')}
                onClick={() => setPhones(phones.filter((__, i) => i !== index))}
              >
                <Trash2 className="size-4" />
              </Button>
            </div>
          ))}
        </div>
      ) : null}
      {phones.length < CONTACT_PHONES_MAX ? (
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => setPhones([...phones, ''])}
        >
          <Plus className="size-4" />
          {t('settings.company.contactLinks.addPhone')}
        </Button>
      ) : null}
    </div>
  );
}
