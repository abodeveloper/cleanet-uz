import { Switch } from '@/components/ui/switch';
import { useTranslation } from '@/i18n';
import {
  MANAGER_PERMISSION_GROUPS,
  type ManagerPermissionsForm,
} from '@/modules/companies/action-permissions';

/**
 * «Menejer huquqlari»: rahbar bitta joyda sakkizta qaror beradi. Menejer
 * hamma narsani KO'RADI — bu yerda faqat o'zi BAJARA oladigan ishlar.
 * Standart hammasi o'chiq (server ham: `@ManagerGate`).
 */
export function ManagerPermissionsCard({
  value,
  onChange,
}: {
  value: ManagerPermissionsForm;
  onChange: (next: ManagerPermissionsForm) => void;
}) {
  const { t } = useTranslation();
  return (
    <div className="space-y-2">
      {MANAGER_PERMISSION_GROUPS.map(({ key }) => (
        <label
          key={key}
          className="flex cursor-pointer items-center justify-between gap-4 rounded-lg border border-border/50 bg-card px-3 py-2.5"
        >
          <span className="min-w-0">
            <span className="block text-sm font-medium">
              {t(`settings.company.managerPermissions.groups.${key}.title`)}
            </span>
            <span className="block text-xs text-muted-foreground">
              {t(`settings.company.managerPermissions.groups.${key}.hint`)}
            </span>
          </span>
          <Switch
            checked={value[key]}
            onCheckedChange={(on) => onChange({ ...value, [key]: on })}
          />
        </label>
      ))}
    </div>
  );
}
