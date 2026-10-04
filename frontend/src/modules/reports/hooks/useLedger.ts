import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { appToast } from '@/lib/app-toast';
import { ledgerApi } from '../api/ledger.api';

export function useLedgerBalances(enabled = true) {
  return useQuery({
    queryKey: ['ledger', 'balances'],
    queryFn: ledgerApi.getBalances,
    enabled,
  });
}

export function useLedgerReconcile(enabled = true) {
  return useQuery({
    queryKey: ['ledger', 'reconcile'],
    queryFn: ledgerApi.reconcile,
    enabled,
  });
}

export function useLedgerRebuild() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => ledgerApi.rebuild(),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['ledger'] });
      // Kassalar balansi ham daftardan — qayta qurilgach yangilansin.
      queryClient.invalidateQueries({ queryKey: ['money'] });
      appToast.success('finance.ledger.toastRebuilt');
    },
    onError: appToast.fromError,
  });
}
