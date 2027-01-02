import { currentDriverGuide, STAFF_GUIDES } from '@/modules/guide';
import { useMyBreakdown } from '@/modules/dispatch';
import { useTasksSummary } from '@/modules/orders';
import { useDriverFlow } from '@/modules/orders/hooks/useDriverFlow';
import { useDriverRoute } from '@/modules/orders/hooks/useDriverRoute';
import { driverTodayKeys, firstRouteStop } from '@/modules/orders/utils/driver-now';
import { GuideButton } from './GuideButton';

/** Haydovchi yo'riqnomasi; hozirgi holat — «Hozir» sahifasi allaqachon olgan ma'lumotdan. */
export function DriverGuideButton({ compact }: { compact?: boolean }) {
  const { step, paused } = useDriverFlow();
  const route = useDriverRoute().data;
  const active = useTasksSummary().data?.activeStop;
  const fault = useMyBreakdown().data?.fault;
  const now = currentDriverGuide({
    broken: Boolean(fault),
    paused,
    step,
    leg: active?.leg ?? firstRouteStop(driverTodayKeys(route))?.phase ?? null,
  });
  return <GuideButton {...STAFF_GUIDES.driver} now={now} compact={compact} />;
}
