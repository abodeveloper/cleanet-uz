import { CheckCircle2, Wallet } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useTranslation } from '@/i18n';
import { CLICK_ICON, RAHMAT_ICON } from '@/lib/online-pay-brands';
import { cn } from '@/lib/utils';
import { useCompanyClickSettings } from '@/modules/company-click';
import { useCompanyRahmatSettings } from '@/modules/company-click/rahmat';
import { ClickSetup } from './ClickSetup';
import { ClickUnresolved, RahmatIssues } from './OnlinePayIssues';
import { ONLINE_PAY_URL } from './OnlinePaySteps';
import { onlinePayOverview } from './online-pay-state';
import { RahmatSetup } from './RahmatSetup';

const PROVIDER = {
  click: { name: 'Click', icon: CLICK_ICON },
  rahmat: { name: 'Rahmat', icon: RAHMAT_ICON },
};

/**
 * «Onlayn to'lov»: tepada hozirgi holat bitta jumlada, ostida tizimlar ro'yxati,
 * «Ulash» ichida bosqichlar (rahbar A variantni tanladi, 2027-01-02). Rad
 * etilgani: ikki tab va «qaysi tizim» tanlov kartalari.
 */
export function OnlinePaySettings() {
  const { t } = useTranslation();
  const [params] = useSearchParams();
  const click = useCompanyClickSettings();
  const rahmat = useCompanyRahmatSettings();

  if (!click.data || !rahmat.data) {
    if (click.isError || rahmat.isError) {
      return (
        <Card>
          <CardContent className="flex flex-wrap items-center justify-between gap-3 p-4 sm:p-6">
            <p className="text-sm">{t('settings.onlinePay.loadError')}</p>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={click.isFetching || rahmat.isFetching}
              onClick={() => {
                if (!click.data) void click.refetch();
                if (!rahmat.data) void rahmat.refetch();
              }}
            >
              {t('readiness.retry')}
            </Button>
          </CardContent>
        </Card>
      );
    }
    return <OverviewSkeleton />;
  }

  const { active, rows } = onlinePayOverview(click.data, rahmat.data);
  const open = params.get('pay');
  if (open === 'click') return <ClickSetup settings={click.data} rahmatReady={active === 'rahmat'} />;
  if (open === 'rahmat' && rahmat.data.available) {
    return <RahmatSetup settings={rahmat.data} clickReady={click.data.ready} />;
  }

  const StatusIcon = active ? CheckCircle2 : Wallet;
  return (
    <div className="space-y-6">
      <Card>
        <CardContent className="p-4 sm:p-6">
          <div className="flex items-start gap-3">
            <span
              className={cn(
                'flex size-10 shrink-0 items-center justify-center rounded-lg',
                active
                  ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                  : 'bg-muted text-muted-foreground',
              )}
            >
              <StatusIcon className="size-5" />
            </span>
            <div className="min-w-0 space-y-1">
              <h2 className="text-lg font-semibold leading-snug">
                {active
                  ? t('settings.onlinePay.activeTitle', { name: PROVIDER[active].name })
                  : t('settings.onlinePay.noneTitle')}
              </h2>
              <p className="text-sm text-muted-foreground">
                {t(`settings.onlinePay.${active ? 'activeHint' : 'noneHint'}`)}
              </p>
            </div>
          </div>
          <ul className="mt-5 divide-y divide-border/60 border-t border-border/60">
            {rows.map(({ id, state, action }) => (
              <li key={id} className="flex flex-wrap items-center gap-3 py-4 last:pb-0 sm:flex-nowrap">
                <img src={PROVIDER[id].icon} alt="" className="size-10 shrink-0 rounded-lg" />
                <div className="min-w-0 flex-1 basis-40">
                  <p className="font-medium">{PROVIDER[id].name}</p>
                  <p
                    className={cn(
                      'text-sm',
                      state === 'stateWorking'
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : state === 'stateUnreachable'
                          ? 'text-amber-700 dark:text-amber-400'
                          : 'text-muted-foreground',
                    )}
                  >
                    {t(`settings.onlinePay.${state}`)}
                  </p>
                </div>
                <Button asChild variant="outline" className="max-sm:w-full">
                  <Link to={`${ONLINE_PAY_URL}&pay=${id}`}>{t(`settings.onlinePay.${action}`)}</Link>
                </Button>
              </li>
            ))}
          </ul>
        </CardContent>
      </Card>
      {rahmat.data.available ? <RahmatIssues /> : null}
      {click.data.ready ? <ClickUnresolved /> : null}
    </div>
  );
}

/** Yuklanish shu sahifaning o'z shaklida: bitta karta, holat va qatorlar. */
function OverviewSkeleton() {
  return (
    <Card aria-busy>
      <CardContent className="p-4 sm:p-6">
        <div className="flex items-start gap-3">
          <Skeleton className="size-10 shrink-0 rounded-lg" />
          <div className="flex-1 space-y-2 py-0.5">
            <Skeleton className="h-5 w-64 max-w-full" />
            <Skeleton className="h-4 w-80 max-w-full" />
          </div>
        </div>
        <div className="mt-5 flex items-center gap-3 border-t border-border/60 pt-4">
          <Skeleton className="size-10 shrink-0 rounded-lg" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-4 w-20" />
            <Skeleton className="h-4 w-40 max-w-full" />
          </div>
          <Skeleton className="h-9 w-24 max-sm:hidden" />
        </div>
      </CardContent>
    </Card>
  );
}
