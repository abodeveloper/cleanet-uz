import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { usePathname } from 'expo-router';
import { api } from '../lib/api';

type ChatMessage = {
  id: string;
  role: 'user' | 'assistant';
  text: string;
};

function newId() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function AiAssistantFab() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loading, setLoading] = useState(false);
  const scrollRef = useRef<ScrollView>(null);

  useEffect(() => {
    if (open) {
      setTimeout(
        () => scrollRef.current?.scrollToEnd({ animated: true }),
        100,
      );
    }
  }, [messages, open, loading]);

  const send = async (text: string) => {
    const message = text.trim();
    if (!message || loading) return;

    setMessages((prev) => [
      ...prev,
      { id: newId(), role: 'user', text: message },
    ]);
    setInput('');
    setLoading(true);

    try {
      const { data } = await api.post<{ answer: string }>('/ai/assistant/ask', {
        message,
        pagePath: pathname || '/mobile',
        locale: 'uz-latn',
      });
      setMessages((prev) => [
        ...prev,
        { id: newId(), role: 'assistant', text: data.answer },
      ]);
    } catch (err: unknown) {
      const anyErr = err as {
        response?: { data?: { message?: string | string[] } };
        message?: string;
      };
      const raw = anyErr?.response?.data?.message ?? anyErr?.message;
      const errorText = Array.isArray(raw)
        ? raw.join(', ')
        : raw || 'Javob olinmadi. Keyinroq urinib ko‘ring.';
      setMessages((prev) => [
        ...prev,
        { id: newId(), role: 'assistant', text: String(errorText) },
      ]);
    } finally {
      setLoading(false);
    }
  };

  const quick = [
    'Bu ekran nima uchun?',
    'Mening rolim nima qila oladi?',
    'Qanday boshlayman?',
  ];

  return (
    <>
      <Pressable
        style={styles.fab}
        onPress={() => setOpen(true)}
        accessibilityLabel="AI yordamchi"
      >
        <Text style={styles.fabText}>AI</Text>
      </Pressable>

      <Modal
        visible={open}
        animationType="slide"
        transparent
        onRequestClose={() => setOpen(false)}
      >
        <View style={styles.backdrop}>
          <View style={styles.sheet}>
            <View style={styles.header}>
              <View>
                <Text style={styles.title}>AI yordamchi</Text>
                <Text style={styles.subtitle}>Tizim haqida savol bering</Text>
              </View>
              <Pressable onPress={() => setOpen(false)} hitSlop={12}>
                <Text style={styles.close}>Yopish</Text>
              </Pressable>
            </View>

            <ScrollView
              ref={scrollRef}
              style={styles.messages}
              contentContainerStyle={styles.messagesContent}
            >
              {messages.length === 0 && (
                <View style={styles.welcomeBox}>
                  <Text style={styles.welcome}>
                    Salom! SmartWash ERP qanday ishlashini so‘rang.
                  </Text>
                  {quick.map((q) => (
                    <Pressable
                      key={q}
                      style={styles.chip}
                      onPress={() => void send(q)}
                    >
                      <Text style={styles.chipText}>{q}</Text>
                    </Pressable>
                  ))}
                </View>
              )}
              {messages.map((m) => (
                <View
                  key={m.id}
                  style={[
                    styles.bubble,
                    m.role === 'user' ? styles.userBubble : styles.botBubble,
                  ]}
                >
                  <Text
                    style={
                      m.role === 'user' ? styles.userText : styles.botText
                    }
                  >
                    {m.text}
                  </Text>
                </View>
              ))}
              {loading && (
                <View style={styles.loadingRow}>
                  <ActivityIndicator color="#0f766e" />
                  <Text style={styles.loadingText}>Javob tayyorlanmoqda...</Text>
                </View>
              )}
            </ScrollView>

            <View style={styles.inputRow}>
              <TextInput
                style={styles.input}
                value={input}
                onChangeText={setInput}
                placeholder="Savolingizni yozing..."
                placeholderTextColor="#94a3b8"
                editable={!loading}
                multiline
                maxLength={1000}
              />
              <Pressable
                style={[
                  styles.sendBtn,
                  (!input.trim() || loading) && styles.sendDisabled,
                ]}
                disabled={!input.trim() || loading}
                onPress={() => void send(input)}
              >
                <Text style={styles.sendText}>Yubor</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  fab: {
    position: 'absolute',
    right: 20,
    bottom: 28,
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: '#0f766e',
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 6,
    shadowOffset: { width: 0, height: 3 },
    elevation: 4,
    zIndex: 50,
  },
  fabText: { color: '#fff', fontWeight: '800', fontSize: 16 },
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15,23,42,0.45)',
    justifyContent: 'flex-end',
  },
  sheet: {
    maxHeight: '82%',
    backgroundColor: '#fff',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderBottomWidth: 1,
    borderBottomColor: '#e2e8f0',
  },
  title: { fontSize: 17, fontWeight: '700', color: '#0f172a' },
  subtitle: { marginTop: 2, fontSize: 12, color: '#64748b' },
  close: { color: '#0f766e', fontWeight: '600' },
  messages: { maxHeight: 420 },
  messagesContent: { padding: 14, gap: 10 },
  welcomeBox: { gap: 8 },
  welcome: { color: '#64748b', marginBottom: 4 },
  chip: {
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: '#f8fafc',
  },
  chipText: { color: '#0f172a', fontSize: 13 },
  bubble: {
    maxWidth: '88%',
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  userBubble: {
    alignSelf: 'flex-end',
    backgroundColor: '#0f766e',
  },
  botBubble: {
    alignSelf: 'flex-start',
    backgroundColor: '#f1f5f9',
  },
  userText: { color: '#fff', fontSize: 14, lineHeight: 20 },
  botText: { color: '#0f172a', fontSize: 14, lineHeight: 20 },
  loadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  loadingText: { color: '#64748b', fontSize: 13 },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 8,
    padding: 12,
    borderTopWidth: 1,
    borderTopColor: '#e2e8f0',
  },
  input: {
    flex: 1,
    minHeight: 42,
    maxHeight: 100,
    borderWidth: 1,
    borderColor: '#e2e8f0',
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: '#0f172a',
  },
  sendBtn: {
    backgroundColor: '#0f766e',
    borderRadius: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  sendDisabled: { opacity: 0.45 },
  sendText: { color: '#fff', fontWeight: '700' },
});
