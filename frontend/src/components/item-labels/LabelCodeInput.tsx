import { useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { AlertTriangle, Check, CheckCircle2, Loader2 } from 'lucide-react';
import { InfoCallout } from '@/components/common';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useTranslation } from '@/i18n';
import { getErrorMessage } from '@/lib/app-toast';
import type { LabelScanMethod } from '@/modules/item-labels';

/** Qo'l skaneri klaviaturadek yozadi, lekin harflar orasi millisekundlar. */
const SCANNER_KEY_GAP_MS = 40;

/**
 * Skaner ham, qo'lda yozish ham shu maydonga: skaner Enter bilan tugaydi, odam
 * tugmani bosadi yoki Enter. Usul tezlikdan aniqlanadi — u faqat izga yoziladi.
 * Xato bo'lsa qo'lda yozilgan kod qoladi (tuzatib qayta yuboradi), skanerda esa
 * maydon tozalanadi: keyingi skaner eski kodga qo'shilib ketmasin.
 */
export function LabelCodeInput({
  placeholder,
  disabled,
  autoFocus,
  onEmptyEnter,
  onSubmit,
}: {
  placeholder: string;
  disabled?: boolean;
  autoFocus?: boolean;
  /**
   * Bo'sh maydonda Enter: qabulda kartadagi «Ha, shu buyum» — USB skaner bilan
   * ishlayotgan odam qo'lini sichqonchaga cho'zmasin.
   */
  onEmptyEnter?: () => void;
  onSubmit: (
    code: string,
    method: LabelScanMethod,
  ) => void | Promise<{ shortId: string } | void>;
}) {
  const { t } = useTranslation();
  const [value, setValue] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ ok: boolean; text: string } | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const gaps = useRef<number[]>([]);
  const last = useRef(0);

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') return;
    const now = performance.now();
    if (last.current) gaps.current.push(now - last.current);
    last.current = now;
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const code = value.trim();
    if (!code) {
      if (!busy) onEmptyEnter?.();
      return;
    }
    if (busy) return;
    const list = gaps.current;
    const avg = list.reduce((a, b) => a + b, 0) / (list.length || 1);
    const method: LabelScanMethod =
      list.length > 2 && avg < SCANNER_KEY_GAP_MS ? 'scan' : 'manual';
    gaps.current = [];
    last.current = 0;
    if (method === 'scan') setValue('');
    setBusy(true);
    setResult(null);
    try {
      const done = await onSubmit(code, method);
      setValue('');
      if (done) {
        setResult({ ok: true, text: t('itemLabels.cameraLast', { code: done.shortId }) });
      }
    } catch (error) {
      // Kod tuzatish uchun qoladi, sababi maydon ostida.
      setResult({ ok: false, text: getErrorMessage(error) ?? t('itemLabels.cameraBad') });
    } finally {
      setBusy(false);
      input.current?.focus();
    }
  };

  return (
    <div className="space-y-2">
      <form onSubmit={submit} className="flex flex-col gap-2 sm:flex-row">
        <Input
          ref={input}
          value={value}
          onChange={(e) => {
            setValue(e.target.value);
            setResult(null);
          }}
          onKeyDown={onKeyDown}
          placeholder={placeholder}
          disabled={disabled}
          autoFocus={autoFocus}
          autoComplete="off"
          autoCapitalize="characters"
          enterKeyHint="done"
          className="min-w-0 sm:flex-1 font-mono uppercase placeholder:font-sans placeholder:normal-case"
        />
        <Button type="submit" className="h-11 w-full shrink-0 sm:w-auto" disabled={disabled || busy || !value.trim()}>
          {busy ? <Loader2 className="animate-spin" /> : <Check />}
          {busy ? t('itemLabels.checking') : t('itemLabels.confirmCode')}
        </Button>
      </form>
      {result ? (
        <InfoCallout
          size="sm"
          tone={result.ok ? 'primary' : 'warning'}
          icon={result.ok ? CheckCircle2 : AlertTriangle}
        >
          {result.text}
        </InfoCallout>
      ) : null}
    </div>
  );
}
