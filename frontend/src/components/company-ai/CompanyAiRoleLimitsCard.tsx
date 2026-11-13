import { Users } from 'lucide-react';
import { useLabels, useTranslation } from '@/i18n';
import { InfoCallout, SectionHeader } from '@/components/common';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import type { AiRoleLimit } from '@/modules/company-ai';
import type { RoleLimitsDraft } from './role-limits-draft';

/**
 * «Kimga qancha» — rol bo‘yicha kunlik savol chegarasi. Rahbar o‘zi
 * cheklanmaydi (faqat Cleanet’ning kunlik maksimumi), 0 — shu rolga AI yo‘q.
 * O'z «Saqlash» tugmasi YO'Q — sahifa pastidagi bitta panel saqlaydi.
 */
export function CompanyAiRoleLimitsCard({
  roles,
  ceiling,
  form,
  onChange,
}: {
  roles: AiRoleLimit[];
  ceiling: number;
  form: RoleLimitsDraft;
  onChange: (next: RoleLimitsDraft) => void;
}) {
  const { t } = useTranslation();
  const labels = useLabels();

  return (
    <Card>
      <SectionHeader
        icon={Users}
        title={t('settings.companyAi.limits.title')}
        description={t('settings.companyAi.limits.description')}
      />
      <CardContent>
        <div className="space-y-4">
          <InfoCallout tone="info">
            {ceiling > 0
              ? t('settings.companyAi.limits.ownerHint', {
                  ceiling: String(ceiling),
                })
              : t('settings.companyAi.limits.ownerHintNoCeiling')}
          </InfoCallout>

          <ul className="divide-y divide-border/60 rounded-lg border border-border/60">
            {roles.map((r) => {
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
                      onChange={(e) => onChange({ ...form, [r.role]: e.target.value })}
                    />
                    <span className="text-sm text-muted-foreground">
                      {t('settings.companyAi.limits.perDay')}
                    </span>
                  </div>
                </li>
              );
            })}
          </ul>

        </div>
      </CardContent>
    </Card>
  );
}
