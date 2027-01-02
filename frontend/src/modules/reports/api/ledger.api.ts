import { api } from '@/api';

export type LedgerAccount =
  | 'cash'
  | 'click'
  | 'rahmat'
  | 'bank'
  | 'revenue'
  | 'operating_expense'
  | 'salary_expense'
  | 'employee_payable'
  | 'cash_over_short'
  | 'opening_equity'
  | 'owner_equity'
  | 'card';

export interface LedgerBalance {
  account: LedgerAccount;
  debit: string;
  credit: string;
  balance: string;
}

export interface LedgerReconcileCheck {
  label: string;
  ledger: string;
  legacy: string;
  diff: string;
}

export interface LedgerReconcile {
  ok: boolean;
  checks: LedgerReconcileCheck[];
}

export interface LedgerRebuildResult {
  inserted: number;
  reconcile: LedgerReconcile;
}

export const ledgerApi = {
  getBalances: () =>
    api.get<LedgerBalance[]>('/ledger/balances').then((r) => r.data),
  reconcile: () =>
    api.get<LedgerReconcile>('/ledger/reconcile').then((r) => r.data),
  rebuild: () =>
    api.post<LedgerRebuildResult>('/ledger/rebuild').then((r) => r.data),
};
