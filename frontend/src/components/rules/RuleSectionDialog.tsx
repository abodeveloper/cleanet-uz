import { useEffect } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Info } from 'lucide-react';
import { FormDialog, FormInput, FormTextarea } from '@/components/forms';
import { Checkbox } from '@/components/ui/checkbox';
import { useTranslation } from '@/i18n';
import type { UserRole } from '@/stores/auth-store';
import type { RuleSection } from '@/modules/rules';

/** Korxona ichida tayinlanadigan rollar — `super_admin` bu yerda yo'q. */
const AUDIENCE_ROLES: UserRole[] = [
  'company_admin',
  'manager',
  'operator',
  'cashier',
  'driver',
  'on_site_washer',
];

/**
 * Tsex xodimlari — ISH bo'yicha (egasi 2026-12-21): `washer` bo'limini
 * yuvadigan har kim ko'radi, ham yuvib, ham qadoqlaydigan — ikkalasini
 * (server: `workshopActingRoles`).
 */
const WORKSHOP_AUDIENCE: UserRole[] = ['washer', 'packager'];

const schema = z.object({
  title: z.string().trim().min(1).max(200),
  body: z.string().trim().min(1).max(20000),
  roles: z.array(z.string()),
});

export type RuleSectionFormData = z.infer<typeof schema>;

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** `null` — yangi bo'lim. */
  section: RuleSection | null;
  onSubmit: (data: RuleSectionFormData) => Promise<void>;
  isSubmitting?: boolean;
}

export function RuleSectionDialog({
  open,
  onOpenChange,
  section,
  onSubmit,
  isSubmitting,
}: Props) {
  const { t } = useTranslation();

  const form = useForm<RuleSectionFormData>({
    resolver: zodResolver(schema),
    defaultValues: { title: '', body: '', roles: [] },
  });

  useEffect(() => {
    if (!open) return;
    form.reset({
      title: section?.title ?? '',
      body: section?.body ?? '',
      roles: section?.roles ?? [],
    });
  }, [open, section, form]);

  // `useWatch` — `form.watch()` React Compiler tomonidan memoizatsiya
  // qilinmaydi (loyihadagi boshqa formalar ham shu naqshda).
  const roles = useWatch({ control: form.control, name: 'roles' });

  const toggleRole = (role: UserRole) => {
    const next = roles.includes(role)
      ? roles.filter((r) => r !== role)
      : [...roles, role];
    form.setValue('roles', next, { shouldDirty: true });
  };

  return (
    <FormDialog
      open={open}
      onOpenChange={onOpenChange}
      title={section ? t('rules.editSection') : t('rules.newSection')}
      form={form}
      onSubmit={onSubmit}
      isSubmitting={isSubmitting}
      submitLabel={t('common.actions.save')}
      className="sm:max-w-2xl"
    >
      <FormInput<RuleSectionFormData>
        name="title"
        label={t('rules.sectionTitle')}
        placeholder={t('rules.sectionTitlePlaceholder')}
      />

      <FormTextarea<RuleSectionFormData>
        name="body"
        label={t('rules.sectionBody')}
        rows={16}
        hint={t('rules.formattingHint')}
      />

      <div className="space-y-2">
        <p className="text-sm font-medium">{t('rules.audience')}</p>
        <div className="flex flex-wrap gap-x-4 gap-y-2">
          {AUDIENCE_ROLES.map((role) => (
            <label
              key={role}
              className="flex cursor-pointer items-center gap-2 text-sm"
            >
              <Checkbox
                checked={roles.includes(role)}
                onCheckedChange={() => toggleRole(role)}
              />
              {t(`roles.${role}`)}
            </label>
          ))}
        </div>
        <div className="space-y-2 rounded-lg bg-muted/40 p-3">
          <p className="text-xs font-semibold">{t('roles.workshop')}</p>
          <div className="flex flex-wrap gap-x-4 gap-y-2">
            {WORKSHOP_AUDIENCE.map((role) => (
              <label key={role} className="flex cursor-pointer items-center gap-2 text-sm">
                <Checkbox checked={roles.includes(role)} onCheckedChange={() => toggleRole(role)} />
                {t(`rules.audienceJob.${role}`)}
              </label>
            ))}
          </div>
          <p className="text-xs text-muted-foreground">{t('rules.audienceJobHint')}</p>
        </div>
        <p className="flex items-start gap-1.5 text-xs text-muted-foreground">
          <Info className="mt-0.5 size-3.5 shrink-0" />
          {t('rules.audienceHint')}
        </p>
      </div>
    </FormDialog>
  );
}
