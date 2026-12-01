import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BookOpen,
  Check,
  GraduationCap,
  RefreshCw,
  X,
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
import {
  useApproveCustomerBotAiSuggestion,
  useCustomerBotAiSuggestions,
  useRefreshCustomerBotAiSuggestions,
  useRejectCustomerBotAiSuggestion,
  type CustomerBotAiSuggestion,
} from '@/modules/company-ai';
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
              <Link to="/order-requests?view=ai&channel=telegram">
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
        <CompanyFactsFields form={form} />
        <AiSuggestions form={form} />
        <FaqEditor form={form} />
      </CardContent>
    </Card>
  );
}

/**
 * Korxona haqida AI aytadigan aniq faktlar: ochilgan yil (tajriba shundan
 * HISOBLANADI — model raqamni o'ylab topmasin) va mo'ljal. Manzil, xarita
 * va tarmoqlar «Mijozlar uchun aloqa» kartasida — bu yerda takrorlanmaydi.
 */
function CompanyFactsFields({
  form,
}: {
  form: UseFormReturn<CompanySettingsFormData>;
}) {
  const { t } = useTranslation();
  const yearError = form.formState.errors.customerBot?.aiFoundedYear?.message;
  return (
    <section className="space-y-2">
      <div>
        <p className="text-sm font-medium">{t(`${K}.profileTitle`)}</p>
        <p className="text-xs text-muted-foreground">{t(`${K}.profileHint`)}</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-[minmax(0,12rem)_minmax(0,1fr)]">
        <label className="space-y-1.5">
          <span className="text-xs font-medium text-muted-foreground">
            {t(`${K}.foundedYear`)}
          </span>
          <Input
            {...form.register('customerBot.aiFoundedYear')}
            inputMode="numeric"
            maxLength={4}
            placeholder={t(`${K}.foundedYearPh`)}
            aria-invalid={!!yearError}
          />
          {yearError ? (
            <span className="block text-xs text-destructive">{yearError}</span>
          ) : null}
        </label>
        <label className="space-y-1.5">
          <span className="text-xs font-medium text-muted-foreground">
            {t(`${K}.landmark`)}
          </span>
          <Input
            {...form.register('customerBot.aiLandmark')}
            maxLength={150}
            placeholder={t(`${K}.landmarkPh`)}
          />
        </label>
      </div>
    </section>
  );
}

/**
 * Tayyor savollar — rahbar bosadi, savol ro'yxatga tushadi, javobni o'zi
 * yozadi. AI javobni o'ylab topmaydi: javobsiz savol saqlanmaydi (server
 * `sanitizeFaq`). Mijozlar ko'p so'raydigan, lekin korxonaga xos (kafolat,
 * vosita, hid, to'lov usuli) savollar — umumiy matn bilan to'ldirib bo'lmaydi.
 */
const FAQ_SUGGESTIONS = [
  'stain',
  'shrink',
  'safe',
  'smell',
  'unhappy',
  'drying',
  'delivery',
  'minimum',
  'card',
  'branch',
] as const;

function FaqSuggestions({
  existing,
  onPick,
}: {
  existing: string[];
  onPick: (q: string) => void;
}) {
  const { t } = useTranslation();
  const have = new Set(existing.map((q) => q.trim().toLowerCase()));
  const left = FAQ_SUGGESTIONS.map((key) => t(`${K}.faqSuggest.${key}`)).filter(
    (q) => !have.has(q.trim().toLowerCase()),
  );
  if (left.length === 0) return null;
  return (
    <div className="space-y-1.5">
      <p className="text-xs text-muted-foreground">{t(`${K}.faqSuggestHint`)}</p>
      <div className="flex flex-wrap gap-1.5">
        {left.map((q) => (
          <Button
            key={q}
            type="button"
            variant="outline"
            size="sm"
            className="h-auto min-h-8 whitespace-normal py-1 text-left font-normal"
            onClick={() => onPick(q)}
          >
            <Plus className="size-3.5 shrink-0" />
            {q}
          </Button>
        ))}
      </div>
    </div>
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
        <FaqSuggestions
          existing={(form.watch('customerBot.aiFaq') ?? []).map((i) => i.q)}
          onPick={(q) =>
            append(
              { q, a: '' },
              { focusName: `customerBot.aiFaq.${fields.length}.a` },
            )
          }
        />
      ) : null}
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

/**
 * AI o'rganish takliflari (server `CustomerBotAiLearningService`): mijozlar
 * so'ragan, AI bilmagan savollar va operator javoblaridan qoralama. Rahbar
 * matnni tuzatib qo'shadi — server `ai.faq` ga yozadi; bu yerda formadagi
 * ro'yxat ham yangilanadi, aks holda keyingi «Saqlash» eski ro'yxat bilan
 * qo'shilganini o'chirib yuborardi.
 */
function AiSuggestions({
  form,
}: {
  form: UseFormReturn<CompanySettingsFormData>;
}) {
  const { t } = useTranslation();
  const { data } = useCustomerBotAiSuggestions(true);
  const refresh = useRefreshCustomerBotAiSuggestions();
  const items = data ?? [];
  return (
    <section className="space-y-2">
      <div className="flex flex-wrap items-start gap-3">
        <GraduationCap className="mt-0.5 size-4 shrink-0 text-primary" />
        <div className="min-w-[14rem] flex-1">
          <p className="text-sm font-medium">{t(`${K}.learnTitle`)}</p>
          <p className="text-xs text-muted-foreground">{t(`${K}.learnHint`)}</p>
        </div>
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={refresh.isPending}
          onClick={() => refresh.mutate()}
        >
          <RefreshCw className={cn('size-4', refresh.isPending && 'animate-spin')} />
          {t(`${K}.learnRefresh`)}
        </Button>
      </div>
      {items.length === 0 ? (
        <p className="rounded-xl bg-muted/40 px-3 py-2.5 text-sm text-muted-foreground">
          {t(`${K}.learnEmpty`)}
        </p>
      ) : (
        <ul className="space-y-2">
          {items.map((s) => (
            <SuggestionItem key={s.id} item={s} form={form} />
          ))}
        </ul>
      )}
    </section>
  );
}

function SuggestionItem({
  item,
  form,
}: {
  item: CustomerBotAiSuggestion;
  form: UseFormReturn<CompanySettingsFormData>;
}) {
  const { t } = useTranslation();
  const [question, setQuestion] = useState(item.question);
  const [answer, setAnswer] = useState(item.answer);
  const approve = useApproveCustomerBotAiSuggestion();
  const reject = useRejectCustomerBotAiSuggestion();
  const busy = approve.isPending || reject.isPending;
  const ready = question.trim().length > 0 && answer.trim().length > 0;

  const add = () =>
    approve.mutate(
      { id: item.id, question: question.trim(), answer: answer.trim() },
      {
        onSuccess: ({ faq }) => {
          const field = 'customerBot.aiFaq' as const;
          // Ro'yxat qo'lda tahrirlanmagan — serverdagi bilan tenglanadi
          // (sahifa «saqlanmagan» bo'lib qolmaydi); tahrirlangan bo'lsa —
          // qo'shilgani oxiriga, «Saqlash» ikkalasini ham yozadi.
          if (!form.getFieldState(field).isDirty) {
            form.resetField(field, { defaultValue: faq });
          } else {
            form.setValue(
              field,
              [...(form.getValues(field) ?? []), faq[faq.length - 1]],
              { shouldDirty: true },
            );
          }
        },
      },
    );

  return (
    <li className="space-y-2 rounded-xl p-3 ring-1 ring-border/60">
      <Input
        value={question}
        onChange={(e) => setQuestion(e.target.value)}
        maxLength={200}
        aria-label={t(`${K}.faqQ`)}
      />
      <Textarea
        value={answer}
        onChange={(e) => setAnswer(e.target.value)}
        maxLength={600}
        rows={2}
        aria-label={t(`${K}.faqA`)}
        placeholder={t(`${K}.learnAnswerPh`)}
      />
      {item.answer ? null : (
        <p className="text-xs text-amber-700 dark:text-amber-400">
          {t(`${K}.learnNoAnswer`)}
        </p>
      )}
      {item.examples.length > 0 ? (
        <details className="group text-xs [&_summary::-webkit-details-marker]:hidden">
          <summary className="flex cursor-pointer list-none items-center gap-1.5 text-muted-foreground">
            <ChevronRight className="size-3.5 transition-transform group-open:rotate-90" />
            {t(`${K}.learnFrom`)} · {t(`${K}.learnHits`, { count: item.hits })}
          </summary>
          <ul className="mt-2 space-y-2">
            {item.examples.map((ex, i) => (
              <li key={i} className="space-y-0.5 rounded-lg bg-muted/40 p-2">
                <p>
                  <span className="font-medium">{t(`${K}.learnCustomer`)}:</span>{' '}
                  {ex.question}
                </p>
                {ex.answer ? (
                  <p className="text-muted-foreground">
                    <span className="font-medium">{t(`${K}.learnOperator`)}:</span>{' '}
                    {ex.answer}
                  </p>
                ) : null}
              </li>
            ))}
          </ul>
        </details>
      ) : null}
      <div className="flex flex-wrap items-center justify-end gap-2">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={busy}
          onClick={() => reject.mutate(item.id)}
        >
          <X className="size-4" />
          {t(`${K}.learnReject`)}
        </Button>
        <Button
          type="button"
          size="sm"
          disabled={busy || !ready}
          onClick={add}
        >
          <Check className="size-4" />
          {t(`${K}.learnApprove`)}
        </Button>
      </div>
    </li>
  );
}
