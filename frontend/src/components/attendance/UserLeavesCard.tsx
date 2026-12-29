import { useState } from 'react';
import { ClockAlert, HeartPulse, Pencil, Plus, TreePalm, type LucideIcon } from 'lucide-react';
import { useFormatDate, useTranslation } from '@/i18n';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { cn } from '@/lib/utils';
import {
  useAttendanceLeaves,
  type AttendanceLeave,
  type AttendanceLeaveKind,
} from '@/modules/attendance';
import { LeaveDialog } from './LeaveDialog';

const KIND_ICON: Record<AttendanceLeaveKind, LucideIcon> = {
  vacation: TreePalm,
  sick: HeartPulse,
  permission: ClockAlert,
};

/** Birdan ko'p bo'lsa shuncha ko'rinadi, qolgani tugma bilan. */
const SHOWN = 4;

/** Xodim sahifasidagi «Ta'til va sababli kunlar» — ro'yxat va yozish. */
export function UserLeavesCard({
  userId,
  fullName,
  canEdit,
}: {
  userId: string;
  fullName: string;
  canEdit: boolean;
}) {
  const { t } = useTranslation();
  const { formatDateAbsolute } = useFormatDate();
  const { data } = useAttendanceLeaves(userId);
  const [open, setOpen] = useState<AttendanceLeave | 'new' | null>(null);
  const [all, setAll] = useState(false);
  const date = (d: string) => formatDateAbsolute(`${d}T12:00:00+05:00`);

  const leaves = data?.leaves ?? [];
  const today = data?.today ?? '';
  if (!data || (leaves.length === 0 && !canEdit)) return null;

  return (
    <Card>
      <CardContent className="p-0">
        <div className="flex flex-wrap items-center gap-3 px-5 py-4 sm:px-6">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
            <TreePalm className="size-4" />
          </span>
          <p className="min-w-0 flex-1 basis-40 text-base font-semibold">{t('attendance.leave.title')}</p>
          {canEdit && (
            <Button
              type="button"
              size="sm"
              className="w-full sm:w-auto"
              onClick={() => setOpen('new')}
            >
              <Plus className="size-4" />
              {t('attendance.leave.add')}
            </Button>
          )}
        </div>
        {leaves.length === 0 ? (
          <p className="border-t border-border/60 px-5 py-4 text-sm text-muted-foreground sm:px-6">
            {t('attendance.leave.empty')}
          </p>
        ) : (
          <ul>
            {(all ? leaves : leaves.slice(0, SHOWN)).map((l) => {
              const Icon = KIND_ICON[l.kind];
              const now = l.from <= today && today <= l.to;
              return (
                <li
                  key={l.id}
                  className="flex flex-wrap items-center gap-x-4 gap-y-3 border-t border-border/60 px-5 py-3.5 sm:px-6"
                >
                  <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-muted text-muted-foreground">
                    <Icon className="size-5" />
                  </span>
                  <div className="min-w-0 flex-1 basis-48 space-y-0.5">
                    <p className="text-sm font-semibold">
                      {l.from === l.to
                        ? date(l.from)
                        : t('attendance.leave.period', { from: date(l.from), to: date(l.to) })}
                    </p>
                    <p className="text-sm text-muted-foreground">
                      {t(`attendance.leave.kind.${l.kind}`)}
                      {', '}
                      {t('attendance.leave.days', { count: l.days })}
                    </p>
                    {now && (
                      <p className="text-sm">
                        {t('attendance.leave.nowOn', {
                          date: l.returnsOn ? date(l.returnsOn) : '',
                        })}
                      </p>
                    )}
                    {l.note && <p className="text-sm text-muted-foreground">{l.note}</p>}
                    {!l.editable && (
                      <p className="text-xs text-muted-foreground">
                        {t('attendance.leave.sealed')}
                      </p>
                    )}
                  </div>
                  {/* Telefonda matn ostida bitta qator, kompyuterda ustunlar:
                      tugmasi yo'q (yopilgan) qatorda ham haq joyidan siljimaydi. */}
                  <div className="flex w-full items-center justify-between gap-3 pl-14 sm:w-72 sm:pl-0">
                    <p
                      className={cn(
                        'text-sm',
                        l.paid === false && 'font-medium text-amber-700 dark:text-amber-400',
                      )}
                    >
                      {l.paid !== null &&
                        t(l.paid ? 'attendance.leave.paid' : 'attendance.leave.unpaid')}
                    </p>
                  {canEdit && l.editable && (
                    <Button type="button" size="sm" variant="outline" onClick={() => setOpen(l)}>
                      <Pencil className="size-4" />
                      {t('attendance.leave.change')}
                    </Button>
                  )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
        {!all && leaves.length > SHOWN && (
          <div className="border-t border-border/60 px-5 py-3 sm:px-6">
            <Button type="button" size="sm" variant="ghost" onClick={() => setAll(true)}>
              {t('attendance.leave.showAll', { count: leaves.length })}
            </Button>
          </div>
        )}
      </CardContent>
      {open && (
        <LeaveDialog
          userId={userId}
          fullName={fullName}
          leave={open === 'new' ? undefined : open}
          onClose={() => setOpen(null)}
        />
      )}
    </Card>
  );
}
