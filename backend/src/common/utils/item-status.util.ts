import { ORDER_STATUS_FLOW, OrderLifecycleStatus, UserRole } from '../enums';

const ROLE_ITEM_TRANSITIONS: Partial<
  Record<UserRole, Partial<Record<OrderLifecycleStatus, OrderLifecycleStatus>>>
> = {
  [UserRole.DRIVER]: {
    [OrderLifecycleStatus.PENDING]: OrderLifecycleStatus.IN_TRANSIT,
    [OrderLifecycleStatus.IN_TRANSIT]: OrderLifecycleStatus.QUEUED,
    [OrderLifecycleStatus.READY_FOR_DELIVERY]:
      OrderLifecycleStatus.OUT_FOR_DELIVERY,
    [OrderLifecycleStatus.OUT_FOR_DELIVERY]: OrderLifecycleStatus.COMPLETED,
  },
  [UserRole.WASHER]: {
    [OrderLifecycleStatus.QUEUED]: OrderLifecycleStatus.WASHING,
    [OrderLifecycleStatus.WASHING]: OrderLifecycleStatus.WASHED,
  },
  [UserRole.PACKAGER]: {
    [OrderLifecycleStatus.WASHED]: OrderLifecycleStatus.PACKAGING,
    [OrderLifecycleStatus.PACKAGING]: OrderLifecycleStatus.PACKAGED,
  },
  [UserRole.ON_SITE_WASHER]: {
    [OrderLifecycleStatus.PENDING]: OrderLifecycleStatus.IN_TRANSIT,
    [OrderLifecycleStatus.IN_TRANSIT]: OrderLifecycleStatus.WASHING,
    [OrderLifecycleStatus.WASHING]: OrderLifecycleStatus.COMPLETED,
  },
};

export function getNextItemStatusForRole(
  role: UserRole,
  current: OrderLifecycleStatus,
): OrderLifecycleStatus | null {
  const mapped = ROLE_ITEM_TRANSITIONS[role]?.[current];
  if (mapped) return mapped;

  if (
    role === UserRole.COMPANY_ADMIN ||
    role === UserRole.MANAGER ||
    role === UserRole.SUPER_ADMIN
  ) {
    const currentIndex = ORDER_STATUS_FLOW.indexOf(current);
    if (currentIndex >= 0 && currentIndex < ORDER_STATUS_FLOW.length - 1) {
      return ORDER_STATUS_FLOW[currentIndex + 1];
    }
  }

  return null;
}
