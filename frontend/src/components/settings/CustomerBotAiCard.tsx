import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { BookOpen, MessagesSquare, Plus, Sparkles, Trash2 } from 'lucide-react';
import { useServiceDescriptions } from '@/modules/services';
import { Controller, useFieldArray, type UseFormReturn } from 'react-hook-form';
import { useTranslation } from '@/i18n';
import { ChoiceRow, HintTooltip, InfoCallout, SectionHeader } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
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
          </>
        ) : null}
      </CardContent>
    </Card>
  );
}

const FAQ_MAX = 30;

/**
 * «AI biladigan narsalar» — model xizmat haqida FAQAT shu ikki manbadan
 * gapiradi: korxonaning savol-javoblari va xizmat tavsiflari. Ilgari
 * savol-javob sozlama kartasi ichida, tavsiflar esa boshqa sahifada edi va
 * rahbar AI nima bilishini bir joyda ko'rmasdi.
 */
export function CustomerBotAiKnowledgeCard({
  form,
}: {
  form: UseFormReturn<CompanySettingsFormData>;
}) {
  const { t } = useTranslation();
  return (
    <Card>
      <SectionHeader
        icon={BookOpen}
        title={t(`${K}.knowledgeTitle`)}
        description={t(`${K}.knowledgeDescription`)}
      />
      <CardContent className="space-y-5">
        <ServiceDescriptionsStatus />
        <FaqEditor form={form} />
      </CardContent>
    </Card>
  );
}

/** Nechta xizmatda tavsif bor va qaysilarida yo'q — «Xizmatlar» ga havola. */
function ServiceDescriptionsStatus() {
  const { t } = useTranslation();
  const { data } = useServiceDescriptions();
  if (!data || data.total === 0) return null;
  const all = data.missing.length === 0;
  return (
    <section className="flex items-start gap-3 rounded-xl p-3 ring-1 ring-border/60">
      <span
        aria-hidden
        className={cn(
          'mt-1.5 size-2 shrink-0 rounded-full',
          all ? 'bg-emerald-500' : 'bg-amber-500',
        )}
      />
      <div className="min-w-0 flex-1">
        <p className="text-sm font-medium">
          {t(`${K}.servicesDescribed`, {
            done: data.described,
            total: data.total,
          })}
        </p>
        <p className="text-xs text-muted-foreground">
          {all
            ? t(`${K}.servicesAll`)
            : t(`${K}.servicesMissing`, {
                names: data.missing.slice(0, 5).join(', '),
              })}
        </p>
      </div>
      <Button type="button" variant="outline" size="sm" asChild>
        <Link to="/services">{t(`${K}.openServices`)}</Link>
      </Button>
    </section>
  );
}

/**
 * Korxonaning savol-javoblari — AI ko'p so'raladigan savolga AYNAN shu
 * ma'noda javob beradi (`ai.faq`, server `sanitizeFaq`). Har qator to'liq
 * kenglikda: savol, ostida javob, o'ngda olib tashlash.
 */
function FaqEditor({ form }: { form: UseFormReturn<CompanySettingsFormData> }) {
  const { t } = useTranslation();
  const { fields, append, remove } = useFieldArray({
    control: form.control,
    name: 'customerBot.aiFaq',
  });
  return (
    <section className="space-y-2">
      <div>
        <p className="text-sm font-medium">{t(`${K}.faqTitle`)}</p>
        <p className="text-xs text-muted-foreground">{t(`${K}.faqHint`)}</p>
      </div>
      {fields.length === 0 ? (
        <p className="rounded-xl bg-muted/40 px-3 py-2.5 text-sm text-muted-foreground">
          {t(`${K}.faqEmpty`)}
        </p>
      ) : (
        <ul className="space-y-2">
          {fields.map((item, i) => (
            <li
              key={item.id}
              className="flex items-start gap-2 rounded-xl p-3 ring-1 ring-border/60"
            >
              <div className="min-w-0 flex-1 space-y-2">
                <Input
                  {...form.register(`customerBot.aiFaq.${i}.q`)}
                  maxLength={200}
                  aria-label={t(`${K}.faqQ`)}
                  placeholder={t(`${K}.faqQPh`)}
                />
                <Textarea
                  {...form.register(`customerBot.aiFaq.${i}.a`)}
                  maxLength={600}
                  rows={2}
                  aria-label={t(`${K}.faqA`)}
                  placeholder={t(`${K}.faqAPh`)}
                />
              </div>
              <HintTooltip label={t(`${K}.faqRemove`)}>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  aria-label={t(`${K}.faqRemove`)}
                  onClick={() => remove(i)}
                >
                  <Trash2 className="size-4" />
                </Button>
              </HintTooltip>
            </li>
          ))}
        </ul>
      )}
      {fields.length < FAQ_MAX ? (
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={() => append({ q: '', a: '' })}
        >
          <Plus className="size-4" />
          {t(`${K}.faqAdd`)}
        </Button>
      ) : (
        <p className="text-xs text-muted-foreground">{t(`${K}.faqMax`)}</p>
      )}
    </section>
  );
}

const REASONS = [
  'model',
  'numbers',
  'link',
  'empty',
  'too_long',
  'language',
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
export function CustomerBotAiJournalCard() {
  const { t, locale } = useTranslation();
  const [onlyFailed, setOnlyFailed] = useState(false);
  const { data, isLoading } = useCustomerBotAiRecent(true);
  const all = data ?? [];
  const failedCount = all.filter((r) => r.outcome !== 'answered').length;
  const rows = onlyFailed ? all.filter((r) => r.outcome !== 'answered') : all;
  return (
    <Card>
      <SectionHeader
        icon={MessagesSquare}
        title={t(`${K}.recentTitle`)}
        description={t(`${K}.recentHint`)}
      />
      <CardContent className="space-y-3">
      <div className="flex flex-wrap gap-2" role="group">
        <FilterChip active={!onlyFailed} onClick={() => setOnlyFailed(false)}>
          {t(`${K}.filterAll`)} ({all.length})
        </FilterChip>
        <FilterChip active={onlyFailed} onClick={() => setOnlyFailed(true)}>
          {t(`${K}.filterFailed`)} ({failedCount})
        </FilterChip>
      </div>
      {isLoading ? null : rows.length === 0 ? (
        <p className="rounded-xl bg-muted/40 px-3 py-2.5 text-sm text-muted-foreground">
          {t(onlyFailed ? `${K}.recentEmptyFailed` : `${K}.recentEmpty`)}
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
      </CardContent>
    </Card>
  );
}

function FilterChip({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={cn(
        'rounded-full px-3 py-1 text-sm font-medium transition-colors',
        active
          ? 'bg-primary/10 text-foreground ring-1 ring-primary/30'
          : 'text-muted-foreground ring-1 ring-border/60 hover:bg-muted/60',
      )}
    >
      {children}
    </button>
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
