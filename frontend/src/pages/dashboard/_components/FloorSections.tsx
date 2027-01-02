import { ChevronRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useNow } from '@/hooks/useNow';
import { useTranslation } from '@/i18n';
import { businessDayKey } from '@/lib/format-date';
import { cn } from '@/lib/utils';
import { formatTimeOf } from '@/modules/attendance';
import { workshopLinePath } from '@/modules/item-works';
import {
  driverNow,
  driverPresenceLabel,
  driverRoute,
  stepLabel,
  type ItemStep,
  type LogisticsDriver,
  type WorkshopOverview,
} from '@/modules/operations';
import { lineName } from '@/pages/workshop/overview/line-name';
import { HOME_LIST, HomeSection } from './HomeSection';

const STEPS: { key: string; label: string; steps: ItemStep[] }[] = [
  { key: 'washQueue', label: 'linePage.status.washQueue', steps: ['wash_queue'] },
  { key: 'washing', label: 'linePage.status.washing', steps: ['washing'] },
  { key: 'drying', label: 'linePage.status.drying', steps: ['drying'] },
  { key: 'extra', label: 'linePage.status.extra', steps: ['before_work', 'after_work'] },
  { key: 'pack', label: 'nav.workshopPack', steps: ['pack_queue', 'packaging'] },
];
/** Katta korxonada ro'yxat sahifani egallamasin: qolgani o'z sahifasida. */
const SHOWN = 6;

/** «Tsex bo'limlari» — har bo'limda nechta buyum qaysi bosqichda (`WorkshopOverviewPage` bilan bir javob). */
export function LinesHomeSection({ lines }: { lines: WorkshopOverview['lines'] }) {
  const { t } = useTranslation();
  // Muammosi bori tepada, keyin ishi ko'pi.
  const total = (l: (typeof lines)[number]) => Object.values(l.steps).reduce((a, b) => a + b, 0);
  const rows = [...lines].sort((a, b) => b.signals - a.signals || total(b) - total(a)).slice(0, SHOWN);
  return (
    <HomeSection
      title={t('roleHome.lines')}
      link={{ to: '/workshop/overview', label: t('roleHome.workshopState') }}
    >
      <ul className={cn(HOME_LIST, 'divide-y divide-divider')}>
        {rows.map((line) => {
          const cells = STEPS.filter((s) => s.key !== 'extra' || line.hasWork);
          return (
            <li key={line.id}>
              <Link to={workshopLinePath(line.id)} className="block px-4 py-3.5 transition-colors hover:bg-row-hover sm:px-5">
                <span className="flex items-center gap-2">
                  <span className="min-w-0 flex-1 break-words font-semibold">{lineName(line, t)}</span>
                  <span
                    className={cn(
                      'shrink-0 text-[13px] font-medium',
                      line.signals ? 'text-red-700 dark:text-red-400' : 'text-primary',
                    )}
                  >
                    {line.signals
                      ? t('workshopOverview.problems', { count: line.signals })
                      : t('workshopOverview.noProblems')}
                  </span>
                  <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                </span>
                <span
                  className={cn(
                    'mt-2.5 grid grid-cols-2 gap-1.5',
                    cells.length === 5 ? 'md:grid-cols-5' : 'md:grid-cols-4',
                  )}
                >
                  {cells.map((s) => (
                    <span key={s.key} className="flex items-center gap-2 rounded-lg bg-muted/60 px-2.5 py-2 text-[13px] leading-tight md:block">
                      <span className="text-[17px] font-bold tabular-nums md:block">
                        {s.steps.reduce((n, k) => n + line.steps[k], 0)}
                      </span>
                      <span className="min-w-0 break-words text-muted-foreground">{t(s.label)}</span>
                    </span>
                  ))}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </HomeSection>
  );
}

/** Bugungi qolgani: ertaga va undan keyingi manzil bugungi ish emas. */
function leftToday(d: LogisticsDriver, now: number): number {
  const today = businessDayKey(now);
  return driverRoute(d).filter((o) => {
    const at = o.deadlineAt ?? o.scheduledAt;
    return o.step !== 'assigned' || !at || businessDayKey(at) <= today;
  }).length;
}

/** «Haydovchilar» — bugun ishi bori: hozir nima qilyapti va nechta manzildan nechtasi bajarildi. */
export function DriversSection({ drivers }: { drivers: LogisticsDriver[] }) {
  const { t } = useTranslation();
  const clock = useNow();
  const rows = drivers
    .map((d) => ({ d, left: leftToday(d, clock) }))
    .filter(({ d, left }) => left || d.doneToday || d.presence === 'working')
    .sort((a, b) => b.d.overdue - a.d.overdue || b.left - a.left || b.d.doneToday - a.d.doneToday)
    .slice(0, SHOWN);
  if (!rows.length) return null;
  return (
    <HomeSection
      title={t('nav.logisticsDrivers')}
      link={{ to: '/operations/logistics', label: t('nav.operationsLogistics') }}
    >
      <ul className={cn(HOME_LIST, 'divide-y divide-divider')}>
        {rows.map(({ d, left }) => {
          const now = driverNow(d, clock);
          const presence = driverPresenceLabel(d);
          const total = d.doneToday + left;
          return (
            <li key={d.workerId} className="px-4 py-3.5 sm:px-5">
              <div className="flex items-baseline gap-3">
                <p className="min-w-0 flex-1 break-words font-semibold">{d.workerName}</p>
                <p className="shrink-0 text-[13px] font-medium tabular-nums">
                  {total ? t('roleHome.driver.done', { done: d.doneToday, total }) : t('roleHome.driver.free')}
                </p>
              </div>
              <p className="mt-0.5 break-words text-sm text-muted-foreground">
                {now.current && now.moving
                  ? `№\u00a0${now.current.orderNumber}: ${stepLabel(t, now.current)}`
                  : t(presence.key, { time: presence.time ? formatTimeOf(presence.time) : '' })}
              </p>
              {total ? (
                <div className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden>
                  <div className="h-full rounded-full bg-primary" style={{ width: `${(d.doneToday / total) * 100}%` }} />
                </div>
              ) : null}
            </li>
          );
        })}
      </ul>
    </HomeSection>
  );
}
