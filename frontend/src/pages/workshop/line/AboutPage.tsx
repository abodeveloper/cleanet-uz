import { Fragment } from 'react';
import { ChevronRight, Coins, MapPin, Shirt, UserRound, Users } from 'lucide-react';
import { Link } from 'react-router-dom';
import { DetailFacts, DetailHeader, DetailLayout, DetailSection, EmptyState, LoadingState, UserAvatar } from '@/components/common';
import { ServiceArt } from '@/components/illustrations/ServiceArt';
import { JOB_CHIP } from '@/components/services/job-tone';
import { Button } from '@/components/ui/button';
import { useTranslation } from '@/i18n';
import { formatDurationMinutes } from '@/lib/stage-duration';
import { cn } from '@/lib/utils';
import { workshopLinePath } from '@/modules/item-works';
import { useWorkshopAbout, type WorkshopAbout, type WorkshopAboutStep } from '@/modules/operations';

type T = ReturnType<typeof useTranslation>['t'];

const DRY = 'bg-teal-50 text-teal-800 dark:bg-teal-500/15 dark:text-teal-300';
const PLACE_STAGES = ['intake', 'drying', 'rack'] as const;

/** «yuvasiz, qadoqlaysiz va «Dazmol» ishini qilasiz» — hukm so'z bilan. */
function jobsText({ jobs, works }: WorkshopAbout['me'], who: 'you' | 'they', t: T): string {
  const parts = [
    ...jobs.map((job) => t(`linePage.about.${who}.${job}`)),
    ...works.map((name) => t(`linePage.about.${who}.work`, { name })),
  ];
  const last = parts.pop() ?? '';
  return parts.length ? t('linePage.about.and', { first: parts.join(', '), last }) : last;
}

function Step({ step, t }: { step: WorkshopAboutStep; t: T }) {
  const { minutes } = step;
  const time = !minutes
    ? null
    : minutes.from === minutes.to
      ? formatDurationMinutes(minutes.from, t)
      : t('linePage.about.range', { from: formatDurationMinutes(minutes.from, t), to: formatDurationMinutes(minutes.to, t) });
  return (
    <span
      className={cn(
        'inline-block rounded-md border-2 px-1.5 py-1 sm:px-2 text-[13px] font-medium leading-snug',
        step.job === 'dry' ? DRY : JOB_CHIP[step.job],
        step.mine ? 'border-blue-600 dark:border-blue-400' : 'border-transparent',
      )}
    >
      {step.job === 'work' ? step.workName : step.job === 'dry' ? t('servicesPage.category.drying') : t(`washLines.job.${step.job}`)}
      {time ? <span className="block text-xs font-normal">{t('linePage.about.usually', { time })}</span> : null}
      {step.when ? <span className="block text-xs font-normal">{t(`linePage.about.when.${step.when}`)}</span> : null}
    </span>
  );
}

function Kinds({ kinds, t }: { kinds: WorkshopAbout['kinds']; t: T }) {
  if (!kinds.length) return <p className="text-sm text-muted-foreground">{t('linePage.about.noKinds')}</p>;
  return (
    <ul className="-my-3 divide-y divide-border/70">
      {kinds.map((kind) => (
        <li key={kind.key} className="space-y-2.5 py-3.5">
          <div className="flex items-start gap-3">
            <ServiceArt flat name={kind.name} kind={kind.itemKind} size={40} />
            <div className="min-w-0 flex-1 text-sm">
              <p className="text-[15px] font-semibold">{kind.name}</p>
              {kind.sizes.length ? <p className="text-muted-foreground">{t('linePage.about.sizes', { list: kind.sizes.join(', ').toLowerCase() })}</p> : null}
              {kind.types.length ? <p className="text-muted-foreground">{t('linePage.about.types', { list: kind.types.join(', ').toLowerCase() })}</p> : null}
            </div>
          </div>
          <ol className="flex flex-wrap items-center gap-x-0.5 gap-y-1.5 sm:gap-x-1.5">
            {kind.path.map((step, i) => (
              <Fragment key={`${step.job}:${step.workName ?? ''}`}>
                {i ? (
                  <li aria-hidden className="text-muted-foreground/60">
                    <ChevronRight className="size-3.5" />
                  </li>
                ) : null}
                <li>
                  <Step step={step} t={t} />
                </li>
              </Fragment>
            ))}
          </ol>
        </li>
      ))}
    </ul>
  );
}

function placeText(stage: (typeof PLACE_STAGES)[number], areas: WorkshopAbout['places']['intake'], t: T): string {
  if (!areas.length) return t('placeAreas.notAsked');
  const names = areas.map((a) => a.name ?? t(`placeAreas.defaultName.${stage}`)).join(', ');
  return areas.every((a) => a.optional) ? t('linePage.about.placeOptional', { names }) : names;
}

/**
 * «BO'LIM HAQIDA» — tsex xodimi uchun (egasi, 2026-12-23: «bu bo'limda qanday
 * ishlar bo'ladi, nimalar yuviladi, hammasini biladimi»). Yangi odam buni
 * hamkasbidan so'rardi: navbatda faqat hozirgi buyumlar turadi, butun yo'l esa
 * faqat rahbar pasportida edi. Bu yerda sozlash yo'q, haq «Hisobim»da.
 */
export function AboutPage({ lineId }: { lineId: string }) {
  const { t } = useTranslation();
  const { data, isError, refetch } = useWorkshopAbout(lineId);
  if (isError && !data) {
    return <EmptyState title={t('linePage.about.loadError')} action={<Button onClick={() => void refetch()}>{t('readiness.retry')}</Button>} />;
  }
  if (!data) return <LoadingState />;
  const mine = jobsText(data.me, 'you', t);
  return (
    <div className="space-y-6">
      <DetailHeader
        back={{ to: workshopLinePath(lineId), label: data.name ?? t('nav.workshopFloor') }}
        icon={Shirt}
        title={t('linePage.about.title')}
        description={data.name ? t('linePage.about.hint', { name: data.name }) : t('linePage.about.hintWorkshop')}
      />
      <DetailLayout
        aside={
          <>
            <DetailSection icon={MapPin} title={t('linePage.about.places')}>
              <DetailFacts rows={PLACE_STAGES.map((stage) => ({ label: t(`linePage.about.place.${stage}`), value: placeText(stage, data.places[stage], t) }))} />
              <Button asChild variant="outline" className="mt-4 w-full">
                <Link to="/workshop/places">{t('linePage.about.openPlaces')}</Link>
              </Button>
            </DetailSection>
            <DetailSection icon={Users} title={t('linePage.about.people')}>
              {data.people.length ? (
                <ul className="space-y-3.5">
                  {data.people.map((p) => (
                    <li key={p.id} className="flex items-center gap-3">
                      <UserAvatar avatarUrl={p.avatarUrl} fullName={p.name} className="size-10" />
                      <span className="min-w-0 text-sm">
                        <span className="block font-semibold">{p.name}</span>
                        <span className="block text-muted-foreground">{jobsText(p, 'they', t)}</span>
                      </span>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="text-sm text-muted-foreground">{t('linePage.about.alone')}</p>
              )}
            </DetailSection>
          </>
        }
      >
        <DetailSection icon={UserRound} title={t('linePage.about.yours')}>
          <p className="text-[15px] leading-relaxed">{mine ? t('linePage.about.youDo', { jobs: mine }) : t('linePage.about.youNone')}</p>
          <Button asChild variant="outline" className="mt-4 w-full sm:w-auto">
            <Link to="/my-account?tab=terms">
              <Coins className="size-4" />
              {t('linePage.about.openPay')}
            </Link>
          </Button>
        </DetailSection>
        <DetailSection icon={Shirt} title={t('linePage.about.kinds')} description={mine ? t('linePage.about.kindsHint') : undefined}>
          <Kinds kinds={data.kinds} t={t} />
        </DetailSection>
      </DetailLayout>
    </div>
  );
}
