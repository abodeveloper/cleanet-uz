import { useEffect, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { ChevronLeft, ShieldCheck } from 'lucide-react';
import { cn } from '@/lib/utils';

/**
 * Yuz skaneri uchun TO'LIQ EKRAN qobiq — kirish sinovi va yuz kiritish
 * shuni ulashadi.
 *
 * Nega to'liq ekran: kamera — bu yerda yagona ish. Kirish kartasi ichiga
 * siqilganda doira kichrayar, qadamlar, matn va tugmalar ustma-ust taxlanib
 * qolardi; telefonda esa tugma ekrandan chiqib ketardi. Bank va to'lov
 * ilovalaridagi yuz tekshiruvi ham shunday: qorong'i fon, o'rtada katta
 * doira, tepada qisqa buyruq.
 *
 * `dark` sinfi ataylab: fon doim qorong'i (yuz yorug'roq ko'rinadi), ichidagi
 * tugma va matnlar esa qorong'i mavzu ranglarini oladi — yorug' mavzuda ham.
 * `document.body` ga portal: kirish kartasida `transform` animatsiyasi bor,
 * uning ichida `fixed` butun ekranni qoplamaydi.
 */
export function FaceScanScreen({
  title,
  onBack,
  backLabel,
  backDisabled,
  headerEnd,
  top,
  camera,
  children,
  footer,
  note,
}: {
  title: string;
  onBack: () => void;
  backLabel: string;
  backDisabled?: boolean;
  /** Sarlavha qatorining o'ng tomoni (masalan qolgan urinishlar). */
  headerEnd?: ReactNode;
  /** Kamera ustidagi qism (qadamlar). */
  top?: ReactNode;
  camera: ReactNode;
  /** Kamera ostidagi matn. */
  children?: ReactNode;
  footer: ReactNode;
  /** Eng pastdagi kichik izoh (masalan «kadrlar saqlanmaydi»). */
  note?: string;
}) {

  useEffect(() => {
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !backDisabled) onBack();
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener('keydown', onKey);
    };
  }, [onBack, backDisabled]);

  return createPortal(
    <div
      role="dialog"
      aria-modal
      aria-label={title}
      className="face-scan-screen dark fixed inset-0 z-50 flex flex-col overflow-y-auto bg-background text-foreground"
    >
      <div className="face-scan-glow pointer-events-none absolute inset-0" aria-hidden />

      <header className="relative flex h-14 shrink-0 items-center justify-between gap-3 px-3 pt-[env(safe-area-inset-top)] sm:h-16 sm:px-6">
        <button
          type="button"
          disabled={backDisabled}
          onClick={onBack}
          className={cn(
            'inline-flex h-10 items-center gap-1 rounded-full pr-3 pl-2 text-sm font-medium text-foreground/80 transition-colors',
            'hover:bg-white/10 hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
            'disabled:pointer-events-none disabled:opacity-40',
          )}
        >
          <ChevronLeft className="size-5" />
          {backLabel}
        </button>
        <div className="flex min-w-0 items-center gap-3">{headerEnd}</div>
      </header>

      <main className="relative flex flex-1 flex-col items-center justify-center gap-5 px-5 py-4 sm:gap-7">
        <h1 className="text-center text-sm font-medium tracking-wide text-foreground/60 uppercase">
          {title}
        </h1>
        {top}
        {camera}
        <div className="flex min-h-[4.5rem] w-full max-w-md flex-col items-center justify-start text-center">
          {children}
        </div>
      </main>

      <footer className="relative mx-auto w-full max-w-md shrink-0 space-y-3 px-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        {footer}
        {note && (
          <p className="flex items-center justify-center gap-1.5 text-center text-xs text-foreground/45">
            <ShieldCheck className="size-3.5 shrink-0" />
            {note}
          </p>
        )}
      </footer>
    </div>,
    document.body,
  );
}
