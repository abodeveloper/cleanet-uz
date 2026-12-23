import { useState } from 'react';
import type { UseFormReturn } from 'react-hook-form';
import { UnsavedChangesBar } from '@/components/common';
import { Form } from '@/components/ui/form';
import { Skeleton } from '@/components/ui/skeleton';
import { useTranslation } from '@/i18n';
import type { CompanySettingsFormData } from '@/modules/auth';
import {
  CustomerBotAiCard,
  CustomerBotAiSourcesCard,
  CustomerBotFaqCard,
  CustomerBotSuggestionsCard,
} from './CustomerBotAiCard';
import { CustomerBotConnection } from './CustomerBotConnection';
import { CustomerBotFeaturesCard } from './CustomerBotFeaturesCard';
import { CustomerBotPortfolioCard } from './CustomerBotPortfolioCard';
import { CustomerBotProfileCard } from './CustomerBotProfileCard';
import { CustomerBotScheduleCard } from './CustomerBotScheduleCard';
import {
  CustomerBotLanguage,
  CustomerBotSectionTabs,
  CustomerBotStatusLine,
  type BotTextLocale,
} from './CustomerBotSections';
import { CustomerBotWelcomeCard } from './CustomerBotWelcomeCard';
import { CabinetAboutCard, CabinetHomeCard, CabinetLookCard } from './CustomerCabinetCards';
import {
  botConnection,
  type CustomerBotCompanyInfo,
} from './customer-bot-connection';
import { useCustomerBotSection } from './customer-bot-sections';
import type { SettingsSaveProblem } from './settings-save-problem';

export type { CustomerBotCompanyInfo } from './customer-bot-connection';

const K = 'settings.company.customerBot';

type Props = {
  form: UseFormReturn<CompanySettingsFormData>;
  companyInfo?: CustomerBotCompanyInfo | null;
  saving: boolean;
  problem: SettingsSaveProblem;
  onSubmit: (data: CompanySettingsFormData) => Promise<void>;
};

/**
 * Korxona mijoz boti va Kabineti — besh bo'lim (`customer-bot-sections.ts`):
 * tepada bot holati BITTA qatorda, ostida bo'lim tanlovi, bir vaqtda bitta
 * bo'lim. Webhook URL/secret tenantga ko'rsatilmaydi — tizim o'zi ulaydi.
 */
export function CustomerBotTab(props: Props) {
  // Holat kelmaguncha «Bot hali ulanmagan» deb yolg'on aytmaymiz.
  if (!props.companyInfo) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-14 rounded-lg" />
        <Skeleton className="h-12 rounded-lg sm:w-2/3" />
        <Skeleton className="h-72 rounded-lg" />
      </div>
    );
  }
  return <Loaded {...props} companyInfo={props.companyInfo} />;
}

function Loaded({
  form,
  companyInfo,
  saving,
  problem,
  onSubmit,
}: Props & { companyInfo: CustomerBotCompanyInfo }) {
  const { t } = useTranslation();
  const { status, deepLink } = botConnection(companyInfo);
  const [section, setSection] = useCustomerBotSection(status === 'ok');
  const [locale, setLocale] = useState<BotTextLocale>('uz');
  const bot = form.watch('customerBot');
  const username =
    status === 'off' ? null : form.formState.defaultValues?.telegramBotUsername?.trim() || null;

  return (
    <div className="space-y-4">
      <CustomerBotStatusLine
        status={status}
        username={username}
        deepLink={deepLink}
        onConnect={() => setSection('connect')}
        showFix={section !== 'connect'}
      />
      <CustomerBotSectionTabs value={section} onChange={setSection} problemIn={problem?.section} />

      <Form {...form}>
        <form
          onSubmit={form.handleSubmit(onSubmit)}
          className="space-y-4"
          id="customer-bot-form"
        >
          {section === 'connect' ? (
            <CustomerBotConnection form={form} companyInfo={companyInfo} />
          ) : null}

          {section === 'bot' ? (
            <>
              <CustomerBotLanguage
                value={locale}
                onChange={setLocale}
                texts={[
                  {
                    name: t(`${K}.profile.title`),
                    uz: form.watch('telegramBotDescription') ?? '',
                    ru: bot.descriptionRu,
                  },
                  { name: t(`${K}.welcome.title`), uz: bot.welcomeUz, ru: bot.welcomeRu },
                ]}
              />
              {/* Mijoz ko'radigan tartibda: avval tavsif, «Start» dan keyin salomlashuv. */}
              <CustomerBotProfileCard locale={locale} />
              <CustomerBotWelcomeCard form={form} locale={locale} />
            </>
          ) : null}

          {section === 'kabinet' ? (
            <>
              <CabinetLookCard form={form} />
              <CustomerBotLanguage
                value={locale}
                onChange={setLocale}
                texts={[
                  { name: t(`${K}.cabinet.slogan`), uz: bot.sloganUz, ru: bot.sloganRu },
                  { name: t(`${K}.cabinet.tagline`), uz: bot.taglineUz, ru: bot.taglineRu },
                  { name: t(`${K}.cabinet.about`), uz: bot.aboutUz, ru: bot.aboutRu },
                ]}
              />
              <CabinetHomeCard locale={locale} />
              <CabinetAboutCard locale={locale} />
              {/* O'z API'si bor — forma «Saqlash»iga bog'liq emas. */}
              <CustomerBotPortfolioCard />
            </>
          ) : null}

          {section === 'orders' ? (
            <>
              <CustomerBotFeaturesCard form={form} />
              <CustomerBotScheduleCard form={form} companyInfo={companyInfo} />
            </>
          ) : null}

          {section === 'ai' ? (
            <>
              <CustomerBotAiCard form={form} />
              {bot.aiEnabled ? (
                <>
                  <CustomerBotSuggestionsCard form={form} />
                  <CustomerBotFaqCard form={form} />
                  <CustomerBotAiSourcesCard form={form} />
                </>
              ) : null}
            </>
          ) : null}

          {/* O'zgarish boshqa bo'limda qilingan bo'lsa ham panel ko'rinadi —
              forma bitta, «Saqlash» hammasini yozadi. */}
          {form.formState.isDirty && (
            <UnsavedChangesBar saving={saving} problem={problem} onCancel={() => form.reset()} />
          )}
        </form>
      </Form>
    </div>
  );
}
