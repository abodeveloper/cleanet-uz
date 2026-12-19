import { AiAssistantWidget } from '@/components/ai/AiAssistantWidget';
import { useAiEnabled } from '@/modules/companies';
import { InfoCallout } from '@/components/common';
import { useTranslation } from '@/i18n';

/**
 * «AI yordamchi» sahifasi — chapda suhbatlar, o'rtada keng chat. Yon
 * panel (har sahifada) tez savol uchun qoladi; bu yer uzun tahlil, jadval
 * va eski suhbatlar bilan ishlash uchun. Menyuda yo'q — paneldagi
 * «Sahifada ochish» tugmasi bilan ochiladi.
 */
export function AssistantPage() {
  const { t } = useTranslation();
  const aiEnabled = useAiEnabled();
  if (!aiEnabled) {
    return (
      <div className="p-6">
        <InfoCallout tone="info">{t('assistant.errors.disabled.body')}</InfoCallout>
      </div>
    );
  }
  return (
    // Sarlavha (h-16) va telefondagi pastki menyu (`--tabbar-height`) chiqarilgan
    // to'liq balandlik — chat o'zi aylanadi, sahifa emas.
    <div className="h-[calc(100dvh-4rem-var(--tabbar-height)-env(safe-area-inset-top))] lg:h-[calc(100dvh-4rem-env(safe-area-inset-top))]">
      <AiAssistantWidget mode="page" />
    </div>
  );
}
