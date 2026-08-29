import type { Order } from '@/modules/orders';
import {
  resolveIntakeIntent,
  type IntakeIntent,
} from '@/components/orders/intake-intent';
import { PendingPaymentBreakdown } from '@/components/orders/PendingPaymentBreakdown';
import { useTranslation } from '@/i18n';
import { cn } from '@/lib/utils';
import { canAccessIntake } from '@/lib/role-access';
import {
  useCompanyAllowedActions,
  useCompanyPermissions,
} from '@/modules/companies';
import { useAuthStore } from '@/stores/auth-store';
import { HelpCircle, Inbox, PackagePlus, RefreshCw, Truck } from 'lucide-react';

const INTENT_ICON: Record<IntakeIntent, typeof PackagePlus> = {
  pickup: PackagePlus,
  rework: RefreshCw,
  storage: Inbox,
  reschedule: Truck,
  unknown: HelpCircle,
};

const INTENT_CHIP: Record<IntakeIntent, string> = {
  pickup:
    'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300',
  rework:
    'bg-orange-100 text-orange-700 dark:bg-orange-950/50 dark:text-orange-300',
  storage:
    'bg-indigo-100 text-indigo-700 dark:bg-indigo-950/50 dark:text-indigo-300',
  reschedule:
    'bg-primary/10 text-primary',
  unknown: 'bg-rose-100 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300',
};

function IntakeHoldLine({ order }: { order: Order }) {
  const { t } = useTranslation();
  if (order.status !== 'pending_intake') return null;

  const intent =
    resolveIntakeIntent(order.intakeReason, order.intakeDisposition) ?? 'unknown';
  const Icon = INTENT_ICON[intent];

  return (
    <div className="min-w-36 space-y-1" title={t('orders.attention.intakeHint')}>
      <p className="text-[11px] font-medium uppercase tracking-wide text-amber-700/90 dark:text-amber-400/90">
        {t('orders.attention.intakeTitle')}
      </p>
      <div className="flex items-center gap-1.5">
        <span
          className={cn(
            'flex size-5 shrink-0 items-center justify-center rounded-md',
            INTENT_CHIP[intent],
          )}
        >
          <Icon className="size-3" />
        </span>
        <span className="min-w-0 truncate text-xs text-foreground">
          {t(`tasks.intake.intent.${intent}`)}
        </span>
      </div>
    </div>
  );
}

/**
 * E'tibor: operatsion holdlar (sexga qabul) + kassa tasdig'i.
 * Mahsulot Holatidan ajratilgan.
 */
export function OrderAttentionCell({ order }: { order: Order }) {
  const role = useAuthStore((s) => s.user?.role);
  const perms = useCompanyPermissions();
  const allowedActions = useCompanyAllowedActions();
  const canSeeIntake = canAccessIntake(role, perms, allowedActions);

  const hasIntake = canSeeIntake && order.status === 'pending_intake';
  const hasPayment =
    Number(order.pendingCashAmount ?? 0) > 0 ||
    Number(order.pendingClickAmount ?? 0) > 0 ||
    Number(order.pendingTerminalAmount ?? 0) > 0;

  if (!hasIntake && !hasPayment) {
    return <span className="text-muted-foreground">—</span>;
  }

  return (
    <div className="flex min-w-0 flex-col gap-2.5">
      {hasIntake ? <IntakeHoldLine order={order} /> : null}
      {hasPayment ? (
        <PendingPaymentBreakdown
          dense
          amounts={{
            cash: Number(order.pendingCashAmount ?? 0),
            click: Number(order.pendingClickAmount ?? 0),
            terminal: Number(order.pendingTerminalAmount ?? 0),
          }}
        />
      ) : null}
    </div>
  );
}
