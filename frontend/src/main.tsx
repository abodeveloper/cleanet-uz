import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { QueryProvider } from '@/providers/QueryProvider';
import { ThemeProvider } from '@/providers/ThemeProvider';
import { LocaleProvider } from '@/providers/LocaleProvider';
import { initLocaleFromStorage } from '@/providers/html-lang';
import { initLocale } from '@/stores/locale-store';
import { PreferenceSync } from '@/providers/PreferenceSync';
import { Toaster } from '@/components/ui/sonner';
import { TooltipProvider } from '@/components/ui/tooltip';
import { initThemeFromStorage } from '@/lib/theme';
import './index.css';
import 'yet-another-react-lightbox/styles.css';
import App, { preloadFirstPage } from './App.tsx';

initThemeFromStorage();
initLocaleFromStorage();

function render() {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <LocaleProvider>
        <ThemeProvider>
          <QueryProvider>
            <TooltipProvider delayDuration={300}>
              <BrowserRouter>
                <PreferenceSync />
                <App />
                <Toaster />
              </BrowserRouter>
            </TooltipProvider>
          </QueryProvider>
        </ThemeProvider>
      </LocaleProvider>
    </StrictMode>,
  );
}

/**
 * Til va ochilayotgan sahifa birga kutiladi. Tilsiz chizib bo'lmaydi (`t()`
 * sinxron) — kelmasa ochilish ekrani sababini aytadi. Sahifa kelmasa chiziladi:
 * xatoni va tugmani `lazyPage` o'zi ko'rsatadi.
 */
async function start() {
  const page = preloadFirstPage().catch(() => undefined);
  try {
    await initLocale();
  } catch {
    window.dispatchEvent(new Event('cleanet:start-failed'));
    return;
  }
  await page;
  render();
}

void start();
