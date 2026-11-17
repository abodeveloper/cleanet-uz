import type { UseFormReturn } from 'react-hook-form';
import { UnsavedChangesBar } from '@/components/common';
import { Form } from '@/components/ui/form';
import type { CompanySettingsFormData } from '@/modules/auth';
import { CustomerBotFeaturesCard } from './CustomerBotFeaturesCard';
import {
  CustomerBotAiCard,
  CustomerBotAiJournalCard,
  CustomerBotAiKnowledgeCard,
} from './CustomerBotAiCard';
import { CustomerBotConnection } from './CustomerBotConnection';
import { CustomerBotPortfolioCard } from './CustomerBotPortfolioCard';
import { CustomerBotProfileCard } from './CustomerBotProfileCard';
import { CustomerBotScheduleCard } from './CustomerBotScheduleCard';
import {
  CustomerBotSectionIntro,
  CustomerBotSectionTabs,
  CustomerBotStatusLine,
} from './CustomerBotSections';
import { CustomerBotWelcomeCard } from './CustomerBotWelcomeCard';
import {
  botConnection,
  type CustomerBotCompanyInfo,
} from './customer-bot-connection';
import { useCustomerBotSection } from './customer-bot-sections';

export type { CustomerBotCompanyInfo } from './customer-bot-connection';

type Props = {
  form: UseFormReturn<CompanySettingsFormData>;
  companyInfo?: CustomerBotCompanyInfo | null;
  saving: boolean;
  onSubmit: (data: CompanySettingsFormData) => Promise<void>;
};

/**
 * Korxona mijoz Telegram boti — besh bo'lim (`customer-bot-sections.ts`):
 * Ulanish · Mijoz ko'radi · Buyurtma va vaqt · AI sotuvchi · AI suhbatlari.
 * Tepada bot holati BITTA qatorda, ostida bo'lim tanlovi, bir vaqtda bitta
 * bo'lim. Webhook URL/secret tenantga ko'rsatilmaydi — tizim o'zi ulaydi.
 */
export function CustomerBotTab({
  form,
  companyInfo,
  saving,
  onSubmit,
}: Props) {
  const { status, deepLink } = botConnection(companyInfo);
  const [section, setSection] = useCustomerBotSection(status === 'ok');
  const username = form.watch('telegramBotUsername')?.trim() || null;

  return (
    <div className="space-y-4">
      <CustomerBotStatusLine
        status={status}
        username={username}
        deepLink={deepLink}
        onConnect={() => setSection('connect')}
        showFix={section !== 'connect'}
      />
      <CustomerBotSectionTabs value={section} onChange={setSection} />
      <CustomerBotSectionIntro id={section} />

      <Form {...form}>
        <form
          onSubmit={form.handleSubmit(onSubmit)}
          className="space-y-6"
          id="customer-bot-form"
        >
          {section === 'connect' ? (
            <CustomerBotConnection form={form} companyInfo={companyInfo} />
          ) : null}

          {section === 'customer' ? (
            <>
              <CustomerBotWelcomeCard form={form} />
              <CustomerBotProfileCard />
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
              {form.watch('customerBot.aiEnabled') ? (
                <CustomerBotAiKnowledgeCard form={form} />
              ) : null}
            </>
          ) : null}

          {section === 'journal' ? <CustomerBotAiJournalCard /> : null}

          {/* O'zgarish boshqa bo'limda qilingan bo'lsa ham panel ko'rinadi —
              forma bitta, «Saqlash» hammasini yozadi. */}
          {form.formState.isDirty && (
            <UnsavedChangesBar saving={saving} onCancel={() => form.reset()} />
          )}
        </form>
      </Form>
    </div>
  );
}
