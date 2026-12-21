import { UserRole } from '../enums';

/**
 * Korxona sozlaydigan amallar katalogi.
 *
 * Har bir korxona o'zicha tashkil etilgan: birida sexga qabulni qadoqlovchi
 * qiladi, boshqasida yuvuvchi. Shuning uchun ba'zi amallarda rollar ro'yxati
 * korxona sozlamasidan olinadi.
 *
 * MUHIM: bu katalog — YAGONA manba. Endpoint guardi, menyu, AI sahifa lug'ati
 * va bildirishnoma qabul qiluvchilari shu yerdan hisoblanadi. Rolni faqat bir
 * joyda o'zgartirish (masalan controllerda) — eski xato, takrorlamang.
 */
export const COMPANY_ACTIONS = {
  /** Haydovchi keltirgan buyumlarni sexda jismonan qabul qilish. */
  INTAKE_CONFIRM: 'intake_confirm',
  /**
   * OMBOR VA BERIB YUBORISH — bitta amal.
   *
   * Ikkalasi ham javon bilan ishlaydigan bir odamning ishi: buyumni
   * javonga qo'yadi, keyin o'sha javondan olib haydovchi yoki mijozga
   * topshiradi. Ilgari `warehouse_place` va `dispatch_confirm` alohida
   * edi va ular ajralib qolsa yarim ishlaydigan huquq chiqardi — odam
   * javonga qo'ya olardi-yu, o'sha buyumni berib yubora olmasdi.
   *
   * Qamrovi: omborga joylashtirish, sexdan haydovchiga/mijozga berish,
   * mijoz o'zi olib ketishini tasdiqlash.
   */
  WAREHOUSE_DISPATCH: 'warehouse_dispatch',
  /**
   * Buyurtmani shoshilinchga olish / shoshilinchdan chiqarish.
   * Default: operator + rahbar. Sozlamada faqat operator tanlanadi.
   */
  ORDER_MARK_URGENT: 'order_mark_urgent',
  /**
   * Buyumni buyurtmadan chiqarish: bekor qilish yoki yo'qolgan deb belgilash.
   * Pulga ham, mijoz bilan munosabatga ham tegadi — shuning uchun default
   * faqat rahbar, operator esa sozlama orqali qo'shiladi.
   */
  ORDER_ITEM_REMOVE: 'order_item_remove',
  /**
   * Yo'qotish ISHINI yuritish: o'ziga olish, tovon/jarima yozish, natija
   * bilan yopish.
   *
   * `ORDER_ITEM_REMOVE` dan ATAYLAB alohida: u JISMONIY qayd («yo'qoldi»,
   * «topildi»), bu esa MA'MURIY qaror («kim to'laydi»). Gilamni javondan
   * topgan odam bilan zararni kim ko'tarishini hal qiladigan odam bir xil
   * bo'lishi shart emas.
   */
  LOSS_RESOLVE: 'loss_resolve',
  /**
   * Gilamga YANGI yorliq berish (eski kod o'ladi). Skanerlashni aylanib
   * o'tishning yagona yo'li, shuning uchun yorliqni chop etishdan alohida.
   */
  ITEM_LABEL_REISSUE: 'item_label_reissue',
  /**
   * Chiqimni tasdiqlash / rad etish.
   *
   * Kassir kassani o'zi ushlab turadi — ko'p korxonada naqd chiqimni u
   * tasdiqlashi tabiiy, boshqasida esa har bir tiyinni rahbar ko'radi.
   * Shuning uchun rollar ro'yxati sozlamadan olinadi.
   */
  EXPENSE_APPROVE: 'expense_approve',
  /**
   * Korxonaning ichki tartib-qoidalarini tahrirlash.
   *
   * Qoidalar butun jamoaga ko'rinadigan matn — uni o'zgartirish intizom
   * qoidasini o'zgartirish demak. Shuning uchun default faqat rahbar;
   * matnni amalda yozadigan odam ko'pincha operator bo'lgani uchun
   * sozlamadan unga ham berish mumkin.
   */
  RULES_EDIT: 'rules_edit',
  /**
   * Mashinalarni boshqarish: mashina va tracker qo'shish/tahrirlash,
   * arxivlash, mashinani haydovchiga berish. Mashina xabarlari (tracker
   * uzildi, mashinada boshqa haydovchining buyurtmalari) ham shu huquq
   * egalariga boradi. Avtoparkka korxonaga qarab menejer yoki rahbarning
   * o'zi qaraydi — shuning uchun sozlanadi. Ko'rish (xarita) bu huquq
   * EMAS: logistikani ko'radigan hamma ko'radi; haydovchi o'z mashinasini
   * doim o'zi tanlaydi.
   */
  VEHICLE_MANAGE: 'vehicle_manage',
  /**
   * Dvigatelni masofadan bloklash va qayta yoqish (tracker relesi orqali).
   * Mashinani boshqarishdan ATAYLAB alohida: bu yo'ldagi mashinani to'xtatib
   * qo'yishi mumkin bo'lgan amal, uni kim bajara olishini rahbar alohida
   * hal qiladi. Default faqat rahbar; menejerga berish mumkin. Bloklash va
   * yoqish xabarlari ham shu huquq egalariga boradi.
   */
  VEHICLE_ENGINE_CONTROL: 'vehicle_engine_control',
  /**
   * Aksiyalarni boshqarish: promokod va kanal bonusini yaratish, tahrirlash,
   * to'xtatish. Bu kompaniya pulini to'g'ridan-to'g'ri chegirmaga
   * aylantiradi — default faqat rahbar. Reklamani amalda yuritadigan
   * menejer yoki operatorga sozlamadan beriladi. Buyurtmaga KOD QO'SHISH bu
   * huquq EMAS: buyurtma bilan ishlaydigan har kim qo'sha oladi (kod —
   * rahbar ruxsat bergan chegirma).
   */
  PROMOTIONS_MANAGE: 'promotions_manage',
  /**
   * Mijozga sovg'a berish: keyingi buyurtmaga chegirma yoki bonus (norozi
   * mijozga uzr — rahbar 2026-12-03). Aksiyalarni boshqarishdan ATAYLAB
   * alohida: shikoyatni operator eshitadi, aksiyani esa rahbar yaratadi.
   * Kompaniya puli — default faqat rahbar; boshqa xodim bersa rahbarga
   * xabar boradi (`customer_gift_given`).
   */
  CUSTOMER_GIFT: 'customer_gift',
  /**
   * «SMS → Xabarnomalar»: matn yozish, jo'natma ochish va bekor qilish
   * (owner 2026-12-06: «rahbar ruxsat bergan menejer faqat Xabarnomalarni
   * ko'radi»). Korxona nomidan ommaviy xabar va SMS balansidan pul — default
   * faqat rahbar. Faqat menejerga beriladi: operatorga ATAYLAB emas (reklama
   * qarori nazorat lavozimida). Qoidalarni qabul qilish (korxona majburiyati)
   * va balansni to'ldirish (pul) bu huquqqa KIRMAYDI — doim faqat rahbar.
   */
  PROMO_SMS_SEND: 'promo_sms_send',
  /**
   * MENEJER HUQUQLARI (`MANAGER_PERMISSION_GROUPS`). Bu amallar FAQAT
   * menejerni cheklaydi (`@ManagerGate`): operator va boshqa rollarning o'z
   * `@Roles` ro'yxati o'zgarmaydi.
   */
  MANAGER_ORDERS: 'manager_orders',
  MANAGER_ORDER_CANCEL: 'manager_order_cancel',
  MANAGER_CUSTOMERS: 'manager_customers',
  MANAGER_STAFF_PAY: 'manager_staff_pay',
  MANAGER_ATTENDANCE: 'manager_attendance',
} as const;

export type CompanyActionCode =
  (typeof COMPANY_ACTIONS)[keyof typeof COMPANY_ACTIONS];

export interface CompanyActionDef {
  /** Sozlanmagan korxonalar uchun — faqat rahbar (boshqalar o‘chiq). */
  defaultRoles: UserRole[];
  /** Sozlamada tanlash mumkin bo'lgan rollar (rahbardan tashqari). */
  assignableRoles: UserRole[];
}

export const COMPANY_ACTION_CATALOG: Record<
  CompanyActionCode,
  CompanyActionDef
> = {
  [COMPANY_ACTIONS.INTAKE_CONFIRM]: {
    defaultRoles: [UserRole.COMPANY_ADMIN],
    // Sexdagi jismoniy qabul — qadoqlovchi/yuvuvchi. Ofis: menejer.
    // Tartib: ofis (menejer) → sex — sozlamalar ro‘yxatida rahbardan keyin.
    assignableRoles: [UserRole.MANAGER, UserRole.PACKAGER, UserRole.WASHER],
  },
  [COMPANY_ACTIONS.WAREHOUSE_DISPATCH]: {
    defaultRoles: [UserRole.COMPANY_ADMIN],
    // Javon bilan ishlaydigan odam — qadoqlovchi/yuvuvchi. Ofis: menejer.
    assignableRoles: [UserRole.MANAGER, UserRole.PACKAGER, UserRole.WASHER],
  },
  [COMPANY_ACTIONS.ORDER_MARK_URGENT]: {
    defaultRoles: [UserRole.COMPANY_ADMIN, UserRole.OPERATOR],
    // Operator/menejer — ofisda mijoz shikoyati/navbat; kassir kerak emas.
    // Haydovchi — mijoz bilan YUZMA-YUZ: «ertaga kerak» degan gapni birinchi
    // u eshitadi. Defaultda YO'Q (bugungi xatti-harakat), korxona o'zi beradi.
    assignableRoles: [UserRole.MANAGER, UserRole.OPERATOR, UserRole.DRIVER],
  },
  [COMPANY_ACTIONS.ORDER_ITEM_REMOVE]: {
    defaultRoles: [UserRole.COMPANY_ADMIN],
    assignableRoles: [UserRole.MANAGER, UserRole.OPERATOR],
  },
  [COMPANY_ACTIONS.LOSS_RESOLVE]: {
    // Default bugungi xatti-harakat: yo'qotish bo'yicha qarorni rahbar
    // chiqaradi. Ofisda menejerga berish mumkin (tovon/yopish).
    defaultRoles: [UserRole.COMPANY_ADMIN],
    assignableRoles: [UserRole.MANAGER],
  },
  [COMPANY_ACTIONS.ITEM_LABEL_REISSUE]: {
    defaultRoles: [UserRole.COMPANY_ADMIN],
    assignableRoles: [UserRole.MANAGER, UserRole.OPERATOR],
  },
  [COMPANY_ACTIONS.RULES_EDIT]: {
    // Default bugungi xatti-harakat: qoidalarni faqat rahbar yozadi.
    defaultRoles: [UserRole.COMPANY_ADMIN],
    // Ofisda menejerga berish mumkin.
    assignableRoles: [UserRole.MANAGER],
  },
  [COMPANY_ACTIONS.VEHICLE_MANAGE]: {
    // Avtopark: standart rahbar; menejer va dispetcherlikni qiladigan
    // operatorga sozlamadan beriladi.
    defaultRoles: [UserRole.COMPANY_ADMIN],
    assignableRoles: [UserRole.MANAGER, UserRole.OPERATOR],
  },
  [COMPANY_ACTIONS.VEHICLE_ENGINE_CONTROL]: {
    // Xavfli amal — default faqat rahbar. Operatorga ATAYLAB berilmaydi:
    // dispetcherlik mashinani to'xtatish huquqini talab qilmaydi.
    defaultRoles: [UserRole.COMPANY_ADMIN],
    assignableRoles: [UserRole.MANAGER],
  },
  [COMPANY_ACTIONS.PROMOTIONS_MANAGE]: {
    defaultRoles: [UserRole.COMPANY_ADMIN],
    assignableRoles: [UserRole.MANAGER, UserRole.OPERATOR],
  },
  [COMPANY_ACTIONS.CUSTOMER_GIFT]: {
    defaultRoles: [UserRole.COMPANY_ADMIN],
    assignableRoles: [UserRole.MANAGER, UserRole.OPERATOR],
  },
  [COMPANY_ACTIONS.PROMO_SMS_SEND]: {
    defaultRoles: [UserRole.COMPANY_ADMIN],
    assignableRoles: [UserRole.MANAGER],
  },
  [COMPANY_ACTIONS.MANAGER_ORDERS]: {
    defaultRoles: [UserRole.COMPANY_ADMIN],
    assignableRoles: [UserRole.MANAGER],
  },
  [COMPANY_ACTIONS.MANAGER_ORDER_CANCEL]: {
    defaultRoles: [UserRole.COMPANY_ADMIN],
    assignableRoles: [UserRole.MANAGER],
  },
  [COMPANY_ACTIONS.MANAGER_CUSTOMERS]: {
    defaultRoles: [UserRole.COMPANY_ADMIN],
    assignableRoles: [UserRole.MANAGER],
  },
  [COMPANY_ACTIONS.MANAGER_STAFF_PAY]: {
    defaultRoles: [UserRole.COMPANY_ADMIN],
    assignableRoles: [UserRole.MANAGER],
  },
  [COMPANY_ACTIONS.MANAGER_ATTENDANCE]: {
    defaultRoles: [UserRole.COMPANY_ADMIN],
    assignableRoles: [UserRole.MANAGER],
  },
  [COMPANY_ACTIONS.EXPENSE_APPROVE]: {
    // Default bugungi xatti-harakat: faqat rahbar tasdiqlaydi.
    defaultRoles: [UserRole.COMPANY_ADMIN],
    // Kassadan pul chiqaradigan odam — kassir. Boshqa rollarda moliya
    // menyusi yo'q, shuning uchun ro'yxat ataylab bitta rol bilan tor.
    assignableRoles: [UserRole.CASHIER],
  },
};

/**
 * «Menejer huquqlari» — rahbar bitta kartada ko'radigan o'chirgichlar.
 *
 * Menejer lavozimi — NAZORAT: ko'rish doim ochiq, har bir yozish amali
 * rahbar yoqqandagina ishlaydi (standart hammasi o'chiq). Guruh bir nechta
 * amalni birga boshqaradi, chunki ular rahbar uchun bitta qaror.
 * Frontend oynasi: `modules/companies/action-permissions.ts` (guard solishtiradi).
 */
export const MANAGER_PERMISSION_GROUPS = [
  {
    key: 'orders',
    actions: [
      COMPANY_ACTIONS.MANAGER_ORDERS,
      COMPANY_ACTIONS.ORDER_MARK_URGENT,
    ],
  },
  {
    key: 'order_cancel',
    actions: [
      COMPANY_ACTIONS.MANAGER_ORDER_CANCEL,
      COMPANY_ACTIONS.ORDER_ITEM_REMOVE,
    ],
  },
  {
    key: 'workshop_handover',
    actions: [
      COMPANY_ACTIONS.INTAKE_CONFIRM,
      COMPANY_ACTIONS.WAREHOUSE_DISPATCH,
      COMPANY_ACTIONS.ITEM_LABEL_REISSUE,
    ],
  },
  { key: 'customers', actions: [COMPANY_ACTIONS.MANAGER_CUSTOMERS] },
  { key: 'staff_pay', actions: [COMPANY_ACTIONS.MANAGER_STAFF_PAY] },
  { key: 'attendance', actions: [COMPANY_ACTIONS.MANAGER_ATTENDANCE] },
  {
    key: 'vehicles',
    actions: [
      COMPANY_ACTIONS.VEHICLE_MANAGE,
      COMPANY_ACTIONS.VEHICLE_ENGINE_CONTROL,
    ],
  },
  {
    key: 'control',
    actions: [COMPANY_ACTIONS.LOSS_RESOLVE, COMPANY_ACTIONS.RULES_EDIT],
  },
  { key: 'promotions', actions: [COMPANY_ACTIONS.PROMOTIONS_MANAGE] },
  { key: 'customer_gift', actions: [COMPANY_ACTIONS.CUSTOMER_GIFT] },
  { key: 'promo_sms', actions: [COMPANY_ACTIONS.PROMO_SMS_SEND] },
] as const;

export const COMPANY_ACTION_CODES = Object.keys(
  COMPANY_ACTION_CATALOG,
) as CompanyActionCode[];

/** Bitta rol uchun: barcha xodimlar yoki faqat tanlanganlar. */
export interface RoleActionGrant {
  role: UserRole;
  /** Bo'sh yoki yo'q = shu roldagi barcha faol xodimlar. */
  userIds?: string[];
}

export interface ActionPermissionGrant {
  grants: RoleActionGrant[];
}

/**
 * Saqlangan qiymat: eski `UserRole[]` (barcha) yoki yangi `{ grants }`.
 * Kalit yo'q bo'lsa — katalogdagi default.
 */
export type StoredActionPermission = UserRole[] | ActionPermissionGrant;

/** Korxona sozlamasi: amal kodi → grant. Kalit yo'q bo'lsa — default. */
export type CompanyActionPermissions = Partial<
  Record<CompanyActionCode, StoredActionPermission>
>;

function catalogDef(action: CompanyActionCode): CompanyActionDef {
  return COMPANY_ACTION_CATALOG[action];
}

function isGrantObject(
  value: StoredActionPermission,
): value is ActionPermissionGrant {
  return (
    typeof value === 'object' &&
    value !== null &&
    !Array.isArray(value) &&
    Array.isArray(value.grants)
  );
}

/** Saqlangan qiymatni normallashtiradi (assignable rollar, dublikat yo'q). */
export function normalizeActionGrant(
  action: CompanyActionCode,
  stored?: StoredActionPermission | null,
): RoleActionGrant[] {
  const def = catalogDef(action);
  if (!stored) {
    return def.defaultRoles
      .filter((role) => role !== UserRole.COMPANY_ADMIN)
      .map((role) => ({ role }));
  }

  if (Array.isArray(stored)) {
    return [...new Set(stored)]
      .filter((role) => def.assignableRoles.includes(role))
      .map((role) => ({ role }));
  }

  if (!isGrantObject(stored)) return [];

  const seen = new Set<UserRole>();
  const grants: RoleActionGrant[] = [];
  for (const entry of stored.grants) {
    if (!entry || typeof entry !== 'object') continue;
    const role = entry.role;
    if (!def.assignableRoles.includes(role) || seen.has(role)) continue;
    seen.add(role);
    const userIds = Array.isArray(entry.userIds)
      ? [...new Set(entry.userIds)].filter(
          (id): id is string => typeof id === 'string' && id.length > 0,
        )
      : undefined;
    grants.push(userIds && userIds.length > 0 ? { role, userIds } : { role });
  }
  return grants;
}

/**
 * Amalni bajara oladigan rollar (ko'rinish uchun).
 * Korxona rahbari HAR DOIM ichida — o'zini o'zi qulflab qo'ya olmasin.
 */
export function resolveActionRoles(
  action: CompanyActionCode,
  stored?: CompanyActionPermissions | null,
): UserRole[] {
  const configured = stored?.[action];
  const grants =
    configured === undefined
      ? normalizeActionGrant(action, null)
      : Array.isArray(configured) && configured.length === 0
        ? []
        : normalizeActionGrant(action, configured);

  const roles = grants.map((g) => g.role);
  return [...new Set([UserRole.COMPANY_ADMIN, ...roles])];
}

/** Foydalanuvchi amalni bajara oladimi (rol + ixtiyoriy userIds filtri). */
export function canUserDoAction(
  userId: string | undefined,
  role: UserRole | undefined,
  action: CompanyActionCode,
  stored?: CompanyActionPermissions | null,
): boolean {
  return canUserDoActionAs(userId, role ? [role] : [], action, stored);
}

/**
 * Bir nechta «ish roli» bilan: tsex xodimi bo'limlardagi ishlari bo'yicha
 * (`workshopActingRoles`) — bittasining grant'i yetarli.
 */
export function canUserDoActionAs(
  userId: string | undefined,
  roles: readonly UserRole[],
  action: CompanyActionCode,
  stored?: CompanyActionPermissions | null,
): boolean {
  if (!roles.length) return false;
  if (roles.includes(UserRole.COMPANY_ADMIN)) return true;

  const configured = stored?.[action];
  const grants =
    configured === undefined
      ? normalizeActionGrant(action, null)
      : Array.isArray(configured) && configured.length === 0
        ? []
        : normalizeActionGrant(action, configured);

  return grants.some(
    (grant) =>
      roles.includes(grant.role) &&
      (!grant.userIds ||
        grant.userIds.length === 0 ||
        Boolean(userId && grant.userIds.includes(userId))),
  );
}

export function canRoleDoAction(
  role: UserRole | undefined,
  action: CompanyActionCode,
  stored?: CompanyActionPermissions | null,
): boolean {
  return canUserDoAction(undefined, role, action, stored);
}

/** Barcha amallar bo'yicha hisoblangan ro'yxat — mijozga shu ko'rinishda beriladi. */
export function resolveAllActionRoles(
  stored?: CompanyActionPermissions | null,
): Record<CompanyActionCode, UserRole[]> {
  return COMPANY_ACTION_CODES.reduce(
    (acc, code) => {
      acc[code] = resolveActionRoles(code, stored);
      return acc;
    },
    {} as Record<CompanyActionCode, UserRole[]>,
  );
}

/** Joriy foydalanuvchi uchun ruxsat etilgan amallar. */
export function resolveAllowedActions(
  userId: string | undefined,
  role: UserRole | undefined,
  stored?: CompanyActionPermissions | null,
  /** Tsex xodimining ish rollari (`workshopActingRoles`); yo'q — `role`. */
  actingRoles?: readonly UserRole[],
): CompanyActionCode[] {
  const roles = actingRoles ?? (role ? [role] : []);
  if (!roles.length) return [];
  return COMPANY_ACTION_CODES.filter((code) =>
    canUserDoActionAs(userId, roles, code, stored),
  );
}

/**
 * Saqlashdan oldin tozalash: noma'lum amal/rol tashlanadi, rahbar saqlanmaydi
 * (u baribir har doim qo'shiladi), dublikat olib tashlanadi.
 * Bo'sh ro'yxat saqlanadi va «faqat rahbar» degan ma'noni beradi — kalitning
 * umuman yo'qligi esa «sozlanmagan, default rollar».
 */
export function sanitizeActionPermissions(
  input: unknown,
): CompanyActionPermissions {
  if (!input || typeof input !== 'object') return {};
  const source = input as Record<string, unknown>;
  const result: CompanyActionPermissions = {};

  for (const code of COMPANY_ACTION_CODES) {
    const value = source[code];
    if (value === undefined) continue;

    const def = catalogDef(code);

    if (Array.isArray(value)) {
      const roles = [...new Set(value)].filter((role): role is UserRole =>
        def.assignableRoles.includes(role as UserRole),
      );
      result[code] = roles;
      continue;
    }

    if (typeof value === 'object' && value !== null) {
      const grantsRaw = (value as ActionPermissionGrant).grants;
      if (!Array.isArray(grantsRaw)) continue;
      const grants: RoleActionGrant[] = [];
      const seen = new Set<UserRole>();
      for (const entry of grantsRaw) {
        if (!entry || typeof entry !== 'object') continue;
        const role = entry.role;
        if (!def.assignableRoles.includes(role) || seen.has(role)) continue;
        seen.add(role);
        const userIds = Array.isArray(entry.userIds)
          ? [...new Set(entry.userIds)].filter(
              (id): id is string => typeof id === 'string' && id.length > 0,
            )
          : undefined;
        grants.push(
          userIds && userIds.length > 0 ? { role, userIds } : { role },
        );
      }
      result[code] = { grants };
    }
  }

  return result;
}
