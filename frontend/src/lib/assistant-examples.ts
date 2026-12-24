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
  | 'myTasks'
  | 'myPayday'
  | 'myRate'
  | 'myLate'
  | 'monthOverview'
  | 'customerQuality'
  | 'analysisWeak'
  | 'forecast'
  | 'actionUrgent'
  | 'actionRemind'
  | 'actionMessage'
  | 'actionReschedule'
  | 'actionDeadline'
  | 'actionLead'
  | 'actionAbsent'
  | 'actionApprove'
  | 'pendingMine'
  | 'readyCalls'
  | 'whoDoes'
  | 'actionReport'
  | 'actionMyReport'
  | 'actionOrder'
  | 'actionCustomer'
  | 'actionGroup'
  | 'actionComplaint'
  | 'actionOffice'
  | 'orderAddress'
  | 'watchOrder'
  | 'watchPaid'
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
  { id: 'pendingMine', group: 'floor' },
  { id: 'readyCalls', group: 'floor' },
  { id: 'whoDoes', group: 'floor' },
  { id: 'pendingExpense', group: 'money' },
  { id: 'todayCash', group: 'money' },
  { id: 'topDebt', group: 'money' },
  { id: 'orderWhere', group: 'lookup' },
  { id: 'orderWhyLate', group: 'lookup' },
  { id: 'customerByName', group: 'lookup' },
  { id: 'customerByPhone', group: 'lookup' },
  { id: 'myTasks', group: 'myWork' },
  { id: 'myQueue', group: 'myWork' },
  { id: 'myMonth', group: 'myWork' },
  { id: 'myPayday', group: 'myWork' },
  { id: 'myRate', group: 'myWork' },
  { id: 'myLate', group: 'myWork' },
  { id: 'monthOverview', group: 'reports' },
  { id: 'customerQuality', group: 'reports' },
  { id: 'analysisWeak', group: 'analysis' },
  { id: 'forecast', group: 'analysis' },
  { id: 'orderAddress', group: 'lookup' },
  { id: 'actionOrder', group: 'actions' },
  { id: 'actionUrgent', group: 'actions' },
  { id: 'actionRemind', group: 'actions' },
  { id: 'actionMessage', group: 'actions' },
  { id: 'actionGroup', group: 'actions' },
  { id: 'actionCustomer', group: 'actions' },
  { id: 'actionComplaint', group: 'actions' },
  { id: 'actionOffice', group: 'actions' },
  { id: 'actionReschedule', group: 'actions' },
  { id: 'actionDeadline', group: 'actions' },
  { id: 'actionLead', group: 'actions' },
  { id: 'actionAbsent', group: 'actions' },
  { id: 'actionApprove', group: 'actions' },
  { id: 'actionReport', group: 'actions' },
  { id: 'actionMyReport', group: 'actions' },
  { id: 'watchOrder', group: 'watch' },
  { id: 'watchPaid', group: 'watch' },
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
const FIELD_ROLES: UserRole[] = ['driver', 'washer', 'packager', 'on_site_washer'];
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
  // Ishlar ro‘yxati (`my_tasks`) — faqat dala va tsex xodimida, ofisda soni bor.
  if (id === 'myTasks') return !!role && FIELD_ROLES.includes(role);
  // Huquqi sozlanadi; aniq qarori borlar — rahbar va kassir.
  if (id === 'actionApprove') return role === 'company_admin' || role === 'cashier';
  if (id === 'pendingMine') {
    return !!role && ['company_admin', 'manager', 'operator', 'cashier'].includes(role);
  }
  if (['actionReschedule', 'actionDeadline', 'actionLead', 'readyCalls', 'whoDoes'].includes(id)) {
    return role === 'company_admin' || role === 'manager' || role === 'operator';
  }
  if (id === 'actionOrder' || id === 'actionGroup' || id === 'actionComplaint') {
    return role === 'company_admin' || role === 'manager' || role === 'operator';
  }
  // Dala xodimi — faqat o‘z buyurtmasi mijoziga (server tekshiradi).
  if (id === 'actionCustomer' || id === 'orderAddress') {
    return (
      !!role &&
      ['company_admin', 'manager', 'operator', 'driver', 'on_site_washer'].includes(role)
    );
  }
  if (id === 'actionOffice') return !!role && FIELD_ROLES.includes(role);
  if (id === 'actionAbsent') return role === 'company_admin' || role === 'manager';
  if (id === 'actionReport') return !!role && ANALYSIS_ROLES.includes(role);
  if (id === 'actionMyReport') return !!role && FIELD_ROLES.includes(role);
  if (id === 'myQueue') return !role || !FIELD_ROLES.includes(role);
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

/** Bo‘sh chatdagi ish turi: AI nima qila olishi + bitta namuna. */
export type AssistantStarterKind =
  | 'analyse'
  | 'status'
  | 'cash'
  | 'find'
  | 'act'
  | 'remind'
  | 'myWork'
  | 'myPay'
  | 'page'
  | 'role';

export type AssistantStarter = { kind: AssistantStarterKind; example: AssistantExampleId };

/** Hamma rolda buyurtma holati: qarzdorlar misoli rad etildi (egasi, 2026-12-24). */
const FIND: AssistantStarter = { kind: 'find', example: 'orderWhere' };
const URGENT: AssistantStarter = { kind: 'act', example: 'actionUrgent' };
const REMIND: AssistantStarter = { kind: 'remind', example: 'actionRemind' };

/**
 * Bo‘sh chat: har rolga to‘rttagacha ish turi (egasi tanlagan maket, 2026-12-24).
 * Namuna shu rolga «Nima so‘rash mumkin?» da ham ko‘rinadigan bo‘lishi shart.
 */
export function getAssistantStarters(role: UserRole | undefined): AssistantStarter[] {
  switch (role) {
    case 'company_admin':
      return [{ kind: 'analyse', example: 'analysisWeak' }, FIND, URGENT, REMIND];
    case 'manager':
      return [{ kind: 'analyse', example: 'analysisWeak' }, FIND, URGENT, REMIND];
    case 'operator':
      return [{ kind: 'status', example: 'todayFloor' }, FIND, URGENT, REMIND];
    case 'cashier':
      return [{ kind: 'cash', example: 'todayCash' }, FIND, URGENT, REMIND];
    case 'driver':
    case 'washer':
    case 'packager':
    case 'on_site_washer':
      return [{ kind: 'myWork', example: 'myTasks' }, { kind: 'myPay', example: 'myPayday' }, FIND, REMIND];
    default:
      return [{ kind: 'page', example: 'pageHow' }, { kind: 'role', example: 'roleHow' }];
  }
}
