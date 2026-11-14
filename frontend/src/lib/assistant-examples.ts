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
  | 'customerQuality'
  | 'analysisWeak'
  | 'forecast'
  | 'actionUrgent'
  | 'actionRemind'
  | 'actionMessage'
  | 'watchOrder'
  | 'watchMetric';

export type AssistantExampleGroupId =
  | 'guide'
  | 'floor'
  | 'money'
  | 'lookup'
  | 'myWork'
  | 'reports'
  | 'analysis'
  | 'actions'
  | 'watch';

export type AssistantCapabilityId =
  | 'explain'
  | 'live'
  | 'lookup'
  | 'analysis'
  | 'actions'
  | 'watch';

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
  { id: 'analysisWeak', group: 'analysis' },
  { id: 'forecast', group: 'analysis' },
  { id: 'actionUrgent', group: 'actions' },
  { id: 'actionRemind', group: 'actions' },
  { id: 'actionMessage', group: 'actions' },
  { id: 'watchOrder', group: 'watch' },
  { id: 'watchMetric', group: 'watch' },
];

const GROUP_ORDER: AssistantExampleGroupId[] = [
  'guide',
  'floor',
  'money',
  'lookup',
  'analysis',
  'actions',
  'watch',
  'myWork',
  'reports',
];

const CAPABILITIES: AssistantCapabilityId[] = [
  'explain',
  'live',
  'lookup',
  'analysis',
  'actions',
  'watch',
];

/**
 * Amal va kuzatuv namunalari — backend `ASSISTANT_ACTION_ROLES` bilan bir xil
 * rollar (aks holda namuna bosilganda «ruxsat yo‘q» chiqardi).
 */
const OFFICE_ACTION_ROLES: UserRole[] = [
  'company_admin',
  'manager',
  'operator',
  'cashier',
];
const ANALYSIS_ROLES: UserRole[] = ['company_admin', 'manager'];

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
  if (ANALYSIS_ROLES.includes(role)) groups.add('analysis');
  // Shaxsiy eslatma — hamma xodimga; qolgan amallar — ofisga.
  groups.add('actions');
  if (OFFICE_ACTION_ROLES.includes(role)) groups.add('watch');
  return groups;
}

function exampleAllowed(id: AssistantExampleId, role: UserRole | undefined): boolean {
  if (id === 'customerByName' || id === 'customerByPhone') {
    return !!role && CUSTOMER_LOOKUP_ROLES.includes(role);
  }
  if (id === 'orderWhere' || id === 'orderWhyLate') {
    return !!role && LOOKUP_ROLES.includes(role) && role !== 'super_admin';
  }
  if (id === 'actionUrgent' || id === 'actionMessage' || id === 'watchOrder') {
    return !!role && OFFICE_ACTION_ROLES.includes(role);
  }
  if (id === 'watchMetric' || id === 'analysisWeak' || id === 'forecast') {
    return !!role && ANALYSIS_ROLES.includes(role);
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
  if (role === 'company_admin') return ['analysisWeak', 'todayFloor', 'topDebt'];
  if (role === 'cashier') return ['todayCash', 'pendingExpense', 'topDebt'];
  if (role === 'manager') return ['analysisWeak', 'todayFloor', 'lateDelivery'];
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
