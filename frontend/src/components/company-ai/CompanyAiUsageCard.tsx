import type { ReactNode } from 'react';
import {
  BarChart3,
  CalendarDays,
  KeyRound,
  type LucideIcon,
  MessageSquare,
  Wallet,
} from 'lucide-react';
import { useLabels, useTranslation } from '@/i18n';
import { InfoCallout, LoadingState, SectionHeader } from '@/components/common';
import { Card, CardContent } from '@/components/ui/card';
import { useCompanyAiUsage } from '@/modules/company-ai';
import { positionToneClass } from '@/lib/role-tone';
import { cn } from '@/lib/utils';

/** Ulushga qarab chiziq rangi: 80% dan sariq, 100% da qizil. */
function barTone(pct: number): string {
  if (pct >= 100) return 'bg-destructive';
  if (pct >= 80) return 'bg-amber-500';
  return 'bg-primary';
}

/**
 * Rahbar: shu oy kim qancha so‘radi va hisobning qancha qismi ketdi.
 * Tepada uch katak (bugun, shu oy, oylik hisob), ostida xodimlar — har
 * birining bugungi savoli kunlik chegarasiga nisbatan chiziq bilan.
 * Cleanet narxi ($) ko‘rsatilmaydi — faqat ulush.
 */
export function CompanyAiUsageCard() {
  const { t } = useTranslation();
  const labels = useLabels();
  const { data, isLoading } = useCompanyAiUsage();

  if (isLoading || !data) {
    return (
      <Card>
        <CardContent className="py-6">
          <LoadingState kind="data" />
        </CardContent>
      </Card>
    );
  }

  const pct = data.ownKey ? null : data.budgetUsedPct;
  const asked = data.people.filter((p) => p.monthQuestions > 0).length;
  const people = [...data.people].sort(
    (a, b) =>
      b.todayQuestions - a.todayQuestions || b.monthQuestions - a.monthQuestions,
  );

  return (
    <Card>
      <SectionHeader
        icon={BarChart3}
        title={t('settings.companyAi.usage.title')}
        description={t('settings.companyAi.usage.description')}
      />
      <CardContent className="space-y-5">
        {!data.enabled && (
          <InfoCallout tone="warning">
            {t('settings.companyAi.usage.disabled')}
          </InfoCallout>
        )}

        <div className="grid gap-3 sm:grid-cols-3">
          <StatTile
            icon={MessageSquare}
            label={t('settings.companyAi.usage.todayLabel')}
            value={String(data.todayQuestions)}
            sub={t('settings.companyAi.usage.todaySub')}
          />
          <StatTile
            icon={CalendarDays}
            label={t('settings.companyAi.usage.monthLabel')}
            value={String(data.monthQuestions)}
            sub={
              asked > 0
                ? t('settings.companyAi.usage.monthSub', { people: String(asked) })
                : t('settings.companyAi.usage.monthSubNone')
            }
          />
          {data.ownKey ? (
            <StatTile
              icon={KeyRound}
              label={t('settings.companyAi.usage.budgetLabel')}
              value={t('settings.companyAi.usage.ownKeyValue')}
              sub={t('settings.companyAi.usage.ownKeySub')}
            />
          ) : (
            <StatTile
              icon={Wallet}
              label={t('settings.companyAi.usage.budgetLabel')}
              value={pct == null ? '—' : `${pct}%`}
              valueClass={
                pct != null && pct >= 100
                  ? 'text-destructive'
                  : pct != null && pct >= 80
                    ? 'text-amber-600 dark:text-amber-400'
                    : undefined
              }
              sub={
                pct == null
                  ? t('settings.companyAi.usage.budgetNone')
                  : t('settings.companyAi.usage.budgetSub')
              }
            >
              {pct != null && <Bar pct={pct} />}
            </StatTile>
          )}
        </div>

        {/* Raqamlar qayerdan va kim qo'yadi — rahbar «30 ta tugadi» ni ko'rib
            «bu chegara kimniki, qanday oshiriladi?» deb so'ragan. */}
        <section className="rounded-xl border border-border/70 bg-muted/30 px-4 py-3">
          <h3 className="mb-1.5 text-sm font-semibold">
            {t('settings.companyAi.usage.rulesTitle')}
          </h3>
          <ul className="list-disc space-y-1 pl-4 text-[13px] leading-relaxed text-muted-foreground marker:text-muted-foreground/60">
            {data.ownKey ? (
              <li>{t('settings.companyAi.usage.ruleOwnKey')}</li>
            ) : (
              <>
                <li>
                  {data.personCeiling > 0
                    ? t('settings.companyAi.usage.ruleCeiling', { n: String(data.personCeiling) })
                    : t('settings.companyAi.usage.ruleCeilingNone')}
                </li>
                <li>{t('settings.companyAi.usage.ruleBudget')}</li>
              </>
            )}
            <li>{t('settings.companyAi.usage.ruleRoles')}</li>
          </ul>
        </section>

        {pct != null && pct >= 100 && (
          <InfoCallout tone="warning">
            {t('settings.companyAi.usage.exhausted')}
          </InfoCallout>
        )}

        {data.monthQuestions === 0 && people.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            {t('settings.companyAi.usage.empty')}
          </p>
        ) : (
          people.length > 0 && (
            <section className="space-y-2">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                <h3 className="text-sm font-semibold">
                  {t('settings.companyAi.usage.peopleTitle')}
                </h3>
                <p className="text-xs text-muted-foreground">
                  {t('settings.companyAi.usage.peopleHint')}
                </p>
              </div>
              <ul className="divide-y divide-border/60 rounded-xl border border-border/70">
                {people.map((p) => {
                  const limit = p.dailyLimit;
                  const share =
                    limit != null && limit > 0
                      ? Math.round((p.todayQuestions / limit) * 100)
                      : null;
                  const reached = limit != null && p.todayQuestions >= limit;
                  return (
                    <li
                      key={p.userId}
                      className="grid items-center gap-x-4 gap-y-2 px-4 py-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,14rem)]"
                    >
                      <div className="flex min-w-0 flex-wrap items-center gap-2">
                        <span className="truncate text-sm font-medium">
                          {p.name ?? t('settings.companyAi.usage.unknownPerson')}
                        </span>
                        {p.role && (
                          <span
                            className={cn(
                              'rounded-md px-1.5 py-0.5 text-xs font-medium',
                              positionToneClass(p.role),
                            )}
                          >
                            {labels.positions[p.role] ?? p.role}
                          </span>
                        )}
                      </div>
                      <div className="space-y-1.5">
                        <div className="flex items-baseline justify-between gap-2 text-xs">
                          <span
                            className={cn(
                              'font-semibold tabular-nums text-foreground',
                              reached && 'text-destructive',
                            )}
                          >
                            {limit == null
                              ? `${p.todayQuestions} · ${t('settings.companyAi.usage.unlimited')}`
                              : t('settings.companyAi.usage.todayOf', {
                                  today: String(p.todayQuestions),
                                  limit: String(limit),
                                })}
                          </span>
                          <span className="tabular-nums text-muted-foreground">
                            {reached
                              ? t('settings.companyAi.usage.limitReached')
                              : t('settings.companyAi.usage.monthCount', {
                                  count: String(p.monthQuestions),
                                })}
                          </span>
                        </div>
                        <Bar pct={share ?? 0} muted={share == null} />
                      </div>
                    </li>
                  );
                })}
              </ul>
            </section>
          )
        )}

        {data.customerBot && data.customerBot.monthQuestions > 0 && (
          <p className="text-xs text-muted-foreground">
            {t('settings.companyAi.usage.customerBot', {
              today: data.customerBot.todayQuestions,
              month: data.customerBot.monthQuestions,
            })}
          </p>
        )}

        {data.systemCalls && (
          <p className="text-xs text-muted-foreground">
            {t('settings.companyAi.usage.systemCalls')}
          </p>
        )}
      </CardContent>
    </Card>
  );
}

function StatTile({
  icon: Icon,
  label,
  value,
  valueClass,
  sub,
  children,
}: {
  icon: LucideIcon;
  label: string;
  value: string;
  valueClass?: string;
  sub: string;
  children?: ReactNode;
}) {
  return (
    <section className="flex flex-col gap-2 rounded-xl border border-border/70 p-4">
      <div className="flex items-center gap-2">
        <span className="flex size-7 shrink-0 items-center justify-center rounded-lg bg-muted text-foreground/70">
          <Icon className="size-3.5" />
        </span>
        <span className="text-xs font-medium text-muted-foreground">{label}</span>
      </div>
      <p
        className={cn(
          'text-2xl font-semibold tabular-nums tracking-tight',
          valueClass,
        )}
      >
        {value}
      </p>
      {children}
      <p className="mt-auto text-xs leading-relaxed text-muted-foreground">{sub}</p>
    </section>
  );
}

function Bar({ pct, muted = false }: { pct: number; muted?: boolean }) {
  return (
    <div className="h-1.5 overflow-hidden rounded-full bg-muted">
      {!muted && (
        <div
          className={cn('h-full rounded-full transition-[width]', barTone(pct))}
          style={{ width: `${Math.min(100, Math.max(pct > 0 ? 3 : 0, pct))}%` }}
        />
      )}
    </div>
  );
}
