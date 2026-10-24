import { useMutation } from '@tanstack/react-query';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Send, Sparkles } from 'lucide-react-native';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  TextInput,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { aiAssistantApi } from '@/modules/ai-assistant/api';
import type { AssistantTurn } from '@/modules/ai-assistant/api';
import type { AssistantActionProposal } from '@/modules/ai-assistant/actions';
import { AssistantActionCard } from '~/features/assistant/AssistantActionCard';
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
  /** AI taklif qilgan amallar — tasdiq kartasi. */
  actions?: AssistantActionProposal[];
}

/**
 * AI yordamchi — xodimga tizimni tushuntiradi.
 *
 * Sahifa lug'ati foydalanuvchi MENYUSIDAN yuboriladi (`getAssistantPages`),
 * ya'ni model faqat shu xodim ko'radigan sahifalarni ataydi. Mobil menyu
 * web menyusidan hosil bo'lgani uchun ro'yxat ikkalasida bir xil.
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

  const ask = useMutation({
    mutationFn: (message: string) =>
      aiAssistantApi.ask({
        message,
        pagePath: '/mobile',
        locale,
        pages,
        history: messages.slice(-6).map(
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
    onError: appToast.fromError,
  });

  const send = (override?: string) => {
    const text = (override ?? input).trim();
    if (!text || ask.isPending) return;
    setMessages((prev) => [
      ...prev,
      { id: `u-${Date.now()}`, role: 'user', text },
    ]);
    setInput('');
    ask.mutate(text);
    setTimeout(() => scrollRef.current?.scrollToEnd({ animated: true }), 80);
  };

  // Ertalabki tahlil bildirishnomasidan kelganda savol o'zi yuboriladi
  // (`?ask=health`) — bir marta, ekran qayta chizilganda takrorlanmaydi.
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
          contentContainerStyle={{ padding: 16, gap: 12 }}
          keyboardShouldPersistTaps="handled"
        >
          {messages.length === 0 ? (
            <EmptyState
              icon={Sparkles}
              title={t('assistant.title')}
              description={t('assistant.welcome')}
              action={
                <View className="gap-2">
                  <Button
                    label={t('assistant.quick.whatIsThis')}
                    variant="outline"
                    onPress={() => setInput(t('assistant.quick.whatIsThis'))}
                  />
                  <Button
                    label={t('assistant.quick.myRole')}
                    variant="outline"
                    onPress={() => setInput(t('assistant.quick.myRole'))}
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
                tone={message.role === 'user' ? 'primary' : 'default'}
                className={message.role === 'user' ? 'bg-primary/10' : undefined}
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
            <View className="self-start p-3">
              <ActivityIndicator color={colors.primary} />
            </View>
          ) : null}
        </ScrollView>

        <View
          style={{ paddingBottom: insets.bottom || 12 }}
          className="flex-row items-end gap-2 border-t border-divider bg-card px-4 pt-3"
        >
          <View className="max-h-28 flex-1 rounded-xl border border-input bg-background px-3 py-2">
            <TextInput
              value={input}
              onChangeText={setInput}
              placeholder={t('assistant.placeholder')}
              placeholderTextColor={colors.mutedForeground}
              multiline
              className="font-sans text-base text-foreground"
            />
          </View>
          <IconButton
            icon={Send}
            variant="primary"
            size={48}
            accessibilityLabel={t('assistant.send')}
            disabled={!input.trim() || ask.isPending}
            onPress={() => send()}
          />
        </View>
      </KeyboardAvoidingView>
    </View>
  );
}
