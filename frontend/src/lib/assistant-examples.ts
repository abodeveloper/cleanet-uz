import type { UserRole } from '@/stores/auth-store';

export type AssistantExampleId =
  | 'pageHow'
  | 'roleHow'
  | 'todayFloor'
  | 'lateDelivery'
  | 'pendingExpense'
  | 'todayCash'
  | 'topDebt'
  | 'orderWhere'
  | 'orderWhyLate'
  | 'customerByName'
  | 'customerByPhone'
  | 'myQueue'
  | 'myMonth'
  | 'monthOverview'
  | 'customerQuality';

export type AssistantExampleGroupId =
  | 'guide'
  | 'floor'
  | 'money'
  | 'lookup'
  | 'myWork'
  | 'reports';

export type AssistantCapabilityId = 'explain' | 'live' | 'lookup';

export type AssistantExample = {
  id: AssistantExampleId;
  group: AssistantExampleGroupId;
};

const ALL_EXAMPLES: AssistantExample[] = [
  { id: 'pageHow', group: 'guide' },
  { id: 'roleHow', group: 'guide' },
  { id: 'todayFloor', group: 'floor' },
  { id: 'lateDelivery', group: 'floor' },
  { id: 'pendingExpense', group: 'money' },
  { id: 'todayCash', group: 'money' },
  { id: 'topDebt', group: 'money' },
  { id: 'orderWhere', group: 'lookup' },
  { id: 'orderWhyLate', group: 'lookup' },
  { id: 'customerByName', group: 'lookup' },
  { id: 'customerByPhone', group: 'lookup' },
  { id: 'myQueue', group: 'myWork' },
  { id: 'myMonth', group: 'myWork' },
  { id: 'monthOverview', group: 'reports' },
  { id: 'customerQuality', group: 'reports' },
];

const GROUP_ORDER: AssistantExampleGroupId[] = [
  'guide',
  'floor',
  'money',
  'lookup',
  'myWork',
  'reports',
];

const CAPABILITIES: AssistantCapabilityId[] = ['explain', 'live', 'lookup'];

const FLOOR_ROLES: UserRole[] = ['company_admin', 'manager', 'operator', 'cashier'];
const MONEY_ROLES: UserRole[] = ['company_admin', 'cashier'];
const LOOKUP_ROLES: UserRole[] = [
  'company_admin',
  'manager',
  'operator',
  'cashier',
  'driver',
  'washer',
  'packager',
  'on_site_washer',
];
const CUSTOMER_LOOKUP_ROLES: UserRole[] = [
  'company_admin',
  'manager',
  'operator',
  'cashier',
];
const MY_WORK_ROLES: UserRole[] = [
  'driver',
  'washer',
  'packager',
  'on_site_washer',
  'manager',
  'operator',
  'cashier',
];

function groupsForRole(role: UserRole | undefined): Set<AssistantExampleGroupId> {
  const groups = new Set<AssistantExampleGroupId>(['guide']);
  if (!role || role === 'super_admin') return groups;

  if (FLOOR_ROLES.includes(role)) groups.add('floor');
  if (MONEY_ROLES.includes(role)) groups.add('money');
  if (LOOKUP_ROLES.includes(role)) groups.add('lookup');
  if (MY_WORK_ROLES.includes(role)) groups.add('myWork');
  if (role === 'company_admin' || role === 'manager') groups.add('reports');
  return groups;
}

function exampleAllowed(id: AssistantExampleId, role: UserRole | undefined): boolean {
  if (id === 'customerByName' || id === 'customerByPhone') {
    return !!role && CUSTOMER_LOOKUP_ROLES.includes(role);
  }
  if (id === 'orderWhere' || id === 'orderWhyLate') {
    return !!role && LOOKUP_ROLES.includes(role) && role !== 'super_admin';
  }
  return true;
}

export function getAssistantCapabilities(): AssistantCapabilityId[] {
  return CAPABILITIES;
}

export function getAssistantExampleGroups(role: UserRole | undefined) {
  const allowed = groupsForRole(role);
  return GROUP_ORDER.filter((g) => allowed.has(g)).map((group) => ({
    group,
    examples: ALL_EXAMPLES.filter(
      (e) => e.group === group && exampleAllowed(e.id, role),
    ),
  }));
}

/** Namuna matndagi to‘ldirish belgisi — inputga tushganda tanlanadi. */
export const PROMPT_FILL_TOKEN = '___';

/** Bo‘sh chat uchun rolga mos savollar (soxta ID/telefon yo‘q). */
export function getAssistantStarters(role: UserRole | undefined): AssistantExampleId[] {
  if (!role || role === 'super_admin') return ['pageHow', 'roleHow'];
  if (role === 'company_admin') return ['todayFloor', 'topDebt', 'monthOverview'];
  if (role === 'cashier') return ['todayCash', 'pendingExpense', 'topDebt'];
  if (role === 'manager') return ['todayFloor', 'lateDelivery', 'monthOverview'];
  if (role === 'operator') return ['todayFloor', 'lateDelivery', 'pageHow'];
  if (
    role === 'driver' ||
    role === 'washer' ||
    role === 'packager' ||
    role === 'on_site_washer'
  ) {
    return ['myQueue', 'myMonth', 'pageHow'];
  }
  return ['pageHow', 'roleHow'];
}
