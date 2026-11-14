import { Sparkles } from 'lucide-react';
import { Controller, type UseFormReturn } from 'react-hook-form';
import { useTranslation } from '@/i18n';
import { ChoiceRow, InfoCallout, SectionHeader } from '@/components/common';
import { Card, CardContent } from '@/components/ui/card';
import { Switch } from '@/components/ui/switch';
import type { CompanySettingsFormData } from '@/modules/auth';
import { useAiEnabled } from '@/modules/companies/hooks/useCompanyBranding';
import {
  useCustomerBotAiRecent,
  type CustomerBotAiRecentRow,
} from '@/modules/company-ai';
import { formatDateValue } from '@/lib/format-date';
import { cn } from '@/lib/utils';

const K = 'settings.company.customerBot.ai';

/**
 * Mijoz botidagi AI javoblari: o'chirgich va narx qoidasi. Formaning
 * maydoni — sahifa saqlashi (`UnsavedChangesBar`) bilan yoziladi.
 * Qoidalar serverda: `modules/customer-bot-ai/customer-bot-ai-rules.ts`.
 */
export function CustomerBotAiCard({
  form,
}: {
  form: UseFormReturn<CompanySettingsFormData>;
}) {
  const { t } = useTranslation();
  const aiAllowed = useAiEnabled();
  const enabled = form.watch('customerBot.aiEnabled');

  return (
    <Card>
      <SectionHeader icon={Sparkles} title={t(`${K}.title`)} description={t(`${K}.description`)} />
      <CardContent className="space-y-4">
        <Controller
          control={form.control}
          name="customerBot.aiEnabled"
          render={({ field }) => (
            <div className="flex items-start gap-3">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium">{t(`${K}.enabled`)}</p>
                <p className="text-xs text-muted-foreground">{t(`${K}.enabledHint`)}</p>
              </div>
              <Switch
                checked={Boolean(field.value)}
                onCheckedChange={field.onChange}
                aria-label={t(`${K}.enabled`)}
              />
            </div>
          )}
        />

        {enabled ? (
          <>
            <Controller
              control={form.control}
              name="customerBot.aiPrices"
              render={({ field }) => (
                <div className="space-y-2" role="radiogroup" aria-label={t(`${K}.prices`)}>
                  <p className="text-sm font-medium">{t(`${K}.prices`)}</p>
                  <ChoiceRow
                    checked={field.value === 'estimate'}
                    title={t(`${K}.pricesEstimate`)}
                    hint={t(`${K}.pricesEstimateHint`)}
                    onSelect={() => field.onChange('estimate')}
                  />
                  <ChoiceRow
                    checked={field.value === 'redirect'}
                    title={t(`${K}.pricesRedirect`)}
                    hint={t(`${K}.pricesRedirectHint`)}
                    onSelect={() => field.onChange('redirect')}
                  />
                </div>
              )}
            />
            {aiAllowed ? (
              <InfoCallout tone="info">{t(`${K}.usage`)}</InfoCallout>
            ) : (
              <InfoCallout tone="warning">{t(`${K}.aiOff`)}</InfoCallout>
            )}
            <RecentQuestions />
          </>
        ) : null}
      </CardContent>
    </Card>
  );
}

const REASONS = [
  'model',
  'numbers',
  'link',
  'empty',
  'too_long',
  'config',
  'budget',
  'facts',
  'ai',
] as const;

/** `detail` — «sabab: tafsilot»; sabab kodi odam tilidagi izohga. */
function reasonKey(detail: string | null): (typeof REASONS)[number] | null {
  const code = detail?.split(':')[0]?.trim() ?? '';
  return (REASONS as readonly string[]).includes(code)
    ? (code as (typeof REASONS)[number])
    : null;
}

/**
 * Mijozlar nima so'radi va AI nima qildi. Javob bo'lmagan savolda SABAB —
 * rahbar (va qo'llab-quvvatlash) serverga kirmasdan muammoni ko'radi.
 * Rang faqat nuqtada (vazmin qator).
 */
function RecentQuestions() {
  const { t, locale } = useTranslation();
  const { data, isLoading } = useCustomerBotAiRecent(true);
  if (isLoading) return null;
  const rows = data ?? [];
  return (
    <section className="space-y-2">
      <div>
        <p className="text-sm font-medium">{t(`${K}.recentTitle`)}</p>
        <p className="text-xs text-muted-foreground">{t(`${K}.recentHint`)}</p>
      </div>
      {rows.length === 0 ? (
        <p className="rounded-xl bg-muted/40 px-3 py-2.5 text-sm text-muted-foreground">
          {t(`${K}.recentEmpty`)}
        </p>
      ) : (
        <ul className="divide-y divide-border/60 rounded-xl ring-1 ring-border/60">
          {rows.map((row) => (
            <RecentRow
              key={row.id}
              row={row}
              when={formatDateValue(row.createdAt, locale, { withTime: true })}
            />
          ))}
        </ul>
      )}
    </section>
  );
}

function RecentRow({ row, when }: { row: CustomerBotAiRecentRow; when: string }) {
  const { t } = useTranslation();
  const ok = row.outcome === 'answered';
  const reason = reasonKey(row.detail);
  return (
    <li className="space-y-1 px-3 py-2.5">
      <div className="flex items-start gap-2">
        <span
          aria-hidden
          className={cn(
            'mt-1.5 size-2 shrink-0 rounded-full',
            ok ? 'bg-emerald-500' : 'bg-amber-500',
          )}
        />
        <p className="min-w-0 flex-1 text-sm font-medium">{row.question}</p>
        <span className="shrink-0 text-xs text-muted-foreground">{when}</span>
      </div>
      <div className="space-y-0.5 pl-4 text-xs text-muted-foreground">
        {ok ? (
          <p className="line-clamp-3">{row.answer}</p>
        ) : (
          <>
            <p className="font-medium text-foreground/80">
              {t(`${K}.${row.outcome}`)}
            </p>
            {reason ? <p>{t(`${K}.reasons.${reason}`)}</p> : null}
            {row.detail ? (
              <p className="break-all font-mono text-[11px] opacity-70">
                {row.detail}
              </p>
            ) : null}
          </>
        )}
      </div>
    </li>
  );
}
