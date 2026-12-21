import { useFormContext, useWatch, type FieldValues, type Path, type PathValue } from 'react-hook-form';
import { ChoiceRow } from '@/components/common/ChoiceRow';
import { FormDescription, FormItem, FormLabel } from '@/components/ui/form';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  POSITION_ORDER,
  isWorkshopRole,
  positionKey,
  roleFromPosition,
} from '@/modules/users';
import { useTranslation } from '@/i18n';
import { useLabels } from '@/i18n/useLabels';

/**
 * Xodim formasidagi lavozim: «Yuvuvchi» va «Qadoqlovchi» o'rnida bitta
 * «Tsex xodimi» va uning ostida «Asosiy ishi» (egasi 2026-12-21). Formaga
 * baribir haqiqiy rol (`washer` / `packager`) yoziladi — server va mobil
 * ilova o'zgarmaydi (`modules/users/position.ts`).
 *
 * `savedRole` — tahrirda bazadagi rol: asosiy ish o'zgartirilsa, server
 * bo'limlardagi ishlarni o'chiradi (`users.service` → `workshopJobs = null`),
 * shuni oldindan aytamiz.
 */
export function RoleField<T extends FieldValues & { role: string }>({
  savedRole,
}: {
  savedRole?: string;
}) {
  const { t } = useTranslation();
  const { positions } = useLabels();
  const { control, setValue } = useFormContext<T>();
  const name = 'role' as Path<T>;
  const role = (useWatch({ control, name }) as string | undefined) ?? '';
  const set = (v: string) =>
    setValue(name, v as PathValue<T, Path<T>>, { shouldDirty: true, shouldValidate: true });

  const workshop = isWorkshopRole(role);
  const jobChanged = !!savedRole && isWorkshopRole(savedRole) && workshop && role !== savedRole;

  return (
    <div className="space-y-3">
      <FormItem>
        <FormLabel>{t('common.fields.role')}</FormLabel>
        <Select value={positionKey(role)} onValueChange={(v) => set(roleFromPosition(v, role))}>
          <SelectTrigger>
            <SelectValue placeholder="Tanlang" />
          </SelectTrigger>
          <SelectContent>
            {POSITION_ORDER.map((p) => (
              <SelectItem key={p} value={p}>
                {positions[p] ?? p}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </FormItem>

      {workshop ? (
        <FormItem>
          <FormLabel>{t('users.mainJob.label')}</FormLabel>
          <div role="radiogroup" aria-label={t('users.mainJob.label')} className="grid gap-2 sm:grid-cols-2">
            {(['washer', 'packager'] as const).map((job) => (
              <ChoiceRow
                key={job}
                checked={role === job}
                title={t(job === 'washer' ? 'users.mainJob.wash' : 'users.mainJob.pack')}
                hint=""
                onSelect={() => set(job)}
              />
            ))}
          </div>
          <FormDescription>
            {jobChanged ? t('users.mainJob.changeHint') : t('users.mainJob.hint')}
          </FormDescription>
        </FormItem>
      ) : null}
    </div>
  );
}
