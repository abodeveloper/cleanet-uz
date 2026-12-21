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
  | "item_label_reissue"
  | "expense_approve"
  | "rules_edit"
  | "vehicle_manage"
  | "vehicle_engine_control"
  | "promotions_manage"
  | "customer_gift"
  | "promo_sms_send"
  | "manager_orders"
  | "manager_order_cancel"
  | "manager_customers"
  | "manager_staff_pay"
  | "manager_attendance";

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
  item_label_reissue: ["manager", "operator"],
  // Kassani ushlab turadigan odam — kassir. Moliya menyusi boshqa rolda yo'q.
  expense_approve: ["cashier"],
  // Ofisda menejerga berish mumkin. Default — faqat rahbar.
  rules_edit: ["manager"],
  // Avtopark: dispetcherlikni operator qiladigan korxonada unga ham.
  vehicle_manage: ["manager", "operator"],
  // Xavfli amal: faqat menejerga berish mumkin (operatorga ATAYLAB emas).
  vehicle_engine_control: ["manager"],
  // Reklamani yuritadigan menejer yoki operator. Default — faqat rahbar.
  promotions_manage: ["manager", "operator"],
  // Shikoyatni eshitadigan operator norozi mijozga darhol bera olsin. Default — faqat rahbar.
  customer_gift: ["manager", "operator"],
  // Korxona nomidan ommaviy SMS va balans puli — faqat menejerga. Default — faqat rahbar.
  promo_sms_send: ["manager"],
  manager_orders: ["manager"],
  manager_order_cancel: ["manager"],
  manager_customers: ["manager"],
  manager_staff_pay: ["manager"],
  manager_attendance: ["manager"],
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
  // Menejer — nazorat lavozimi: standartda unga hech qaysi amal yoqilmagan,
  // rahbar «Menejer huquqlari» dan yoqadi.
  intake_confirm: [],
  warehouse_dispatch: [],
  order_mark_urgent: ["operator"],
  order_item_remove: [],
  loss_resolve: [],
  item_label_reissue: [],
  expense_approve: [],
  rules_edit: [],
  vehicle_manage: [],
  vehicle_engine_control: [],
  promotions_manage: [],
  customer_gift: [],
  promo_sms_send: [],
  manager_orders: [],
  manager_order_cancel: [],
  manager_customers: [],
  manager_staff_pay: [],
  manager_attendance: [],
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


/**
 * «Menejer huquqlari» — backend `MANAGER_PERMISSION_GROUPS` ning oynasi
 * (guard solishtiradi). Bitta o'chirgich bir nechta amalni birga boshqaradi.
 */
export const MANAGER_PERMISSION_GROUPS = [
  { key: "orders", actions: ["manager_orders", "order_mark_urgent"] },
  { key: "order_cancel", actions: ["manager_order_cancel", "order_item_remove"] },
  {
    key: "workshop_handover",
    actions: ["intake_confirm", "warehouse_dispatch", "item_label_reissue"],
  },
  { key: "customers", actions: ["manager_customers"] },
  { key: "staff_pay", actions: ["manager_staff_pay"] },
  { key: "attendance", actions: ["manager_attendance"] },
  { key: "vehicles", actions: ["vehicle_manage", "vehicle_engine_control"] },
  { key: "control", actions: ["loss_resolve", "rules_edit"] },
  { key: "promotions", actions: ["promotions_manage"] },
  { key: "customer_gift", actions: ["customer_gift"] },
  { key: "promo_sms", actions: ["promo_sms_send"] },
] as const satisfies ReadonlyArray<{
  key: string;
  actions: readonly CompanyActionCode[];
}>;

export type ManagerPermissionKey =
  (typeof MANAGER_PERMISSION_GROUPS)[number]["key"];
export type ManagerPermissionsForm = Record<ManagerPermissionKey, boolean>;

/** Forma: guruh yoniq — guruhning HAMMA amali menejerga berilgan bo'lsa. */
export function managerPermissionsForm(
  stored?: StoredActionPermissions | null,
): ManagerPermissionsForm {
  return Object.fromEntries(
    MANAGER_PERMISSION_GROUPS.map((group) => [
      group.key,
      group.actions.every(
        (action) =>
          emptyActionForm(stored, action).grants.find(
            (g) => g.role === "manager",
          )?.enabled === true,
      ),
    ]),
  ) as ManagerPermissionsForm;
}

function withManagerGrant(
  stored: StoredActionPermission | undefined,
  on: boolean,
): StoredActionPermission {
  if (stored && !Array.isArray(stored)) {
    const grants = stored.grants.filter((g) => g.role !== "manager");
    return { grants: on ? [...grants, { role: "manager" }] : grants };
  }
  const roles = (stored ?? []).filter((role) => role !== "manager");
  return on ? [...roles, "manager"] : roles;
}

/** Saqlash: menejer huquqini har amalning boshqa rollariga tegmay yozadi. */
export function applyManagerPermissions(
  stored: StoredActionPermissions,
  form: ManagerPermissionsForm,
): StoredActionPermissions {
  const next: StoredActionPermissions = { ...stored };
  for (const group of MANAGER_PERMISSION_GROUPS) {
    for (const action of group.actions) {
      next[action] = withManagerGrant(next[action], form[group.key]);
    }
  }
  return next;
}

/**
 * «Tsex xodimi» kartasidagi «Kimlar» tanlovi (egasi 2026-12-21). Saqlash
 * formati o'zgarmaydi — tanlov `washer` / `packager` grant'lariga yoziladi,
 * server esa ularni ish bo'yicha o'qiydi (`workshopActingRoles`):
 * `washer` — yuvadiganlar, `packager` — qadoqlaydiganlar.
 *
 * - `wash` / `pack` — faqat o'sha ish grant'i;
 * - `all` — ikkalasi, hamma (faqat dazmol qiladigan ham asosiy ishi bilan kiradi);
 * - `selected` — ikkalasi, bir xil odamlar ro'yxati bilan.
 */
export type WorkshopGrantMode = 'off' | 'wash' | 'pack' | 'all' | 'selected' | 'mixed';

export function workshopGrantMode(grants: ActionRoleFormGrant[]): WorkshopGrantMode {
  const wash = grants.find((g) => g.role === 'washer');
  const pack = grants.find((g) => g.role === 'packager');
  const on = [wash, pack].filter((g): g is ActionRoleFormGrant => Boolean(g?.enabled));
  if (on.length === 0) return 'off';
  const picked = (g: ActionRoleFormGrant) => g.scope === 'selected' && g.userIds.length > 0;
  // Eski ikki karta har xil saqlagan bo'lishi mumkin (yuvuvchilardan
  // tanlanganlar, qadoqlovchilarning hammasi) — bitta tanlovga sig'maydi,
  // ekranda shunday aytiladi; rahbar boshqasini tanlamaguncha o'zgarmaydi.
  if (
    on.length === 2 &&
    (picked(on[0]) !== picked(on[1]) ||
      (picked(on[0]) &&
        [...on[0].userIds].sort().join() !== [...on[1].userIds].sort().join()))
  ) {
    return 'mixed';
  }
  if (on.some(picked)) return 'selected';
  if (wash?.enabled && pack?.enabled) return 'all';
  return wash?.enabled ? 'wash' : 'pack';
}

/** Tanlangan odamlar — ikkala grant ro'yxatining birlashmasi. */
export function workshopGrantUserIds(grants: ActionRoleFormGrant[]): string[] {
  return [
    ...new Set(
      grants
        .filter((g) => (g.role === 'washer' || g.role === 'packager') && g.enabled && g.scope === 'selected')
        .flatMap((g) => g.userIds),
    ),
  ];
}

export function applyWorkshopGrantMode(
  grants: ActionRoleFormGrant[],
  mode: WorkshopGrantMode,
  userIds: string[] = [],
): ActionRoleFormGrant[] {
  return grants.map((g) => {
    if (g.role !== 'washer' && g.role !== 'packager') return g;
    const enabled =
      mode === 'all' || mode === 'selected' || (mode === 'wash' ? g.role === 'washer' : mode === 'pack' && g.role === 'packager');
    return mode === 'selected'
      ? { ...g, enabled, scope: 'selected', userIds }
      : { ...g, enabled, scope: 'all', userIds: [] };
  });
}
