import { Link } from 'react-router-dom';
import { ArrowDownLeft, ArrowRight, ArrowUpRight, Mic, Repeat } from 'lucide-react';
import { TableIndexCell, TableIndexHead } from '@/components/common';
import { Badge } from '@/components/ui/badge';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { useFormatDate, useTranslation } from '@/i18n';
import { formatCallNumber } from '@/lib/phone';
import { useAuthStore } from '@/stores/auth-store';
import { CallRecordingButton } from './CallRecordingButton';
import type {
  CallDirection,
  CallStatus,
  TelephonyCall,
} from '@/modules/telephony';

const DIRECTION_ICON: Record<
  CallDirection,
  typeof ArrowDownLeft
> = {
  incoming: ArrowDownLeft,
  outgoing: ArrowUpRight,
  internal: Repeat,
};

/** Javobsiz qo'ng'iroq ko'zga tashlanishi kerak — u ish qoldig'i. */
const STATUS_VARIANT: Record<
  CallStatus,
  'success' | 'danger' | 'warning' | 'muted' | 'outline'
> = {
  answered: 'success',
  missed: 'danger',
  busy: 'warning',
  cancelled: 'muted',
  failed: 'danger',
  ringing: 'outline',
};

function formatDuration(seconds: number): string {
  if (seconds <= 0) return '—';
  const minutes = Math.floor(seconds / 60);
  const rest = seconds % 60;
  return minutes > 0 ? `${minutes}:${String(rest).padStart(2, '0')}` : `${rest}s`;
}

type Props = {
  calls: TelephonyCall[];
  rowOffset: number;
};

export function TelephonyCallsTable({ calls, rowOffset }: Props) {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  // Suhbat yozuvi shaxsiy ma'lumot — uni faqat rahbar tinglay oladi
  // (server ham shu rolni talab qiladi).
  const canPlayRecording =
    useAuthStore((s) => s.user?.role) === 'company_admin';

  return (
    <Table phone="cards" phoneHideEmpty>
      <TableHeader>
        <TableRow>
          <TableIndexHead />
          <TableHead>{t('telephonyCalls.table.direction')}</TableHead>
          <TableHead>{t('telephonyCalls.table.number')}</TableHead>
          <TableHead>{t('telephonyCalls.table.customer')}</TableHead>
          <TableHead>{t('telephonyCalls.table.operator')}</TableHead>
          <TableHead>{t('telephonyCalls.table.status')}</TableHead>
          <TableHead>{t('telephonyCalls.table.duration')}</TableHead>
          <TableHead>{t('telephonyCalls.table.startedAt')}</TableHead>
          <TableHead>{t('telephonyCalls.table.recording')}</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {calls.map((call, index) => {
          const Icon = DIRECTION_ICON[call.direction];
          // Kiruvchida mijoz raqami — qo'ng'iroq qilgan, chiquvchida — chaqirilgan.
          const externalNumber =
            call.direction === 'outgoing' ? call.calleeNumber : call.callerNumber;
          // Ichki qo'ng'iroqda tashqi raqam yo'q: muhimi — kimdan kimga.
          // Ilgari bu ustunda faqat chaqiruvchi turardi va pastida yana
          // o'sha raqam «ichki 100» bo'lib takrorlanardi, ya'ni qo'ng'iroq
          // kimga borgani umuman ko'rinmasdi.
          const isInternal = call.direction === 'internal';

          return (
            <TableRow key={call.id}>
              <TableIndexCell index={index} rowOffset={rowOffset} />

              <TableCell className="whitespace-nowrap">
                <span className="flex items-center gap-1.5 text-sm">
                  <Icon className="size-4 shrink-0 text-muted-foreground" />
                  {t(`telephonyCalls.direction.${call.direction}`)}
                </span>
              </TableCell>

              <TableCell className="whitespace-nowrap">
                <div className="space-y-0.5">
                  <div className="font-medium">
                    {isInternal ? (
                      <span className="flex items-center gap-1.5">
                        {formatCallNumber(call.callerNumber)}
                        <ArrowRight className="size-3.5 shrink-0 text-muted-foreground" />
                        {formatCallNumber(call.calleeNumber)}
                      </span>
                    ) : (
                      formatCallNumber(externalNumber)
                    )}
                  </div>
                  {!isInternal && call.internalExtension ? (
                    <div className="text-xs text-muted-foreground">
                      {t('telephonyCalls.table.extension', {
                        n: call.internalExtension,
                      })}
                    </div>
                  ) : null}
                </div>
              </TableCell>

              <TableCell className="whitespace-nowrap">
                {call.customer ? (
                  <Link
                    to={`/customers/${call.customer.id}`}
                    className="font-medium hover:underline"
                  >
                    {call.customer.fullName}
                  </Link>
                ) : (
                  // Ichki qo'ng'iroq xodimdan xodimga — unda mijoz bo'lishi
                  // mumkin emas, «Notanish raqam» esa izlangan-u topilmagandek
                  // ko'rinardi.
                  <span className="text-sm text-muted-foreground">
                    {isInternal ? '—' : t('telephonyCalls.unknownCustomer')}
                  </span>
                )}
              </TableCell>

              <TableCell className="whitespace-nowrap text-sm">
                {call.operator?.fullName ?? '—'}
              </TableCell>

              <TableCell>
                <Badge
                  variant={STATUS_VARIANT[call.status]}
                  className="w-fit whitespace-nowrap"
                >
                  {t(`telephonyCalls.status.${call.status}`)}
                </Badge>
              </TableCell>

              <TableCell className="whitespace-nowrap text-sm">
                <span className="flex items-center gap-1.5">
                  {formatDuration(call.durationSec)}
                  {call.hasRecording && !canPlayRecording ? (
                    <Mic
                      className="size-3.5 text-muted-foreground"
                      aria-label={t('telephonyCalls.hasRecording')}
                    />
                  ) : null}
                </span>
              </TableCell>

              <TableCell className="whitespace-nowrap text-sm text-muted-foreground">
                {formatDateTime(call.startedAt)}
              </TableCell>

              <TableCell className="whitespace-nowrap">
                {call.hasRecording && canPlayRecording ? (
                  <CallRecordingButton
                    callId={call.id}
                    title={
                      call.customer?.fullName ??
                      formatCallNumber(externalNumber)
                    }
                    subtitle={`${formatDateTime(call.startedAt)}, ${formatDuration(
                      call.durationSec,
                    )}`}
                  />
                ) : null}
              </TableCell>
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}
