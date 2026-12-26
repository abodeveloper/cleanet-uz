import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BellRing,
  BookOpen,
  Building2,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  GraduationCap,
  ListPlus,
  MessageCircleQuestion,
  MessagesSquare,
  Pencil,
  Phone,
  Plus,
  RefreshCw,
  Send,
  Sparkles,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import { useServiceDescriptions } from '@/modules/services';
import { Controller, useFieldArray, type UseFormReturn } from 'react-hook-form';
import { useTranslation } from '@/i18n';
import { InfoCallout, SectionHeader } from '@/components/common';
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
import { addressText } from '@/modules/customers/address-details';
import { joinLabels } from '@/modules/text/join-text';
import { cn } from '@/lib/utils';
import { customerBotHref } from './customer-bot-sections';
import { ToggleRow } from './CustomerBotFeaturesCard';
import { SettingsLinkRow } from './SettingsLinkRow';
import { useInstagramStatus } from '@/modules/instagram';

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
  // Eslatma Instagram'da ham ishlaydi — botda AI o'chiq bo'lsa ham boshqarilsin.
  const { data: instagram } = useInstagramStatus(!enabled);
  const nudges = enabled || Boolean(instagram?.aiEnabled && instagram.accounts.length);

  return (
    <Card>
      <SectionHeader
        icon={Sparkles}
        title={t(`${K}.title`)}
        description={t(`${K}.description`)}
        action={
          <span className="flex items-center gap-2.5 text-sm text-muted-foreground">
            <span className="max-sm:hidden">{t(`${K}.${enabled ? 'on' : 'off'}`)}</span>
            <Controller
              control={form.control}
              name="customerBot.aiEnabled"
              render={({ field }) => (
                <Switch
                  checked={Boolean(field.value)}
                  onCheckedChange={field.onChange}
                  aria-label={t(`${K}.enabled`)}
                />
              )}
            />
          </span>
        }
      >
        {enabled ? (
          <Button type="button" variant="outline" size="sm" asChild>
            <Link to="/order-requests?view=ai&channel=telegram">
              <MessagesSquare className="size-4" />
              {t(`${K}.openConversations`)}
            </Link>
          </Button>
        ) : null}
      </SectionHeader>
      {enabled && !aiAllowed ? (
        <CardContent>
          <InfoCallout tone="warning">{t(`${K}.aiOff`)}</InfoCallout>
        </CardContent>
      ) : null}
      {nudges ? (
        <CardContent>
          <ToggleRow
            form={form}
            name="customerBot.aiNudge"
            icon={BellRing}
            label={t(`${K}.nudgeTitle`)}
            hint={t(`${K}.nudgeText`)}
            bare
          />
        </CardContent>
      ) : null}
    </Card>
  );
}

const FAQ_MAX = 30;

/**
 * AI shu bo'limdan TASHQARIDA yozilgan nimalarni biladi (`buildFacts`): qayerda
 * yozilishi va nima yetishmayotgani. Ilgari «faqat shulardan gapiradi» deyilardi,
 * salomlashuv va bot tavsifi esa aytilmasdi.
 */
export function CustomerBotAiSourcesCard({
  form,
}: {
  form: UseFormReturn<CompanySettingsFormData>;
}) {
  const { t } = useTranslation();
  const { data: services } = useServiceDescriptions();
  const bot = form.watch('customerBot');
  const has = (v?: string | null) => Boolean(v?.trim());
  const texts = [
    { name: t('settings.company.customerBot.welcome.title'), ok: has(bot.welcomeUz) },
    {
      name: t('settings.company.customerBot.profile.title'),
      ok: has(form.watch('telegramBotDescription')),
    },
  ];
  const facts = [
    { name: t('settings.company.customerBot.cabinet.foundedYear'), value: bot.aiFoundedYear },
    { name: t('settings.company.customerBot.cabinet.landmark'), value: bot.aiLandmark },
  ];
  const contacts = [
    // Mijozlar telefoni bo'sh bo'lsa bot korxona telefonini aytadi.
    { name: t(`${K}.sources.phone`), value: form.watch('customerPhone') || form.watch('phone') },
    { name: t(`${K}.sources.address`), value: addressText([form.watch('address')]) },
  ];
  const missingText = (rows: { name: string; ok: boolean }[]) =>
    rows.some((r) => r.ok)
      ? t(`${K}.sources.missing`, {
          names: joinLabels(rows.filter((r) => !r.ok).map((r) => r.name)),
        })
      : t(`${K}.sources.none`);
  const valueRow = (rows: { name: string; value?: string | null }[]) => {
    const checked = rows.map((r) => ({ name: r.name, ok: has(r.value) }));
    return checked.every((r) => r.ok)
      ? { value: rows.map((r) => r.value).join(', '), warn: false }
      : { value: missingText(checked), warn: true };
  };

  return (
    <Card>
      <SectionHeader
        icon={BookOpen}
        title={t(`${K}.sources.title`)}
        description={t(`${K}.sources.description`)}
      />
      <CardContent className="divide-y divide-border/60">
        {services && services.total > 0 ? (
          <SettingsLinkRow
            icon={Tag}
            label={t(`${K}.sources.services`)}
            value={
              services.missing.length === 0
                ? t(`${K}.sources.servicesAll`, { count: services.total })
                : t(`${K}.sources.servicesMissing`, {
                    names:
                      services.missing.length > 5
                        ? t(`${K}.sources.andMore`, {
                            names: services.missing.slice(0, 5).join(', '),
                            count: services.missing.length - 5,
                          })
                        : services.missing.join(', '),
                  })
            }
            warn={services.missing.length > 0}
            to="/services"
            action={t(`${K}.openServices`)}
          />
        ) : null}
        <SettingsLinkRow
          icon={Send}
          label={t(`${K}.sources.texts`)}
          value={texts.every((r) => r.ok) ? t(`${K}.sources.written`) : missingText(texts)}
          warn={!texts.every((r) => r.ok)}
          to={customerBotHref('bot')}
          action={t('settings.company.customerBot.sections.bot.title')}
        />
        <SettingsLinkRow
          icon={Building2}
          label={t(`${K}.sources.facts`)}
          {...valueRow(facts)}
          to={customerBotHref('kabinet')}
          action={t('settings.company.customerBot.sections.kabinet.title')}
        />
        <SettingsLinkRow
          icon={Phone}
          label={t(`${K}.sources.contacts`)}
          {...valueRow(contacts)}
          to="/settings?tab=company"
          action={t('settings.tabs.company')}
        />
      </CardContent>
    </Card>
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
  const [open, setOpen] = useState(false);
  const have = new Set(existing.map((q) => q.trim().toLowerCase()));
  const left = FAQ_SUGGESTIONS.map((key) => t(`${K}.faqSuggest.${key}`)).filter(
    (q) => !have.has(q.trim().toLowerCase()),
  );
  if (left.length === 0) return null;
  return (
    <div className="space-y-3">
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="max-sm:h-10 max-sm:w-full"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <ListPlus className="size-4" />
        {t(`${K}.faqSuggestOpen`)} ({left.length})
        <ChevronDown className={cn('size-4 transition-transform', open && 'rotate-180')} />
      </Button>
      {open ? (
        <div className="space-y-2">
          <p className="text-sm text-muted-foreground">{t(`${K}.faqSuggestHint`)}</p>
          <div className="flex flex-wrap gap-2">
            {left.map((q) => (
              <Button
                key={q}
                type="button"
                variant="outline"
                size="sm"
                className="h-auto min-h-9 whitespace-normal py-1.5 text-left font-normal"
                onClick={() => {
                  setOpen(false);
                  onPick(q);
                }}
              >
                <Plus className="size-3.5 shrink-0" />
                {q}
              </Button>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}

/**
 * Korxonaning savol-javoblari — AI ko'p so'raladigan savolga shu MA'NODA javob
 * beradi (`ai.faq`, server `sanitizeFaq`). Ro'yxat yig'iq: 30 tagacha savol
 * ochiq maydonlar bilan sahifani cho'zib yuborardi, bir vaqtda bittasi ochiladi.
 */
export function CustomerBotFaqCard({ form }: { form: UseFormReturn<CompanySettingsFormData> }) {
  const { t } = useTranslation();
  const { fields, append, remove } = useFieldArray({
    control: form.control,
    name: 'customerBot.aiFaq',
  });
  const [open, setOpen] = useState<number | null>(null);
  const items = form.watch('customerBot.aiFaq') ?? [];
  const add = (q: string) => {
    append(
      { q, a: '' },
      { focusName: `customerBot.aiFaq.${fields.length}.${q ? 'a' : 'q'}` },
    );
    setOpen(fields.length);
  };
  const full = fields.length >= FAQ_MAX;

  return (
    <Card>
      <SectionHeader
        icon={MessageCircleQuestion}
        title={fields.length > 0 ? `${t(`${K}.faqTitle`)} (${fields.length})` : t(`${K}.faqTitle`)}
        description={t(`${K}.faqHint`)}
        actionBelow
        action={
          <Button type="button" variant="outline" size="sm" disabled={full} onClick={() => add('')}>
            <Plus className="size-4" />
            {t(`${K}.faqAdd`)}
          </Button>
        }
      />
      <CardContent className="space-y-4">
        {fields.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t(`${K}.faqEmpty`)}</p>
        ) : (
          <ul className="divide-y divide-border/70 rounded-lg border border-border">
            {fields.map((item, i) => (
              <li key={item.id} className={cn('p-3 sm:px-4', open === i && 'bg-muted/40')}>
                {open === i ? (
                  <div className="flex items-start gap-3">
                    <div className="min-w-0 flex-1 space-y-3">
                      <label className="block space-y-1.5">
                        <span className="text-sm font-medium">{t(`${K}.faqQ`)}</span>
                        <Input
                          {...form.register(`customerBot.aiFaq.${i}.q`)}
                          maxLength={200}
                          placeholder={t(`${K}.faqQPh`)}
                        />
                      </label>
                      <label className="block space-y-1.5">
                        <span className="text-sm font-medium">{t(`${K}.faqA`)}</span>
                        <Textarea
                          {...form.register(`customerBot.aiFaq.${i}.a`)}
                          maxLength={600}
                          rows={3}
                          placeholder={t(`${K}.faqAPh`)}
                        />
                      </label>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="-ml-3 text-destructive hover:text-destructive"
                        onClick={() => {
                          remove(i);
                          setOpen(null);
                        }}
                      >
                        <Trash2 className="size-4" />
                        {t(`${K}.faqRemove`)}
                      </Button>
                    </div>
                    <button
                      type="button"
                      aria-expanded
                      aria-label={t(`${K}.faqClose`)}
                      onClick={() => setOpen(null)}
                      className="-m-2 shrink-0 rounded-md p-2 text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring/60"
                    >
                      <ChevronUp className="size-[18px]" />
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    aria-expanded={false}
                    onClick={() => setOpen(i)}
                    className="flex w-full items-center gap-3 rounded-md text-left text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring/60"
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block break-words font-medium">
                        {items[i]?.q?.trim() || t(`${K}.faqNew`)}
                      </span>
                      {items[i]?.a?.trim() ? (
                        <span className="line-clamp-2 text-muted-foreground">{items[i].a}</span>
                      ) : (
                        <span className="block text-amber-800 dark:text-amber-400">
                          {t(`${K}.faqNoAnswer`)}
                        </span>
                      )}
                    </span>
                    <ChevronDown className="size-[18px] shrink-0 text-muted-foreground" />
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
        {full ? (
          <p className="text-sm text-muted-foreground">{t(`${K}.faqMax`)}</p>
        ) : (
          <FaqSuggestions existing={items.map((x) => x.q)} onPick={add} />
        )}
      </CardContent>
    </Card>
  );
}

/**
 * AI o'rganish takliflari (server `CustomerBotAiLearningService`): mijozlar
 * so'ragan, AI bilmagan savollar va operator javoblaridan qoralama. Rahbar
 * matnni tuzatib qo'shadi — server `ai.faq` ga yozadi; bu yerda formadagi
 * ro'yxat ham yangilanadi, aks holda keyingi «Saqlash» eski ro'yxat bilan
 * qo'shilganini o'chirib yuborardi.
 */
export function CustomerBotSuggestionsCard({
  form,
}: {
  form: UseFormReturn<CompanySettingsFormData>;
}) {
  const { t } = useTranslation();
  const { data } = useCustomerBotAiSuggestions(true);
  const refresh = useRefreshCustomerBotAiSuggestions();
  const items = data ?? [];
  return (
    <Card>
      <SectionHeader
        icon={GraduationCap}
        title={items.length > 0 ? `${t(`${K}.learnTitle`)} (${items.length})` : t(`${K}.learnTitle`)}
        description={t(`${K}.learnHint`)}
        actionBelow
        action={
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
        }
      />
      <CardContent>
        {items.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t(`${K}.learnEmpty`)}</p>
        ) : (
          <ul className="divide-y divide-border/70 rounded-lg border border-border">
            {items.map((s) => (
              <SuggestionItem key={s.id} item={s} form={form} />
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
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
  const [open, setOpen] = useState(false);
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

  const dismiss = (
    <Button
      type="button"
      variant="ghost"
      size="sm"
      className={cn('max-sm:h-10', !open && 'max-sm:flex-1')}
      disabled={busy}
      onClick={() => reject.mutate(item.id)}
    >
      <X className="size-4" />
      {t(`${K}.learnReject`)}
    </Button>
  );

  if (!open) {
    return (
      <li className="flex flex-col gap-3 p-3 sm:flex-row sm:items-center sm:px-4">
        <div className="min-w-0 flex-1 text-sm">
          <p className="break-words font-medium">{item.question}</p>
          <p className="text-muted-foreground">
            {t(`${K}.learnHits`, { count: item.hits })}
            {item.answer ? `, ${t(`${K}.learnHasAnswer`)}` : ''}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {dismiss}
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="max-sm:h-10 max-sm:flex-1"
            onClick={() => setOpen(true)}
          >
            {item.answer ? <Check className="size-4" /> : <Pencil className="size-4" />}
            {t(`${K}.${item.answer ? 'learnReview' : 'learnWrite'}`)}
          </Button>
        </div>
      </li>
    );
  }

  return (
    <li className="space-y-3 bg-muted/40 p-3 sm:px-4">
      <label className="block space-y-1.5">
        <span className="text-sm font-medium">{t(`${K}.faqQ`)}</span>
        <Input value={question} onChange={(e) => setQuestion(e.target.value)} maxLength={200} />
      </label>
      <label className="block space-y-1.5">
        <span className="text-sm font-medium">{t(`${K}.faqA`)}</span>
        <Textarea
          autoFocus
          value={answer}
          onChange={(e) => setAnswer(e.target.value)}
          maxLength={600}
          rows={3}
          placeholder={t(`${K}.learnAnswerPh`)}
        />
      </label>
      {item.examples.length > 0 ? (
        <details className="group text-sm [&_summary::-webkit-details-marker]:hidden">
          <summary className="flex cursor-pointer list-none items-center gap-1.5 text-muted-foreground">
            <ChevronRight className="size-3.5 transition-transform group-open:rotate-90" />
            {t(`${K}.learnFrom`)}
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
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        {dismiss}
        <Button
          type="button"
          size="sm"
          className="max-sm:h-10"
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
