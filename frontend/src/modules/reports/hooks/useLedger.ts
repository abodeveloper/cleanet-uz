import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { appToast } from '@/lib/app-toast';
import { ledgerApi } from '../api/ledger.api';

export function useLedgerBalances() {
  return useQuery({
    queryKey: ['ledger', 'balances'],
    queryFn: ledgerApi.getBalances,
  });
}

export function useLedgerReconcile() {
  return useQuery({
    queryKey: ['ledger', 'reconcile'],
    queryFn: ledgerApi.reconcile,
  });
}

export function useLedgerRebuild() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => ledgerApi.rebuild(),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['ledger'] });
      appToast.success('finance.ledger.toastRebuilt');
    },
    onError: appToast.fromError,
  });
}
