import {
  BadRequestException,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { ORDER_STATUS_FLOW, OrderLifecycleStatus } from '../enums';

@Injectable()
export class OrderLifecycleService {
  assertTransition(
    current: OrderLifecycleStatus,
    next: OrderLifecycleStatus,
    isRewash = false,
  ): void {
    if (current === next) {
      return;
    }

    if (
      isRewash &&
      (current === OrderLifecycleStatus.PACKAGED ||
        current === OrderLifecycleStatus.PACKAGING ||
        current === OrderLifecycleStatus.WASHED) &&
      (next === OrderLifecycleStatus.WASHING ||
        next === OrderLifecycleStatus.QUEUED)
    ) {
      return;
    }

    const currentIndex = ORDER_STATUS_FLOW.indexOf(current);
    const nextIndex = ORDER_STATUS_FLOW.indexOf(next);

    if (currentIndex === -1 || nextIndex === -1) {
      throw new BadRequestException("Noto'g'ri buyurtma holati");
    }

    if (nextIndex !== currentIndex + 1) {
      throw new BadRequestException(
        `Holat o'tishi ruxsat etilmagan: ${current} -> ${next}`,
      );
    }
  }

  assertRoleCanTransition(role: string, next: OrderLifecycleStatus): void {
    const roleTransitions: Record<string, OrderLifecycleStatus[]> = {
      operator: [OrderLifecycleStatus.PENDING, OrderLifecycleStatus.IN_TRANSIT],
      driver: [
        OrderLifecycleStatus.IN_TRANSIT,
        OrderLifecycleStatus.QUEUED,
        OrderLifecycleStatus.OUT_FOR_DELIVERY,
        OrderLifecycleStatus.COMPLETED,
      ],
      washer: [
        OrderLifecycleStatus.QUEUED,
        OrderLifecycleStatus.WASHING,
        OrderLifecycleStatus.WASHED,
      ],
      packager: [
        OrderLifecycleStatus.WASHED,
        OrderLifecycleStatus.PACKAGING,
        OrderLifecycleStatus.PACKAGED,
        OrderLifecycleStatus.WASHING,
        OrderLifecycleStatus.QUEUED,
      ],
      on_site_washer: [
        OrderLifecycleStatus.IN_TRANSIT,
        OrderLifecycleStatus.WASHING,
        OrderLifecycleStatus.COMPLETED,
      ],
      company_admin: ORDER_STATUS_FLOW,
      super_admin: ORDER_STATUS_FLOW,
    };

    const allowed = roleTransitions[role];
    if (!allowed?.includes(next)) {
      throw new ForbiddenException("Bu holatni o'zgartirish uchun ruxsat yo'q");
    }
  }
}
