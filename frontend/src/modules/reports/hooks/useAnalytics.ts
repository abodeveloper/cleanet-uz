import { useQuery } from '@tanstack/react-query';
import { analyticsApi, type DateRangeParams } from '../api/analytics.api';

const KEY = 'reports-analytics';

export function useOverviewReport(range: DateRangeParams) {
  return useQuery({
    queryKey: [KEY, 'overview', range],
    queryFn: () => analyticsApi.overview(range),
  });
}

export function useLeadFunnelReport(range: DateRangeParams, enabled = true) {
  return useQuery({
    queryKey: [KEY, 'lead-funnel', range],
    queryFn: () => analyticsApi.leadFunnel(range),
    enabled,
  });
}

export function useLeadResultsReport(range: DateRangeParams) {
  return useQuery({
    queryKey: [KEY, 'lead-results', range],
    queryFn: () => analyticsApi.leadResults(range),
    placeholderData: (prev) => prev,
  });
}

export function useLeadOperatorReport(userId: string | undefined, range: DateRangeParams) {
  return useQuery({
    queryKey: [KEY, 'lead-operator', userId, range],
    queryFn: () => analyticsApi.leadOperator(userId as string, range),
    enabled: !!userId,
    placeholderData: (prev) => prev,
  });
}

export function useMyLeadResults(range: DateRangeParams) {
  return useQuery({
    queryKey: [KEY, 'my-leads', range],
    queryFn: () => analyticsApi.myLeadResults(range),
    placeholderData: (prev) => prev,
  });
}

export function useOrdersReport(range: DateRangeParams) {
  return useQuery({
    queryKey: [KEY, 'orders', range],
    queryFn: () => analyticsApi.orders(range),
  });
}

export function useServicesReport(range: DateRangeParams) {
  return useQuery({
    queryKey: [KEY, 'services', range],
    queryFn: () => analyticsApi.services(range),
  });
}

export function useCustomersReport(range: DateRangeParams) {
  return useQuery({
    queryKey: [KEY, 'customers', range],
    queryFn: () => analyticsApi.customers(range),
  });
}

export function useWorkforceReport(range: DateRangeParams) {
  return useQuery({
    queryKey: [KEY, 'workforce', range],
    queryFn: () => analyticsApi.workforce(range),
  });
}

export function useWorkforceDetail(
  workerId: string | undefined,
  range: DateRangeParams,
) {
  return useQuery({
    queryKey: [KEY, 'workforce', workerId, range],
    queryFn: () => analyticsApi.workforceDetail(workerId!, range),
    enabled: !!workerId,
  });
}

export function useMyWorkforceDetail(range: DateRangeParams) {
  return useQuery({
    queryKey: [KEY, 'me-workforce', range],
    queryFn: () => analyticsApi.myWorkforce(range),
  });
}

export function useWorkforceWorkLines(
  workerId: string | 'me' | undefined,
  range: DateRangeParams,
  filter: {
    day?: string;
    serviceId?: string;
    orderId?: string;
    rewash?: boolean;
  } | null,
) {
  return useQuery({
    queryKey: [KEY, 'workforce-lines', workerId, range, filter],
    queryFn: () =>
      analyticsApi.workforceLines(workerId!, { ...range, ...filter! }),
    enabled:
      !!workerId &&
      !!filter &&
      (!!filter.day ||
        !!filter.serviceId ||
        !!filter.orderId ||
        !!filter.rewash),
  });
}

export function useOperatorDayOrders(
  workerId: string | 'me' | undefined,
  range: DateRangeParams,
  day: string | null,
) {
  return useQuery({
    queryKey: [KEY, 'operator-day-orders', workerId, range, day],
    queryFn: () =>
      analyticsApi.operatorDayOrders(workerId!, { ...range, day: day! }),
    enabled: !!workerId && !!day,
  });
}

export function useDriverDayTrips(
  workerId: string | 'me' | undefined,
  range: DateRangeParams,
  day: string | null,
) {
  return useQuery({
    queryKey: [KEY, 'driver-day-trips', workerId, range, day],
    queryFn: () =>
      analyticsApi.driverDayTrips(workerId!, { ...range, day: day! }),
    enabled: !!workerId && !!day,
  });
}

export function usePnlReport(range: DateRangeParams) {
  return useQuery({
    queryKey: [KEY, 'pnl', range],
    queryFn: () => analyticsApi.pnl(range),
  });
}

export function useLossesReport(range: DateRangeParams) {
  return useQuery({
    queryKey: [KEY, 'losses', range],
    queryFn: () => analyticsApi.losses(range),
  });
}

export function useCashFlowReport(range: DateRangeParams) {
  return useQuery({
    queryKey: [KEY, 'cash-flow', range],
    queryFn: () => analyticsApi.cashFlow(range),
  });
}
