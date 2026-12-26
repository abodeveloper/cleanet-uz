import { useEffect, useRef } from 'react';
import type { FieldErrors, FieldPath, UseFormReturn } from 'react-hook-form';
import { useSearchParams } from 'react-router-dom';
import { useTranslation } from '@/i18n';
import type { CompanySettingsFormData } from '@/modules/auth';
import type { CustomerBotSectionId } from './customer-bot-sections';
import { COMPANY_SETTINGS_GROUPS } from './settings-nav';

/**
 * Korxona sozlamalari — BITTA forma, lekin bir nechta sahifa va bo'lim. Xato
 * ko'rinmayotgan joyda qolsa «Saqlash» jim to'xtardi. Bu yerda xato maydon →
 * uning sahifasi va bo'limi.
 */
export interface SettingsErrorPlace {
  tab: string;
  section?: CustomerBotSectionId;
  message: string | null;
}

type FieldName = keyof CompanySettingsFormData;
type BotField = keyof CompanySettingsFormData['customerBot'];

const TAB_FIELDS: Record<string, readonly FieldName[]> = {
  'rules-orders': [
    'waiverMaxAmount',
    'waiverCommentThreshold',
    'timingRules',
    'addonPricing',
    'workCalendar',
  ],
  'rules-leads': ['leadAutoAssign', 'leadDeclineReasons'],
  'rules-control': ['itemLabelBadLimit', 'itemLabelBadWindowMinutes'],
  'rules-logistics': ['serviceArea', 'navigationApp', 'dispatchRules'],
  retention: ['auditRetentionDays', 'orderHistoryRetentionDays', 'attendancePhotoRetentionDays'],
};

const BOT_FIELDS: Partial<Record<FieldName, CustomerBotSectionId>> = {
  telegramBotUsername: 'connect',
  telegramBotToken: 'connect',
  telegramWebhookSecret: 'connect',
  telegramBotDescription: 'bot',
};

const BOT_SECTION_FIELDS: Record<Exclude<CustomerBotSectionId, 'connect' | 'kabinet'>, readonly BotField[]> = {
  bot: ['welcomeUz', 'welcomeRu', 'welcomePhoto', 'descriptionRu'],
  orders: ['ordering', 'rating'],
  ai: ['aiEnabled', 'aiFaq'],
};

/** Bot sozlamasida saqlanadi, lekin «Ish qoidalari → Murojaatlar» da turadi. */
const LEAD_BOT_FIELDS: readonly BotField[] = [
  'staffName',
  'hoursEnabled',
  'days',
  'open',
  'close',
  'aiNudge',
];

function firstMessage(error: unknown): string | null {
  if (!error || typeof error !== 'object') return null;
  const { message } = error as { message?: unknown };
  if (typeof message === 'string' && message) return message;
  for (const [key, value] of Object.entries(error)) {
    if (key === 'ref') continue;
    const found = firstMessage(value);
    if (found) return found;
  }
  return null;
}

export function settingsErrorPlace(
  errors: FieldErrors<CompanySettingsFormData>,
): SettingsErrorPlace | null {
  const field = Object.keys(errors)[0] as FieldName | undefined;
  if (!field) return null;
  const message = firstMessage(errors[field]);
  if (field === 'customerBot') {
    const sub = Object.keys(errors.customerBot ?? {})[0] as BotField;
    if (LEAD_BOT_FIELDS.includes(sub)) return { tab: 'rules-leads', message };
    const section = (['bot', 'orders', 'ai'] as const).find((s) =>
      BOT_SECTION_FIELDS[s].includes(sub),
    );
    return { tab: 'customer-bot', section: section ?? 'kabinet', message };
  }
  if (field === 'timingRules' && Object.keys(errors.timingRules ?? {})[0]?.startsWith('lead_')) {
    return { tab: 'rules-leads', message };
  }
  const botSection = BOT_FIELDS[field];
  if (botSection) return { tab: 'customer-bot', section: botSection, message };
  const tab = Object.keys(TAB_FIELDS).find((k) => TAB_FIELDS[k].includes(field));
  if (tab) return { tab, message };
  return { tab: field.endsWith('Permissions') ? 'rules-who' : 'company', message };
}

/** Xato maydonni ekranga olib keladi (bo'lim almashgach chiziladi). */
function revealInvalidField() {
  window.setTimeout(() => {
    const el = document.querySelector<HTMLElement>('main [aria-invalid="true"], main [data-invalid]');
    el?.scrollIntoView({ block: 'center' });
    el?.focus({ preventScroll: true });
  }, 60);
}

/** Saqlash panelidagi sabab va «Ko'rsatish»; xato yo'q — `null`. */
export function useSettingsSaveProblem(form: UseFormReturn<CompanySettingsFormData>) {
  const { t } = useTranslation();
  const [params, setParams] = useSearchParams();
  const { errors } = form.formState;
  const failed = useRef<FieldPath<CompanySettingsFormData>[]>([]);
  useEffect(() => {
    failed.current = Object.keys(errors) as FieldPath<CompanySettingsFormData>[];
  });

  // Maydonlar bir-biriga bog'liq (ish kunlari ↔ yopilish vaqti, nom ↔ token):
  // birini tuzatish ikkinchisidagi xatoni ham yopsin, «Saqlash» qaytib kelsin.
  useEffect(() => {
    const sub = form.watch((_, { name }) => {
      if (name && failed.current.length > 0) void form.trigger(failed.current);
    });
    return () => sub.unsubscribe();
  }, [form]);

  const place = settingsErrorPlace(errors);
  if (!place) return null;

  const labelKey = place.section
    ? `settings.company.customerBot.sections.${place.section}.title`
    : COMPANY_SETTINGS_GROUPS.flatMap((g) => g.items).find((i) => i.value === place.tab)?.labelKey;
  const where = labelKey ? `«${t(labelKey)}»` : '';
  return {
    section: place.section ?? null,
    text: [where, place.message].filter(Boolean).join(': '),
    onShow: () => {
      const next = new URLSearchParams(params);
      next.set('tab', place.tab);
      if (place.section) next.set('section', place.section);
      setParams(next, { replace: true });
      revealInvalidField();
    },
  };
}

export type SettingsSaveProblem = ReturnType<typeof useSettingsSaveProblem>;
