import { useMutation } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Mic, Send, Sparkles, Square } from 'lucide-react-native';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { aiAssistantApi } from '@/modules/ai-assistant/api';
import type { AssistantTurn } from '@/modules/ai-assistant/api';
import type { AssistantActionProposal } from '@/modules/ai-assistant/actions';
import { AssistantActionCard } from '~/features/assistant/AssistantActionCard';
import {
  formatVoiceElapsed,
  useAssistantVoice,
} from '~/features/assistant/useAssistantVoice';
import { getAssistantPages } from '@/modules/ai-assistant/nav-pages';
import { useCompanyPermissions } from '@/modules/companies/hooks/useCompanyBranding';
import {
  Button,
  Card,
  EmptyState,
  IconButton,
  ScreenHeader,
  Text,
  appToast,
} from '~/components/ui';
import { useTranslation } from '~/i18n';
import { cn } from '~/lib/utils';
import { useCurrentRole } from '~/stores/auth-store';
import { useThemeColors } from '~/theme/ThemeProvider';

interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  links?: { href: string; label: string }[];
  actions?: AssistantActionProposal[];
  isError?: boolean;
}

/**
 * AI yordamchi — xodimga tizimni tushuntiradi.
 *
 * Sahifa lug'ati foydalanuvchi MENYUSIDAN yuboriladi (`getAssistantPages`).
 */
export default function AssistantScreen() {
  const { t, locale } = useTranslation();
  const router = useRouter();
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const role = useCurrentRole();
  const perms = useCompanyPermissions();
  const scrollRef = useRef<ScrollView>(null);

  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([]);

  const pages = useMemo(
    () => getAssistantPages(role, t, perms),
    [role, t, perms],
  );

  const onTranscript = useCallback((text: string) => {
    setInput(text);
  }, []);

  const voice = useAssistantVoice(locale, onTranscript);
  const voiceBusy =
    voice.phase === 'recording' || voice.phase === 'transcribing';

  const ask = useMutation({
    mutationFn: (message: string) =>
      aiAssistantApi.ask({
        message,
        pagePath: '/mobile',
        locale,
        pages,
        history: messages
          .filter((m) => !m.isError)
          .slice(-6)
          .map(
            (item): AssistantTurn => ({
              role: item.role,
              text: item.text,
            }),
          ),
      }),
    onSuccess: (data) => {
      setMessages((prev) => [
        ...prev,
        {
          id: `a-${Date.now()}`,
          role: 'assistant',
          text: data.answer,
          links: data.links?.map((link) => ({
            href: link.href,
            label: link.label,
          })),
          actions: data.actions?.length ? data.actions : undefined,
        },
      ]);
      setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 80);
    },
    onError: (err) => {
      const anyErr = err as {
        response?: { data?: { message?: string | string[] } };
        message?: string;
      };
      const raw = anyErr?.response?.data?.message ?? anyErr?.message;
      const errorText = Array.isArray(raw)
        ? raw.join(', ')
        : raw || t('assistant.errorGeneric');
      setMessages((prev) => [
        ...prev,
        {
          id: `e-${Date.now()}`,
          role: 'assistant',
          text: String(errorText),
          isError: true,
        },
      ]);
      appToast.fromError(err);
    },
  });

  const send = (override?: string) => {
    const text = (override ?? input).trim();
    if (!text || ask.isPending || voiceBusy) return;
    setMessages((prev) => [
      ...prev,
      { id: `u-${Date.now()}`, role: 'user', text },
    ]);
    setInput('');
    ask.mutate(text);
    setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 80);
  };

  const onMic = async () => {
    const result = await voice.toggle();
    if (!result || !('error' in result) || !result.error) return;
    const key =
      result.error === 'micDenied'
        ? 'assistant.voice.micDenied'
        : result.error === 'empty'
          ? 'assistant.voice.empty'
          : 'assistant.voice.failed';
    appToast.error(t(key));
  };

  const { ask: askParam } = useLocalSearchParams<{ ask?: string }>();
  const askedRef = useRef(false);
  useEffect(() => {
    if (askParam !== 'health' || askedRef.current) return;
    askedRef.current = true;
    send(t('assistant.healthPrompt'));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [askParam]);

  return (
    <View className="flex-1 bg-background">
      <ScreenHeader title={t('assistant.title')} />

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        className="flex-1"
      >
        <ScrollView
          ref={scrollRef}
          contentContainerStyle={{ padding: 16, gap: 12, flexGrow: 1 }}
          keyboardShouldPersistTaps="handled"
        >
          {messages.length === 0 ? (
            <EmptyState
              icon={Sparkles}
              title={t('assistant.title')}
              description={t('assistant.welcome')}
              action={
                <View className="w-full gap-2">
                  <View className="mb-1 flex-row items-center gap-2 px-1">
                    <Mic size={14} color={colors.primary} />
                    <Text variant="caption" tone="muted" className="flex-1">
                      {t('assistant.voice.hint')}
                    </Text>
                  </View>
                  <Button
                    label={t('assistant.quick.whatIsThis')}
                    variant="outline"
                    onPress={() => send(t('assistant.quick.whatIsThis'))}
                  />
                  <Button
                    label={t('assistant.quick.myRole')}
                    variant="outline"
                    onPress={() => send(t('assistant.quick.myRole'))}
                  />
                </View>
              }
            />
          ) : null}

          {messages.map((message) => (
            <View
              key={message.id}
              className={cn(
                'max-w-[88%]',
                message.role === 'user' ? 'self-end' : 'self-start',
              )}
            >
              <Card
                tone={
                  message.isError
                    ? 'destructive'
                    : message.role === 'user'
                      ? 'primary'
                      : 'default'
                }
                className={
                  message.role === 'user' && !message.isError
                    ? 'bg-primary/10'
                    : undefined
                }
              >
                <Text variant="body">{message.text}</Text>
                {message.links?.length ? (
                  <View className="mt-2 flex-row flex-wrap gap-2">
                    {message.links.map((link) => (
                      <Button
                        key={link.href}
                        label={link.label}
                        variant="outline"
                        size="sm"
                        onPress={() => router.push(link.href as never)}
                      />
                    ))}
                  </View>
                ) : null}
                {message.actions?.map((action) => (
                  <AssistantActionCard key={action.token} action={action} />
                ))}
              </Card>
            </View>
          ))}

          {ask.isPending ? (
            <View className="self-start flex-row items-center gap-2 rounded-2xl border border-border bg-card px-3 py-2.5">
              <ActivityIndicator color={colors.primary} size="small" />
              <Text variant="caption" tone="muted">
                {t('assistant.thinking')}
              </Text>
            </View>
          ) : null}
        </ScrollView>

        <View
          style={{ paddingBottom: insets.bottom || 12 }}
          className="border-t border-divider bg-card"
        >
          {voice.phase === 'recording' ? (
            <View className="flex-row items-center gap-2 border-b border-destructive/20 bg-destructive/10 px-4 py-2">
              <View className="size-2 rounded-full bg-destructive" />
              <Text variant="caption" className="flex-1 text-destructive">
                {t('assistant.voice.listening')} ·{' '}
                {formatVoiceElapsed(voice.elapsedMs)}
              </Text>
              <Pressable onPress={() => void voice.cancel()} hitSlop={8}>
                <Text variant="caption" className="font-medium text-destructive">
                  {t('assistant.voice.cancel')}
                </Text>
              </Pressable>
            </View>
          ) : null}
          {voice.phase === 'transcribing' ? (
            <View className="flex-row items-center gap-2 border-b border-divider bg-muted/40 px-4 py-2">
              <ActivityIndicator color={colors.primary} size="small" />
              <Text variant="caption" tone="muted">
                {t('assistant.voice.transcribing')}
              </Text>
            </View>
          ) : null}

          <View className="flex-row items-end gap-2 px-4 pt-3">
            <IconButton
              icon={voice.phase === 'recording' ? Square : Mic}
              variant={voice.phase === 'recording' ? 'destructive' : 'outline'}
              size={48}
              accessibilityLabel={
                voice.phase === 'recording'
                  ? t('assistant.voice.stop')
                  : t('assistant.voice.start')
              }
              disabled={ask.isPending || voice.phase === 'transcribing'}
              onPress={() => void onMic()}
            />
            <View className="max-h-28 flex-1 rounded-xl border border-input bg-background px-3 py-2">
              <TextInput
                value={input}
                onChangeText={setInput}
                placeholder={
                  voice.phase === 'recording'
                    ? t('assistant.voice.listening')
                    : t('assistant.placeholder')
                }
                placeholderTextColor={colors.mutedForeground}
                multiline
                editable={!voiceBusy}
                className="font-sans text-base text-foreground"
              />
            </View>
            <IconButton
              icon={Send}
              variant="primary"
              size={48}
              accessibilityLabel={t('assistant.send')}
              disabled={!input.trim() || ask.isPending || voiceBusy}
              onPress={() => send()}
            />
          </View>
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}
