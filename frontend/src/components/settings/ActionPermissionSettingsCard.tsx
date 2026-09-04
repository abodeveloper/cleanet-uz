import { useQuery } from '@tanstack/react-query';
import { api } from '@/api';
import { Switch } from '@/components/ui/switch';
import { Checkbox } from '@/components/ui/checkbox';
import { useTranslation } from '@/i18n';
import { useLabels } from '@/i18n/useLabels';
import type {
  ActionPermissionFormValue,
  ActionRoleFormGrant,
  AssignableActionRole,
} from '@/modules/companies/action-permissions';
import { cn } from '@/lib/utils';

interface StaffOption {
  id: string;
  fullName: string;
  role: string;
}

/**
 * Xodimlar ro'yxati — amalning o'z rollari bo'yicha. Amallar turli rollarga
 * beriladi (sexga qabul — qadoqlovchi/yuvuvchi, shoshilinch — operator/kassir),
 * shuning uchun ro'yxat qotirilmaydi.
 */
function useStaffByRoles(roles: AssignableActionRole[]) {
  const key = [...roles].sort().join(',');
  return useQuery({
    queryKey: ['users', 'action-staff-options', key],
    queryFn: async () => {
      const entries = await Promise.all(
        roles.map(async (role) => {
          const data = await api
            .get<{ data: StaffOption[] }>('/users', {
              params: { role, isActive: 'true', limit: 100 },
            })
            .then((r) => r.data.data ?? []);
          return [role, data] as const;
        }),
      );
      return Object.fromEntries(entries) as Record<
        AssignableActionRole,
        StaffOption[]
      >;
    },
    staleTime: 5 * 60 * 1000,
  });
}

function updateGrant(
  value: ActionPermissionFormValue,
  role: AssignableActionRole,
  patch: Partial<ActionRoleFormGrant>,
): ActionPermissionFormValue {
  return {
    grants: value.grants.map((g) =>
      g.role === role ? { ...g, ...patch } : g,
    ),
  };
}

export function ActionPermissionSettingsCard({
  value,
  onChange,
}: {
  value: ActionPermissionFormValue;
  onChange: (next: ActionPermissionFormValue) => void;
}) {
  const { t } = useTranslation();
  const { roles } = useLabels();
  const { data: staff } = useStaffByRoles(value.grants.map((g) => g.role));

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-4 rounded-lg border border-border/50 bg-card px-3 py-2.5">
        <div className="space-y-0.5">
          <p className="text-sm">{roles.company_admin}</p>
          <p className="text-xs text-muted-foreground">
            {t('settings.company.actionPermissions.alwaysOn')}
          </p>
        </div>
        <Switch checked disabled onCheckedChange={() => {}} />
      </div>

      {value.grants.map((grant) => {
        const roleStaff = (staff?.[grant.role] ?? []);
        const showPicker = grant.enabled && grant.scope === 'selected';

        return (
          <div
            key={grant.role}
            className="rounded-lg border border-border/50 bg-card"
          >
            <div className="flex items-center justify-between gap-4 px-3 py-2.5">
              <p className="text-sm">{roles[grant.role]}</p>
              <Switch
                checked={grant.enabled}
                onCheckedChange={(on) =>
                  onChange(
                    updateGrant(value, grant.role, {
                      enabled: on,
                      scope: on ? grant.scope : 'all',
                      userIds: on ? grant.userIds : [],
                    }),
                  )
                }
              />
            </div>

            {grant.enabled ? (
              <div className="space-y-2 border-t border-border/40 px-3 pb-3 pt-2">
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      onChange(
                        updateGrant(value, grant.role, {
                          scope: 'all',
                          userIds: [],
                        }),
                      )
                    }
                    className={cn(
                      'rounded-full border px-2.5 py-1 text-xs transition-colors',
                      grant.scope === 'all'
                        ? 'border-primary bg-primary/10 text-primary'
                        : 'border-border text-muted-foreground hover:text-foreground',
                    )}
                  >
                    {t('settings.company.actionPermissions.allInRole')}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      onChange(
                        updateGrant(value, grant.role, {
                          scope: 'selected',
                          userIds: grant.userIds.length
                            ? grant.userIds
                            : roleStaff.map((u) => u.id),
                        }),
                      )
                    }
                    className={cn(
                      'rounded-full border px-2.5 py-1 text-xs transition-colors',
                      grant.scope === 'selected'
                        ? 'border-primary bg-primary/10 text-primary'
                        : 'border-border text-muted-foreground hover:text-foreground',
                    )}
                  >
                    {t('settings.company.actionPermissions.onlySelected')}
                  </button>
                </div>

                {showPicker ? (
                  <div
                    className={cn(
                      'space-y-1 rounded-md border border-border/40 bg-muted/20 p-2',
                      roleStaff.length === 0 && 'py-3 text-center',
                    )}
                  >
                    {roleStaff.length === 0 ? (
                      <p className="text-xs text-muted-foreground">
                        {t('settings.company.actionPermissions.noStaff')}
                      </p>
                    ) : (
                      roleStaff.map((user) => {
                        const checked = grant.userIds.includes(user.id);
                        return (
                          <label
                            key={user.id}
                            className="flex cursor-pointer items-center gap-2 rounded px-1 py-1 text-sm select-none hover:bg-muted/40"
                          >
                            <Checkbox
                              className="size-4"
                              checked={checked}
                              onChange={(e) => {
                                const on = e.target.checked;
                                const nextIds = on
                                  ? [...grant.userIds, user.id]
                                  : grant.userIds.filter((id) => id !== user.id);
                                onChange(
                                  updateGrant(value, grant.role, {
                                    userIds: nextIds,
                                  }),
                                );
                              }}
                            />
                            <span>{user.fullName}</span>
                          </label>
                        );
                      })
                    )}
                  </div>
                ) : null}
              </div>
            ) : null}
          </div>
        );
      })}
    </div>
  );
}
