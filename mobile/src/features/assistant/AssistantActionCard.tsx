import { useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { View } from 'react-native';
import { queryKeys } from '@/api';
import { aiAssistantApi } from '@/modules/ai-assistant/api';
import {
  actionCardText,
  actionResultText,
  isActionExpired,
  type AssistantActionProposal,
  type AssistantActionState,
} from '@/modules/ai-assistant/actions';
import { Button, Text } from '~/components/ui';
import { useFormatDate, useTranslation } from '~/i18n';
import { cn } from '~/lib/utils';

/**
 * AI taklif qilgan amalning tasdiq kartasi — web'dagi bilan bir xil matn
 * (`modules/ai-assistant/actions.ts`). Amal faqat «Bajarish» bosilganda
 * bajariladi; holat ekran xotirasida (mobil suhbat tarixi saqlanmaydi).
 */
export function AssistantActionCard({ action }: { action: AssistantActionProposal }) {
  const { t } = useTranslation();
  const { formatDateTime } = useFormatDate();
  const queryClient = useQueryClient();
  const [state, setState] = useState<AssistantActionState>('pending');
  const [note, setNote] = useState<string | null>(null);

  const { title, lines } = actionCardText(action, t, formatDateTime);
  const expired = state === 'pending' && isActionExpired(action);

  const confirm = async () => {
    setState('running');
    try {
      const result = await aiAssistantApi.confirmAction(action.token);
      setNote(actionResultText(result, t, formatDateTime));
      setState('done');
      void queryClient.invalidateQueries({ queryKey: queryKeys.orders.all });
      void queryClient.invalidateQueries({ queryKey: queryKeys.followUps.all });
    } catch (err: unknown) {
      const raw = (err as { response?: { data?: { message?: string | string[] } } })
        ?.response?.data?.message;
      setNote(Array.isArray(raw) ? raw.join(', ') : raw || t('assistant.actions.failed'));
      setState('failed');
    }
  };

  return (
    <View
      className={cn(
        'mt-2 gap-1 rounded-xl border p-3',
        // Kutayotgan karta ajralib tursin (bosish kerak), hal bo'lgani — sokin.
        (state === 'pending' || state === 'running') && !expired
          ? 'border-primary/50 bg-primary/5'
          : state === 'failed'
            ? 'border-destructive/30 bg-destructive/5'
            : 'border-divider bg-muted/30',
      )}
    >
      <Text variant="bodyStrong">{title}</Text>
      {lines.map((line) => (
        <Text key={line} variant="caption" tone="muted">
          {line}
        </Text>
      ))}
      {(state === 'pending' || state === 'running') && !expired ? (
        <View className="mt-2 flex-row gap-2">
          <Button
            label={t('assistant.actions.confirm')}
            size="sm"
            haptic="success"
            loading={state === 'running'}
            onPress={confirm}
          />
          <Button
            label={t('assistant.actions.cancel')}
            size="sm"
            variant="outline"
            disabled={state === 'running'}
            onPress={() => setState('cancelled')}
          />
        </View>
      ) : (
        <Text
          variant="caption"
          className={cn(
            'mt-1',
            state === 'done' && 'text-success',
            state === 'failed' && 'text-destructive',
            (state === 'cancelled' || expired) && 'text-muted-foreground',
          )}
        >
          {expired
            ? t('assistant.actions.expired')
            : state === 'cancelled'
              ? t('assistant.actions.cancelled')
              : note}
        </Text>
      )}
    </View>
  );
}
