import { useTranslation } from '@/i18n';
import { useAssistantTalkStore } from '@/stores/assistant-talk-store';

/** Holat SO'Z bilan — rang va harakatning o'zi yetarli emas. */
export function useTalkLabel(): string {
  const { t } = useTranslation();
  const status = useAssistantTalkStore((s) => s.status);
  const phase = useAssistantTalkStore((s) => s.phase);
  const muted = useAssistantTalkStore((s) => s.muted);
  if (status === 'connecting') return t('assistant.talk.connecting');
  if (phase === 'speaking') return t('assistant.talk.speaking');
  if (phase === 'thinking') return t('assistant.talk.thinking');
  return t(muted ? 'assistant.talk.muted' : 'assistant.talk.listening');
}
