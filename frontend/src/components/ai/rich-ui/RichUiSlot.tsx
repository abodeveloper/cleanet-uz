import { Component, lazy, Suspense, useEffect, useMemo, type ReactNode } from 'react';
import { useTranslation } from '@/i18n';
import { cn } from '@/lib/utils';
import { richUiOutline } from '@/modules/ai-assistant/rich-ui-outline';
import { loadRichUi } from './load-rich-ui';
import { RichUiSkeleton } from './RichUiSkeleton';

const RichUiView = lazy(loadRichUi);

function RichUiFailed({ onReady }: { onReady?: () => void }) {
  const { t } = useTranslation();
  // Blok chizilmasa ham javobning qolgani ochilsin.
  useEffect(() => onReady?.(), [onReady]);
  return (
    <p className="rounded-lg border border-border/70 px-3 py-2 text-[13px] text-muted-foreground">
      {t('assistant.richUiFailed')}
    </p>
  );
}

/**
 * Blokdagi xato (kutubxona yuklanmadi, chizishda yiqildi) shu joyda qoladi:
 * panel har sahifada turadi va bitta grafik uchun butun ilova oq bo'lib qolardi.
 */
class RichUiBoundary extends Component<
  { onReady?: () => void; children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    return this.state.failed ? (
      <RichUiFailed onReady={this.props.onReady} />
    ) : (
      this.props.children
    );
  }
}

type Props = {
  /** Tekshirilgan blok; hali kelmagan bo'lsa bo'sh. */
  ui?: string;
  /** Kutilayotgan blokning yozilgan qismi — faqat shakli uchun. */
  pendingSource?: string;
  /** Hozir kelgan javob — blok yumshoq paydo bo'ladi. */
  fresh?: boolean;
  onAsk?: (text: string) => void;
  onNavigate?: () => void;
  /** Blok chizildi — keyingi matn ochilishi mumkin. */
  onReady?: () => void;
};

/**
 * Javobdagi vizual blokning JOYI: avval shakli (`RichUiSkeleton`), keyin
 * o'sha joyda bloklarning o'zi. Kutish ham, kutubxona yuklanishi ham bitta
 * ko'rinishda — ilgari ikki xil kulrang to'rtburchak almashardi.
 */
export function RichUiSlot({ ui, pendingSource, fresh, onAsk, onNavigate, onReady }: Props) {
  const source = ui ?? pendingSource ?? '';
  const parts = useMemo(() => richUiOutline(source), [source]);
  const skeleton = <RichUiSkeleton parts={parts} />;
  if (!ui) return skeleton;
  return (
    <RichUiBoundary onReady={onReady}>
      <Suspense fallback={skeleton}>
        <div className={cn(fresh && 'assistant-fade')}>
          <RichUiView ui={ui} onAsk={onAsk} onNavigate={onNavigate} onReady={onReady} />
        </div>
      </Suspense>
    </RichUiBoundary>
  );
}
