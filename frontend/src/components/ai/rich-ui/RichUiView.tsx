import './silence-devtools';
import '@openuidev/react-ui/styles/index.css';
import './typography.css';
import { memo, useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from '@/i18n';
import { localizeOpenUiText } from './localize-text';
import { useNavigate } from 'react-router-dom';
import { Renderer } from '@openuidev/react-lang';
import { ThemeProvider } from '@openuidev/react-ui';
import { richUiLibrary } from './catalog';
import { cleanetDarkTheme, cleanetLightTheme } from './theme';

/** Ilova qorong'i rejimdami — `html.dark` sinfini kuzatadi. */
function useDarkMode(): boolean {
  const read = () =>
    typeof document !== 'undefined' && document.documentElement.classList.contains('dark');
  const [dark, setDark] = useState(read);
  useEffect(() => {
    const obs = new MutationObserver(() => setDark(read()));
    obs.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    return () => obs.disconnect();
  }, []);
  return dark;
}

type ActionEvent = {
  type?: string;
  humanFriendlyMessage?: string;
  params?: { url?: string; message?: string } & Record<string, unknown>;
  formState?: Record<string, unknown>;
};

/** Forma qiymatlari — savolga qo'shiladigan qisqa matn. */
function formSummary(state: Record<string, unknown> | undefined): string {
  if (!state) return '';
  const parts: string[] = [];
  for (const form of Object.values(state)) {
    if (!form || typeof form !== 'object') continue;
    for (const [name, field] of Object.entries(form as Record<string, unknown>)) {
      const v = (field as { value?: unknown })?.value ?? field;
      if (v == null || v === '' || (Array.isArray(v) && !v.length)) continue;
      parts.push(`${name}: ${Array.isArray(v) ? v.join(', ') : typeof v === 'object' ? JSON.stringify(v) : String(v)}`);
    }
  }
  return parts.join('; ');
}

/**
 * Server tekshirgan OpenUI Lang blokini OpenUI'ning O'Z komponentlari bilan
 * chizadi (`@openuidev/react-ui`). Alohida fayl — `lazy` bilan yuklanadi.
 * Tugma amallari: `@ToAssistant` — chatga savol (forma bo'lsa qiymatlari
 * bilan), `@OpenUrl` — tizim ichidagi sahifa.
 *
 * `memo`: ostidagi matn har kadrda o'sadi — grafik u bilan qayta chizilmasin.
 */
export default memo(function RichUiView({
  ui,
  onAsk,
  onNavigate,
  onReady,
}: {
  ui: string;
  onAsk?: (text: string) => void;
  onNavigate?: () => void;
  /** Blok o'z o'lchamini olib bo'ldi. */
  onReady?: () => void;
}) {
  const dark = useDarkMode();
  const navigate = useNavigate();
  const { t, locale } = useTranslation();
  const boxRef = useRef<HTMLDivElement>(null);
  // Kutubxonaga qotirilgan inglizcha matn va nuqtali foiz — tilga moslanadi.
  useEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    const opts = { selectDate: t('assistant.richUiSelectDate'), decimalComma: locale !== 'en' };
    const fix = () => {
      const walker = document.createTreeWalker(box, NodeFilter.SHOW_TEXT);
      for (let n = walker.nextNode(); n; n = walker.nextNode()) {
        const v = n.nodeValue ?? '';
        const next = localizeOpenUiText(v, opts);
        if (next !== v) n.nodeValue = next;
      }
    };
    fix();
    const obs = new MutationObserver(fix);
    obs.observe(box, { subtree: true, childList: true, characterData: true });
    return () => obs.disconnect();
  }, [t, locale]);
  // Grafiklar enini o'lchab, ikkinchi kadrda chiziladi — shundan keyin tayyor.
  useEffect(() => {
    if (!onReady) return;
    let frame = requestAnimationFrame(() => {
      frame = requestAnimationFrame(() => onReady());
    });
    return () => cancelAnimationFrame(frame);
  }, [onReady]);
  const onAction = useCallback(
    (e: ActionEvent) => {
      const url = e.params?.url;
      if (typeof url === 'string') {
        if (url.startsWith('/') && !url.startsWith('//')) {
          onNavigate?.();
          navigate(url);
        }
        return;
      }
      const message = (e.params?.message ?? e.humanFriendlyMessage ?? '').toString().trim();
      const form = formSummary(e.formState);
      const text = [message, form].filter(Boolean).join(' — ');
      if (text) onAsk?.(text);
    },
    [navigate, onAsk, onNavigate],
  );
  return (
    <div ref={boxRef} className="cleanet-rich-ui min-w-0">
      <ThemeProvider
        mode={dark ? 'dark' : 'light'}
        lightTheme={cleanetLightTheme}
        darkTheme={cleanetDarkTheme}
        cssSelector=".cleanet-rich-ui"
      >
        <div className="cleanet-rich-ui-type">
          <Renderer
            response={ui}
            library={richUiLibrary}
            onAction={onAction as never}
          />
        </div>
      </ThemeProvider>
    </div>
  );
});
