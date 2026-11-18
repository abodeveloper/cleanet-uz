import { useEffect, useState } from 'react';
import { Renderer } from '@openuidev/react-lang';
import { ThemeProvider } from '@openuidev/react-ui';
import { Loader2, Send, Sparkles } from 'lucide-react';
import { InfoCallout } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { useAuthStore } from '@/stores/auth-store';
import { splitEvents } from '@/modules/ai-assistant/ask-stream';
import {
  OPENUI_LAB_DEMO,
  OPENUI_LAB_DEMO_VERSION,
  openUiLabLibrary,
} from '@/pages/dev/openui-lab-library';
import { cleanetOpenUiTheme } from '@/pages/dev/openui-lab-theme';
import { stripOpenUiFences } from '@/pages/dev/openui-lab-utils';

const baseURL = import.meta.env.VITE_API_URL ?? '/api';
const ASK_TIMEOUT_MS = 120_000;

const STARTERS = [
  'Bugungi ish qanday ketayapti?',
  'So‘nggi hafta tushumi haqida ayt',
  'Qaysi xizmatlar ko‘proq?',
  'Kechikkan buyurtmalar bormi?',
  'Yangi mijoz qo‘shish formasini chiz',
];

/**
 * OpenUI sinov sahifasi — asosiy AI chatga tegmaydi.
 * Menyuda yo‘q: manzil `/dev/openui`.
 */
export function OpenUiLabPage() {
  const [question, setQuestion] = useState('');
  const [response, setResponse] = useState(OPENUI_LAB_DEMO);
  const [streaming, setStreaming] = useState(false);
  const [meta, setMeta] = useState<string | null>(
    'Tayyor namuna (AI chaqirilmagan)',
  );
  const [error, setError] = useState<string | null>(null);

  // HMR / eski javob state eski (ko'k chiziq) UI ni ushlab qolmasin.
  useEffect(() => {
    setResponse(OPENUI_LAB_DEMO);
    setMeta(`Tayyor namuna v${OPENUI_LAB_DEMO_VERSION} (AI chaqirilmagan)`);
    setError(null);
  }, []);

  async function ask(text: string) {
    const q = text.trim();
    if (!q || streaming) return;

    setStreaming(true);
    setError(null);
    setMeta(null);
    setResponse('');
    setQuestion('');

    const token = useAuthStore.getState().token;
    const ctrl = new AbortController();
    const timer = window.setTimeout(() => ctrl.abort(), ASK_TIMEOUT_MS);

    try {
      const res = await fetch(`${baseURL}/ai/openui-lab/ask/stream`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: JSON.stringify({ question: q }),
        signal: ctrl.signal,
      });

      if (!res.ok || !res.body) {
        throw new Error('Server javob bermadi');
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let buffer = '';
      let raw = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        const { events, rest } = splitEvents(buffer);
        buffer = rest;
        for (const ev of events) {
          if (ev.type === 'delta') {
            raw += ev.text;
            setResponse(raw);
          } else if (ev.type === 'reset') {
            raw = '';
            setResponse('');
          } else if (ev.type === 'result') {
            const data = ev.data as {
              openui?: string;
              model?: string;
              provider?: string;
              durationMs?: number;
              usage?: { inputTokens?: number; outputTokens?: number };
              costUsd?: number | null;
            };
            const finalText = data.openui ?? stripOpenUiFences(raw);
            setResponse(finalText);
            const parts = [
              data.provider,
              data.model,
              data.durationMs != null ? `${Math.round(data.durationMs / 1000)} s` : null,
              data.usage
                ? `${data.usage.inputTokens ?? 0}→${data.usage.outputTokens ?? 0} token`
                : null,
              data.costUsd != null ? `≈ $${Number(data.costUsd).toFixed(4)}` : null,
            ].filter(Boolean);
            setMeta(parts.join(' · '));
          } else if (ev.type === 'error') {
            const msg = Array.isArray(ev.message)
              ? ev.message.join(', ')
              : ev.message;
            throw new Error(msg || 'Xato');
          }
        }
      }
    } catch (err) {
      setError(
        err instanceof Error
          ? err.name === 'AbortError'
            ? 'Vaqt tugadi'
            : err.message
          : 'Xato',
      );
      setResponse((prev) => (prev.trim() ? prev : OPENUI_LAB_DEMO));
    } finally {
      window.clearTimeout(timer);
      setStreaming(false);
    }
  }

  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-5 p-4 sm:p-6">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">OpenUI sinovi</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          To‘liq kutubxona: grafik, jadval, forma, kartochka. Asosiy AI chat
          o‘zgarmagan.
        </p>
      </div>

      <InfoCallout tone="warning" title="Diqqat">
        Bu sinov. Raqamlar namunaviy. KPI — SnippetCardBlock (rasmiy
        kartochka). Menyuda yo‘q — <span className="font-medium">/dev/openui</span>
      </InfoCallout>

      <div className="flex flex-wrap gap-2">
        {STARTERS.map((s) => (
          <Button
            key={s}
            type="button"
            variant="outline"
            size="sm"
            disabled={streaming}
            onClick={() => ask(s)}
          >
            {s}
          </Button>
        ))}
        <Button
          type="button"
          variant="ghost"
          size="sm"
          disabled={streaming}
          onClick={() => {
            setResponse(OPENUI_LAB_DEMO);
            setMeta('Tayyor namuna (AI chaqirilmagan)');
            setError(null);
          }}
        >
          <Sparkles className="mr-1.5 h-3.5 w-3.5" />
          Namuna
        </Button>
      </div>

      {/*
        OpenUI light tema: kartochka foni qora 2–8% (elevated).
        Sahifa qorong‘u bo‘lsa bg-muted/30 da chegara KO‘RINMAYDI.
        Shuning uchun lab doim ochiq fonda — html.dark dan ajratilgan.
      */}
      <div
        className="cleanet-openui-lab rounded-xl border border-[#d5dede] p-4 sm:p-5 shadow-sm"
        style={{
          background: '#eef2f2',
          color: '#002a30',
          colorScheme: 'light',
        }}
      >
        {streaming && !response ? (
          <div className="flex items-center gap-2 text-sm text-[#002a30]/60">
            <Loader2 className="h-4 w-4 animate-spin" />
            Javob yozilmoqda…
          </div>
        ) : (
          <ThemeProvider
            mode="light"
            lightTheme={cleanetOpenUiTheme}
            cssSelector=".cleanet-openui-lab"
          >
            <Renderer
              response={stripOpenUiFences(response)}
              library={openUiLabLibrary}
              isStreaming={streaming}
            />
          </ThemeProvider>
        )}
      </div>

      {meta ? (
        <p className="text-xs text-muted-foreground">{meta}</p>
      ) : null}
      {error ? (
        <InfoCallout tone="warning">{error}</InfoCallout>
      ) : null}

      <div className="flex gap-2">
        <Textarea
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder="Savol yozing…"
          rows={2}
          disabled={streaming}
          className="min-h-[2.75rem] resize-none"
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              void ask(question);
            }
          }}
        />
        <Button
          type="button"
          disabled={streaming || !question.trim()}
          onClick={() => void ask(question)}
          className="shrink-0 self-end"
        >
          {streaming ? (
            <Loader2 className="h-4 w-4 animate-spin" />
          ) : (
            <Send className="h-4 w-4" />
          )}
        </Button>
      </div>
    </div>
  );
}
