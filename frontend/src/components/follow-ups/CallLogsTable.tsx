import { Link } from 'react-router-dom';
import {
  TableIndexCell,
  TableIndexHead,
} from '@/components/common';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { useFormatDate, useTranslation } from '@/i18n';
import { formatPhoneOrDash } from '@/lib/phone';
import type { CompanyCallLog, CustomerCallLog } from '@/modules/follow-ups';

type CallLogRow = CustomerCallLog | CompanyCallLog;

type CallLogsTableProps = {
  logs: CallLogRow[];
  rowOffset: number;
  showCustomer?: boolean;
};

export function CallLogsTable({
  logs,
  rowOffset,
  showCustomer = false,
}: CallLogsTableProps) {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();

  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableIndexHead />
          {showCustomer ? (
            <TableHead>{t('followUps.allCalls.table.customer')}</TableHead>
          ) : null}
          <TableHead>{t('customers.calls.table.type')}</TableHead>
          <TableHead>{t('common.fields.createdAt')}</TableHead>
          <TableHead>{t('customers.calls.table.operator')}</TableHead>
          <TableHead>{t('customers.calls.table.notes')}</TableHead>
          <TableHead>{t('customers.calls.table.scheduledAt')}</TableHead>
          <TableHead>{t('customers.calls.table.order')}</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {logs.map((log, index) => {
          const companyLog = log as CompanyCallLog;

          return (
            <TableRow key={log.id}>
              <TableIndexCell index={index} rowOffset={rowOffset} />
              {showCustomer ? (
                <TableCell className="whitespace-nowrap">
                  {companyLog.customer ? (
                    <div className="space-y-0.5">
                      <Link
                        to={`/customers/${companyLog.customer.id}`}
                        className="font-medium hover:text-primary"
                      >
                        {companyLog.customer.fullName}
                      </Link>
                      <p className="text-xs text-muted-foreground">
                        {formatPhoneOrDash(companyLog.customer.phoneNumber)}
                      </p>
                    </div>
                  ) : (
                    '—'
                  )}
                </TableCell>
              ) : null}
              <TableCell className="whitespace-nowrap font-medium">
                {t(`customers.calls.types.${log.type}`)}
              </TableCell>
              <TableCell className="whitespace-nowrap text-sm text-muted-foreground">
                {formatDateTime(log.createdAt)}
              </TableCell>
              <TableCell className="whitespace-nowrap">
                {log.operator?.fullName ?? '—'}
              </TableCell>
              <TableCell className="max-w-[240px] truncate text-sm text-muted-foreground">
                {log.notes ? <span title={log.notes}>{log.notes}</span> : '—'}
              </TableCell>
              <TableCell className="whitespace-nowrap text-sm text-muted-foreground">
                {log.scheduledAt ? formatDateTime(log.scheduledAt) : '—'}
              </TableCell>
              <TableCell className="whitespace-nowrap">
                {log.order ? (
                  <Link
                    to={`/orders/${log.order.id}`}
                    className="font-semibold text-primary hover:underline"
                  >
                    #{log.order.orderNumber}
                  </Link>
                ) : (
                  '—'
                )}
              </TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}
