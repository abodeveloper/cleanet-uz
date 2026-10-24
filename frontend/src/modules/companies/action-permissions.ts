/**
 * Korxona amal huquqlari — backend katalogining frontend oynasi.
 * Yagona manba: `backend/src/common/permissions/action-permissions.ts`.
 */

export type CompanyActionCode =
  | "intake_confirm"
  | "warehouse_dispatch"
  | "order_mark_urgent"
  | "order_item_remove"
  | "loss_resolve"
  | "expense_approve"
  | "rules_edit"
  | "vehicle_manage"
  | "vehicle_engine_control";

/**
 * Sozlamada tanlash mumkin bo'lgan rollar. Har amalda o'z ro'yxati:
 * sexga qabulni qadoqlovchi/yuvuvchi qiladi, shoshilinchga esa operator
 * ko'taradi. Rahbar ro'yxatda yo'q — u har doim ruxsatli.
 */
export type AssignableActionRole =
  | "packager"
  | "washer"
  | "manager"
  | "operator"
  | "cashier"
  | "driver";

/** Eski nom — sexga oid ikki rol. */
export type AssignableFieldRole = AssignableActionRole;

export type ActionScope = "all" | "selected";

/** Sozlamalar formasi: bitta rol uchun grant. */
export interface ActionRoleFormGrant {
  role: AssignableActionRole;
  enabled: boolean;
  scope: ActionScope;
  userIds: string[];
}

/** Sozlamalar formasi: bitta amal. */
export interface ActionPermissionFormValue {
  grants: ActionRoleFormGrant[];
}

export type StoredActionPermission =
  | AssignableActionRole[]
  | { grants: Array<{ role: AssignableActionRole; userIds?: string[] }> };

export type StoredActionPermissions = Partial<
  Record<CompanyActionCode, StoredActionPermission>
>;

/** Backend katalogidagi `assignableRoles` ning oynasi. */
export const ASSIGNABLE_ROLES_BY_ACTION: Record<
  CompanyActionCode,
  AssignableActionRole[]
> = {
  intake_confirm: ["manager", "packager", "washer"],
  warehouse_dispatch: ["manager", "packager", "washer"],
  // Haydovchi mijoz bilan yuzma-yuz — sozlamada beriladi, defaultda yo'q.
  order_mark_urgent: ["manager", "operator", "driver"],
  order_item_remove: ["manager", "operator"],
  // Ofisda menejerga berish mumkin. Default — faqat rahbar.
  loss_resolve: ["manager"],
  // Kassani ushlab turadigan odam — kassir. Moliya menyusi boshqa rolda yo'q.
  expense_approve: ["cashier"],
  // Ofisda menejerga berish mumkin. Default — faqat rahbar.
  rules_edit: ["manager"],
  // Avtopark: dispetcherlikni operator qiladigan korxonada unga ham.
  vehicle_manage: ["manager", "operator"],
  // Xavfli amal: faqat menejerga berish mumkin (operatorga ATAYLAB emas).
  vehicle_engine_control: ["manager"],
};

export function assignableRolesFor(
  action: CompanyActionCode,
): AssignableActionRole[] {
  return ASSIGNABLE_ROLES_BY_ACTION[action] ?? [];
}

/**
 * Sozlanmagan korxonadagi rollar (rahbardan tashqari) — backenddagi
 * `defaultRoles` bilan bir xil.
 */
export const DEFAULT_ACTION_ROLES: Record<
  CompanyActionCode,
  AssignableActionRole[]
> = {
  intake_confirm: ["manager"],
  warehouse_dispatch: ["manager"],
  order_mark_urgent: ["manager", "operator"],
  // Default: rahbar + menejer — ish jarayonida buyum chiqarish.
  order_item_remove: ["manager"],
  // Default bugungi xatti-harakat: yo'qotish bo'yicha qarorni rahbar
  // chiqaradi (tovon ham, jarima ham uning imzosi bilan yozilardi).
  loss_resolve: [],
  // Default bugungi xatti-harakat: chiqimni faqat rahbar tasdiqlaydi.
  expense_approve: [],
  // Qoidalar butun jamoaga ko'rinadigan matn — default faqat rahbar.
  rules_edit: [],
  // Avtopark — ofis ishi: default rahbar va menejer.
  vehicle_manage: ["manager"],
  // Dvigatelni bloklash — default faqat rahbar.
  vehicle_engine_control: [],
};

/** Forma uchun bo'sh grantlar (har ikkala rol). */
export function emptyActionForm(
  stored?: StoredActionPermissions | null,
  action?: CompanyActionCode,
): ActionPermissionFormValue {
  const code = action ?? "intake_confirm";
  const saved = stored?.[code];
  const normalized = normalizeStoredGrant(saved, code);

  return {
    grants: assignableRolesFor(code).map((role) => {
      const entry = normalized.find((g) => g.role === role);
      if (!entry) {
        return { role, enabled: false, scope: "all" as const, userIds: [] };
      }
      const hasSelected =
        Array.isArray(entry.userIds) && entry.userIds.length > 0;
      return {
        role,
        enabled: true,
        scope: hasSelected ? ("selected" as const) : ("all" as const),
        userIds: hasSelected ? [...entry.userIds!] : [],
      };
    }),
  };
}

function normalizeStoredGrant(
  saved: StoredActionPermission | undefined,
  action: CompanyActionCode,
): Array<{ role: AssignableActionRole; userIds?: string[] }> {
  const allowed = assignableRolesFor(action);
  if (!saved) {
    return DEFAULT_ACTION_ROLES[action].map((role) => ({ role }));
  }
  if (Array.isArray(saved)) {
    return saved
      .filter((role): role is AssignableActionRole =>
        allowed.includes(role as AssignableActionRole),
      )
      .map((role) => ({ role }));
  }
  if (saved.grants && Array.isArray(saved.grants)) {
    return saved.grants
      .filter((g) => allowed.includes(g.role as AssignableActionRole))
      .map((g) => ({
        role: g.role as AssignableActionRole,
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
    (g) => g.scope === "all" || g.userIds.length === 0,
  );
  if (allSimple) {
    return enabled.map((g) => g.role);
  }

  return {
    grants: enabled.map((g) =>
      g.scope === "selected" && g.userIds.length > 0
        ? { role: g.role, userIds: [...new Set(g.userIds)] }
        : { role: g.role },
    ),
  };
}

export type ActionPermissions = Partial<
  Record<CompanyActionCode, AssignableActionRole[]>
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
  if (role === "company_admin") return true;
  // Branding yuklanmaguncha kengaytirmaslik — faqat rahbar.
  return false;
}
