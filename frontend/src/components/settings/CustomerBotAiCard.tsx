import { Link } from 'react-router-dom';
import {
  BookOpen,
  ChevronRight,
  Languages,
  MessageSquareText,
  MessagesSquare,
  Plus,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useServiceDescriptions } from '@/modules/services';
import { Controller, useFieldArray, type UseFormReturn } from 'react-hook-form';
import { useTranslation } from '@/i18n';
import { HintTooltip, InfoCallout, SectionHeader } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Card, CardContent } from '@/components/ui/card';
import { Switch } from '@/components/ui/switch';
import type { CompanySettingsFormData } from '@/modules/auth';
import { useAiEnabled } from '@/modules/companies/hooks/useCompanyBranding';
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
              <p className="min-w-0 flex-1 text-sm font-medium">
                {t(`${K}.enabled`)}
              </p>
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
            <Button type="button" variant="outline" size="sm" asChild>
              <Link to="/order-requests?view=open&channel=telegram">
                <MessagesSquare className="size-4" />
                {t(`${K}.openConversations`)}
              </Link>
            </Button>
            {/* Izoh faqat AMAL kerak bo'lsa (foydalanuvchi: «izohlar
                ko'payib ketdi»). Narx qoidasi va sarf — kodda/«AI yordamchi»da. */}
            {aiAllowed ? null : (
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
 * Savol-javob QOIDA emas, MA'LUMOT: AI savolni ma'nosi bo'yicha taniydi va
 * javob mazmunini mijoz tilida aytadi (prompt — `customer-bot-ai-rules.ts`,
 * «SAVOL-JAVOBLAR»). Rahbar «aynan shunday yozadimi?» deb so'ragan —
 * javob uch band va bitta misol bilan.
 */
function FaqHow() {
  const { t } = useTranslation();
  const points = [
    { icon: Languages, key: 'faqHow1' },
    { icon: MessageSquareText, key: 'faqHow2' },
    { icon: ShieldCheck, key: 'faqHow3' },
  ] as const;
  return (
    <details className="group rounded-xl ring-1 ring-border/60 [&_summary::-webkit-details-marker]:hidden">
      <summary className="flex cursor-pointer list-none items-center gap-2 px-3 py-2.5 text-sm font-medium">
        <ChevronRight className="size-4 text-muted-foreground transition-transform group-open:rotate-90" />
        {t(`${K}.faqHowTitle`)}
      </summary>
      <div className="space-y-4 border-t border-border/60 p-3">
        {/* Misol: chapda rahbar yozgani, o'ngda mijoz botda ko'radigani. */}
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="space-y-1.5">
            <p className="text-xs font-medium text-muted-foreground">
              {t(`${K}.faqYouWrote`)}
            </p>
            <div className="rounded-lg bg-muted/50 p-3 text-sm">
              <p className="font-medium">{t(`${K}.faqExampleQ`)}</p>
              <p className="mt-1 text-muted-foreground">{t(`${K}.faqExampleA`)}</p>
            </div>
          </div>
          <div className="space-y-1.5">
            <p className="text-xs font-medium text-muted-foreground">
              {t(`${K}.faqInBot`)}
            </p>
            <div className="space-y-2 rounded-lg bg-muted/50 p-3 text-sm">
              <p className="mr-8 w-fit rounded-2xl rounded-tl-sm bg-card px-3 py-1.5 shadow-sm ring-1 ring-border/50">
                {t(`${K}.faqExampleAsk`)}
              </p>
              <p className="ml-auto mr-0 w-fit max-w-[90%] rounded-2xl rounded-tr-sm bg-primary/10 px-3 py-1.5">
                {t(`${K}.faqExampleReply`)}
              </p>
            </div>
          </div>
        </div>
        <ul className="space-y-2">
          {points.map(({ icon: Icon, key }) => (
            <li key={key} className="flex items-start gap-2.5 text-sm">
              <Icon className="mt-0.5 size-4 shrink-0 text-primary" />
              <span className="text-muted-foreground">{t(`${K}.${key}`)}</span>
            </li>
          ))}
        </ul>
      </div>
    </details>
  );
}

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
      <FaqHow />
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
