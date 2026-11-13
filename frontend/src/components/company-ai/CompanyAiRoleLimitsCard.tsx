import type { FormEvent } from 'react';
import { Users } from 'lucide-react';
import { useLabels, useTranslation } from '@/i18n';
import { InfoCallout, LoadingState, SectionHeader } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { useServerDraft } from '@/hooks/useServerDraft';
import {
  useCompanyAiRoleLimits,
  useUpdateCompanyAiRoleLimits,
} from '@/modules/company-ai';

/**
 * «Kimga qancha» — rol bo‘yicha kunlik savol chegarasi. Rahbar o‘zi
 * cheklanmaydi (faqat Cleanet’ning kunlik maksimumi), 0 — shu rolga AI yo‘q.
 */
export function CompanyAiRoleLimitsCard() {
  const { t } = useTranslation();
  const labels = useLabels();
  const { data, isLoading } = useCompanyAiRoleLimits();
  const update = useUpdateCompanyAiRoleLimits();

  const initial: Record<string, string> = {};
  for (const r of data?.roles ?? []) {
    // Maydonda AMALDAGI raqam — Cleanet maksimumidan oshgani ko'rsatilmaydi.
    initial[r.role] = String(r.effective ?? r.limit);
  }
  const { value: form, patch, reset } = useServerDraft(initial);

  if (isLoading || !data) {
    return (
      <Card>
        <CardContent className="py-6">
          <LoadingState kind="data" />
        </CardContent>
      </Card>
    );
  }

  const ceiling = data.ceiling ?? 0;

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    const limits: Record<string, number> = {};
    for (const r of data.roles) {
      const n = Math.round(Number(form[r.role]));
      const v = Number.isFinite(n) && n >= 0 ? n : (r.effective ?? r.limit);
      limits[r.role] = ceiling > 0 ? Math.min(v, ceiling) : v;
    }
    await update.mutateAsync(limits);
    reset();
  };

  return (
    <Card>
      <SectionHeader
        icon={Users}
        title={t('settings.companyAi.limits.title')}
        description={t('settings.companyAi.limits.description')}
      />
      <CardContent>
        <form className="space-y-4" onSubmit={(e) => void handleSave(e)}>
          <InfoCallout tone="info">
            {ceiling > 0
              ? t('settings.companyAi.limits.ownerHint', {
                  ceiling: String(ceiling),
                })
              : t('settings.companyAi.limits.ownerHintNoCeiling')}
          </InfoCallout>

          <ul className="divide-y divide-border/60 rounded-lg border border-border/60">
            {data.roles.map((r) => {
              const raw = form[r.role] ?? String(r.limit);
              const n = Number(raw);
              const capped = ceiling > 0 && n > ceiling;
              const defaultCapped = ceiling > 0 && r.defaultLimit > ceiling;
              return (
                <li
                  key={r.role}
                  className="flex flex-wrap items-center justify-between gap-3 px-3 py-2.5"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium">
                      {labels.roles[r.role] ?? r.role}
                    </p>
                    <p
                      className={
                        capped
                          ? 'text-xs text-amber-700 dark:text-amber-400'
                          : 'text-xs text-muted-foreground'
                      }
                    >
                      {n === 0
                        ? t('settings.companyAi.limits.off')
                        : capped
                          ? t('settings.companyAi.limits.capped', {
                              ceiling: String(ceiling),
                            })
                          : defaultCapped
                            ? t('settings.companyAi.limits.defaultCapped', {
                                count: String(r.defaultLimit),
                                ceiling: String(ceiling),
                              })
                            : t('settings.companyAi.limits.default', {
                                count: String(r.defaultLimit),
                              })}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Input
                      type="number"
                      inputMode="numeric"
                      min={0}
                      max={ceiling > 0 ? ceiling : 500}
                      className="w-24 text-right tabular-nums"
                      aria-label={labels.roles[r.role] ?? r.role}
                      value={raw}
                      onChange={(e) => patch({ [r.role]: e.target.value })}
                    />
                    <span className="text-sm text-muted-foreground">
                      {t('settings.companyAi.limits.perDay')}
                    </span>
                  </div>
                </li>
              );
            })}
          </ul>

          <div className="flex justify-end">
            <Button type="submit" disabled={update.isPending}>
              {update.isPending
                ? t('common.actions.saving')
                : t('common.actions.save')}
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
