/**
 * Korxona amal huquqlari — backend katalogining frontend oynasi.
 * Yagona manba: `backend/src/common/permissions/action-permissions.ts`.
 */

export type CompanyActionCode = 'intake_confirm' | 'warehouse_place';

export type AssignableFieldRole = 'packager' | 'washer';

export type ActionScope = 'all' | 'selected';

/** Sozlamalar formasi: bitta rol uchun grant. */
export interface ActionRoleFormGrant {
  role: AssignableFieldRole;
  enabled: boolean;
  scope: ActionScope;
  userIds: string[];
}

/** Sozlamalar formasi: bitta amal. */
export interface ActionPermissionFormValue {
  grants: ActionRoleFormGrant[];
}

export type StoredActionPermission =
  | AssignableFieldRole[]
  | { grants: Array<{ role: AssignableFieldRole; userIds?: string[] }> };

export type StoredActionPermissions = Partial<
  Record<CompanyActionCode, StoredActionPermission>
>;

export const ASSIGNABLE_FIELD_ROLES: AssignableFieldRole[] = [
  'packager',
  'washer',
];

export const DEFAULT_ACTION_ROLES: Record<CompanyActionCode, AssignableFieldRole[]> =
  {
    intake_confirm: [],
    warehouse_place: [],
  };

/** Forma uchun bo'sh grantlar (har ikkala rol). */
export function emptyActionForm(
  stored?: StoredActionPermissions | null,
  action?: CompanyActionCode,
): ActionPermissionFormValue {
  const code = action ?? 'intake_confirm';
  const saved = stored?.[code];
  const normalized = normalizeStoredGrant(saved, code);

  return {
    grants: ASSIGNABLE_FIELD_ROLES.map((role) => {
      const entry = normalized.find((g) => g.role === role);
      if (!entry) {
        return { role, enabled: false, scope: 'all' as const, userIds: [] };
      }
      const hasSelected =
        Array.isArray(entry.userIds) && entry.userIds.length > 0;
      return {
        role,
        enabled: true,
        scope: hasSelected ? ('selected' as const) : ('all' as const),
        userIds: hasSelected ? [...entry.userIds!] : [],
      };
    }),
  };
}

function normalizeStoredGrant(
  saved: StoredActionPermission | undefined,
  action: CompanyActionCode,
): Array<{ role: AssignableFieldRole; userIds?: string[] }> {
  if (!saved) {
    return DEFAULT_ACTION_ROLES[action].map((role) => ({ role }));
  }
  if (Array.isArray(saved)) {
    return saved
      .filter((role): role is AssignableFieldRole =>
        ASSIGNABLE_FIELD_ROLES.includes(role as AssignableFieldRole),
      )
      .map((role) => ({ role }));
  }
  if (saved.grants && Array.isArray(saved.grants)) {
    return saved.grants
      .filter((g) =>
        ASSIGNABLE_FIELD_ROLES.includes(g.role as AssignableFieldRole),
      )
      .map((g) => ({
        role: g.role as AssignableFieldRole,
        userIds: g.userIds,
      }));
  }
  return [];
}

/** Formadan saqlash uchun backend formatiga. */
export function serializeActionForm(
  value: ActionPermissionFormValue,
): StoredActionPermission {
  const enabled = value.grants.filter((g) => g.enabled);
  if (enabled.length === 0) return [];

  const allSimple = enabled.every(
    (g) => g.scope === 'all' || g.userIds.length === 0,
  );
  if (allSimple) {
    return enabled.map((g) => g.role);
  }

  return {
    grants: enabled.map((g) =>
      g.scope === 'selected' && g.userIds.length > 0
        ? { role: g.role, userIds: [...new Set(g.userIds)] }
        : { role: g.role },
    ),
  };
}

export type ActionPermissions = Partial<
  Record<CompanyActionCode, AssignableFieldRole[]>
>;

export type AllowedActions = CompanyActionCode[];

export function canDoAction(
  action: CompanyActionCode,
  allowedActions?: AllowedActions,
  role?: string,
  _perms?: ActionPermissions,
): boolean {
  // Hisoblangan ro'yxat — yagona manba (userIds filtri bilan).
  if (allowedActions !== undefined) {
    return allowedActions.includes(action);
  }
  if (!role) return false;
  if (role === 'company_admin') return true;
  // Branding yuklanmaguncha kengaytirmaslik — faqat rahbar.
  return false;
}
