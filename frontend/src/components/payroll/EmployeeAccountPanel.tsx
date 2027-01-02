import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Gavel, Gift, Plus } from 'lucide-react';
import { LoadingState, ConfirmDialog } from '@/components/common';
import {
  RecordEmployeePaymentDialog,
  type EditablePayment,
} from '@/components/finance/RecordEmployeePaymentDialog';
import { RecordAdjustmentDialog } from '@/components/finance/RecordAdjustmentDialog';
import { AccountStatementView } from '@/components/payroll/AccountStatementView';
import { SelfPayoutRequests } from '@/components/payroll/SelfPayoutRequests';
import { CancelAdjustmentDialog } from '@/components/payroll/CancelAdjustmentDialog';
import { CompensationPlanDialog } from '@/components/payroll/CompensationPlanDialog';
import { Button } from '@/components/ui/button';
import {
  useAccountStatement,
  useBaseRateHistory,
  useCompensationPlan,
  useDeletePayment,
  useDeleteAdjustment,
  useCancelAdjustment,
  needsOwnerApproval,
  type PaymentType,
  type StatementRow,
} from '@/modules/payroll';
import { useAuthStore } from '@/stores/auth-store';
import { formatMoney } from '@/lib/utils';
import { useTranslation } from '@/i18n';

/**
 * Xodim kartasining «Hisob» tabi (`/users/:id?tab=account`) — xodimning o'z
 * «Hisobim» sahifasi bilan AYNAN bir xil ko'chirma, ustiga pul amallari
 * (to'lov, mukofot, jarima). Ilgari bu alohida sahifa edi
 * (`/payroll/accounts/:id`) va rahbar bitta xodim uchun uch sahifa
 * orasida sakrardi; eski manzil shu tabga yo'naltiriladi.
 * Hammasi `AccountStatementView` da — amallar ham qatorning o'zida.
 */
export function EmployeeAccountPanel({ workerId }: { workerId: string }) {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const month = params.get('month') ?? undefined;
  const { data, isLoading, isFetching } = useAccountStatement(workerId, month);
  const { data: plan } = useCompensationPlan(workerId);
  // Tarif TARIXI — «nimadan nimaga va qachondan». Ilgari bu javob faqat
  // tahrir oynasining ichida bor edi.
  const rateHistory = useBaseRateHistory(workerId);
  const [planOpen, setPlanOpen] = useState(false);
  const del = useDeletePayment();
  const delAdj = useDeleteAdjustment();
  const cancelAdj = useCancelAdjustment();
  const role = useAuthStore((s) => s.user?.role);
  const isAdmin = role === 'company_admin';
  const canEditPayment = isAdmin || role === 'cashier';
  // Kassirga berilgan pulni kassir tahrirlamaydi (server ham rad etadi).
  const me = useAuthStore((s) => s.user);
  const held = !!needsOwnerApproval(me, { id: workerId, role: data?.role });

  const [payOpen, setPayOpen] = useState(false);
  const [adjKind, setAdjKind] = useState<'bonus' | 'penalty' | null>(null);
  const [editPayment, setEditPayment] = useState<EditablePayment | null>(null);
  const [payPrefill, setPayPrefill] = useState<{
    type: PaymentType;
    amount: number;
  } | null>(null);

  // Chiqim ro'yxatidagi «Qaytarish» shu sahifaga `?reimburse=<summa>` bilan
  // olib keladi: to'lov oynasi «Xarajatni qaytarish» turi va qolgan summa
  // bilan ochiladi. Pul berish BITTA joyda qoladi, unga ikki sahifadan
  // yetib boriladi. Parametr darhol olib tashlanadi — sahifa yangilansa
  // oyna qayta ochilmasin.
  const reimburseParam = params.get('reimburse');
  useEffect(() => {
    if (!reimburseParam || !data || !canEditPayment) return;
    const wanted = Number(reimburseParam);
    const amount = Math.min(
      Number.isFinite(wanted) && wanted > 0 ? wanted : data.reimbursable,
      data.reimbursable,
    );
    if (amount > 0.009) {
      setEditPayment(null);
      setPayPrefill({ type: 'reimbursement', amount });
      setPayOpen(true);
    }
    setParams(
      (prev) => {
        const next = new URLSearchParams(prev);
        next.delete('reimburse');
        return next;
      },
      { replace: true },
    );
  }, [reimburseParam, data, canEditPayment, setParams]);
  const [deleteTarget, setDeleteTarget] = useState<{
    id: string;
    amount: number;
    kind: 'payout' | 'bonus' | 'penalty';
    paidInCash?: boolean;
  } | null>(null);

  const [cancelTarget, setCancelTarget] = useState<{
    id: string;
    kind: 'bonus' | 'penalty';
    amount: number;
  } | null>(null);

  const setMonth = (next: string) => {
    const p = new URLSearchParams(params);
    if (data && next === data.currentMonth) p.delete('month');
    else p.set('month', next);
    setParams(p, { replace: true });
  };

  const openCreate = () => {
    setEditPayment(null);
    setPayPrefill(null);
    setPayOpen(true);
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    if (deleteTarget.kind === 'payout') {
      await del.mutateAsync(deleteTarget.id);
    } else {
      await delAdj.mutateAsync({ id: deleteTarget.id, kind: deleteTarget.kind });
    }
    setDeleteTarget(null);
  };

  const toDelete = (row: StatementRow) => {
    if (!row.id) return;
    setDeleteTarget({
      id: row.id,
      amount: row.amount,
      kind: row.kind === 'payout' ? 'payout' : row.kind === 'bonus' ? 'bonus' : 'penalty',
      paidInCash: !!row.paidOut,
    });
  };

  return (
    <div>
      {/* Pul amallari — ko'chirma ustida. Telefonda asosiy amal («To'lov
          berish») to'liq kenglikda va tepada, ostida «Mukofot» va «Jarima». */}
      {data && canEditPayment ? (
        <div className="mb-4 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap sm:justify-end">
          <Button className="order-first col-span-2 sm:order-none sm:col-auto" onClick={openCreate}>
            <Plus className="size-4" />
            {t('payroll.accounts.recordPayment')}
          </Button>
          <Button variant="outline" onClick={() => setAdjKind('bonus')}>
            <Gift className="size-4" />
            {t('payroll.adjustment.openBonus')}
          </Button>
          <Button variant="outline" onClick={() => setAdjKind('penalty')}>
            <Gavel className="size-4" />
            {t('payroll.adjustment.openPenalty')}
          </Button>
        </div>
      ) : null}

      {canEditPayment ? <SelfPayoutRequests workerId={workerId} className="mb-4" /> : null}

      {isLoading || !data ? (
        <LoadingState kind="data" />
      ) : (
        <>
          <AccountStatementView
            statement={data}
            isFetching={isFetching}
            onMonthChange={setMonth}
            tabParam="accountTab"
            orderLinks
            plan={plan}
            baseRates={rateHistory.data?.rates}
            onEditPlan={isAdmin ? () => setPlanOpen(true) : undefined}
            actions={{
              onEditPayout: canEditPayment && !held
                ? (row) => {
                    if (!row.id) return;
                    setPayPrefill(null);
                    setEditPayment({
                      id: row.id,
                      amount: String(row.amount),
                      type: (row.paymentType ?? 'settlement') as PaymentType,
                      note: row.note ?? null,
                    });
                    setPayOpen(true);
                  }
                : undefined,
              onDeletePayout: isAdmin ? toDelete : undefined,
              onDeleteAdjustment: isAdmin ? toDelete : undefined,
              onCancelAdjustment: isAdmin
                ? (row) => {
                    if (!row.id) return;
                    setCancelTarget({
                      id: row.id,
                      kind: row.kind === 'bonus' ? 'bonus' : 'penalty',
                      amount: row.amount,
                    });
                  }
                : undefined,
              onReimburse: canEditPayment
                ? (amount) => {
                    setEditPayment(null);
                    setPayPrefill({ type: 'reimbursement', amount });
                    setPayOpen(true);
                  }
                : undefined,
            }}
          />

          <RecordEmployeePaymentDialog
            open={payOpen}
            onOpenChange={(v) => {
              setPayOpen(v);
              if (!v) {
                setEditPayment(null);
                setPayPrefill(null);
              }
            }}
            workerId={data.workerId}
            workerName={data.workerName}
            workerRole={data.role}
            payout={data.payout ?? null}
            leftOn={data.leftOn ?? null}
            balance={data.balance}
            reimbursable={data.reimbursable}
            payment={editPayment}
            prefill={payPrefill}
          />

          {adjKind ? (
            <RecordAdjustmentDialog
              open
              kind={adjKind}
              onOpenChange={(open) => {
                if (!open) setAdjKind(null);
              }}
              workerId={data.workerId}
              workerName={data.workerName}
              workerRole={data.role}
            />
          ) : null}

          <CompensationPlanDialog
            workerId={planOpen ? data.workerId : null}
            workerName={data.workerName}
            open={planOpen}
            onOpenChange={setPlanOpen}
          />

          <CancelAdjustmentDialog
            target={cancelTarget}
            onOpenChange={(open) => {
              if (!open) setCancelTarget(null);
            }}
            isLoading={cancelAdj.isPending}
            onConfirm={async (reason) => {
              if (!cancelTarget) return;
              await cancelAdj.mutateAsync({ id: cancelTarget.id, reason });
              setCancelTarget(null);
            }}
          />

          <ConfirmDialog
            open={deleteTarget !== null}
            onOpenChange={(v) => {
              if (!v) setDeleteTarget(null);
            }}
            title={
              deleteTarget?.kind === 'bonus'
                ? t('payroll.adjustment.deleteTitleBonus')
                : deleteTarget?.kind === 'penalty'
                  ? t('payroll.adjustment.deleteTitlePenalty')
                  : t('payroll.accounts.deletePaymentTitle')
            }
            description={
              deleteTarget?.kind === 'bonus'
                ? deleteTarget.paidInCash
                  ? t('payroll.adjustment.deleteDescBonusPaid', {
                      amount: formatMoney(deleteTarget.amount),
                    })
                  : t('payroll.adjustment.deleteDescBonus', {
                      amount: formatMoney(deleteTarget.amount),
                    })
                : deleteTarget?.kind === 'penalty'
                  ? t('payroll.adjustment.deleteDescPenalty', {
                      amount: formatMoney(deleteTarget.amount),
                    })
                  : t('payroll.accounts.deletePaymentDesc', {
                      type: t('payroll.statement.rows.payout'),
                      amount: formatMoney(deleteTarget?.amount ?? 0),
                    })
            }
            isLoading={del.isPending || delAdj.isPending}
            onConfirm={handleDelete}
          />
        </>
      )}
    </div>
  );
}
