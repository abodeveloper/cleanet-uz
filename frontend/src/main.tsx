import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import { QueryProvider } from '@/providers/QueryProvider';
import { ThemeProvider } from '@/providers/ThemeProvider';
import { LocaleProvider } from '@/providers/LocaleProvider';
import { initLocaleFromStorage } from '@/providers/html-lang';
import { PreferenceSync } from '@/providers/PreferenceSync';
import { Toaster } from '@/components/ui/sonner';
import { TooltipProvider } from '@/components/ui/tooltip';
import { initThemeFromStorage } from '@/lib/theme';
import './index.css';
import 'yet-another-react-lightbox/styles.css';
import App from './App.tsx';

initThemeFromStorage();
initLocaleFromStorage();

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
