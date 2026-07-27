import { useQuery } from '@tanstack/react-query';
import { analyticsApi, type DateRangeParams } from '../api/analytics.api';

const KEY = 'reports-analytics';

export function useOverviewReport(range: DateRangeParams) {
  return useQuery({
    queryKey: [KEY, 'overview', range],
    queryFn: () => analyticsApi.overview(range),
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

export function usePnlReport(range: DateRangeParams) {
  return useQuery({
    queryKey: [KEY, 'pnl', range],
    queryFn: () => analyticsApi.pnl(range),
  });
}

export function useCashFlowReport(range: DateRangeParams) {
  return useQuery({
    queryKey: [KEY, 'cash-flow', range],
    queryFn: () => analyticsApi.cashFlow(range),
  });
}
