import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { TooltipProvider } from '@/components/ui/tooltip';
import { HintedLabel } from './HintedLabel';

const SRC = join(__dirname, '../..');

function render(label: string, hint?: string) {
  return renderToStaticMarkup(
    createElement(TooltipProvider, null, createElement(HintedLabel, { label, hint })),
  );
}

describe('HintedLabel', () => {
  it('«?» oxirgi so‘z bilan bitta bo‘linmas bo‘lakda', () => {
    const html = render('Bugun yakunlangan', 'Izoh');
    expect(html).toMatch(/^Bugun <span class="whitespace-nowrap">yakunlangan<button/);
  });

  it('izohsiz nom o‘zicha chiqadi', () => {
    expect(render('Naqd')).toBe('Naqd');
  });

  // Nom yonidagi kichik «?»/«i» qo'lda yozilsa, nom ikki qatorga tushganda
  // belgi yana kartaning chetiga ketadi (egasi, 2026-12-23).
  it('nom yonidagi izoh belgisi faqat HintedLabel orqali', () => {
    const allowed = new Set([
      'components/common/HintedLabel.tsx',
      // Tugma yonida — nom emas.
      'components/platform/PlatformSmsTab.tsx',
      // Bosilganda oyna ochadigan, ustun boshidagi alohida tugma.
      'components/order-requests/InboxBoardView.tsx',
    ]);
    const files = (readdirSync(SRC, { recursive: true }) as string[]).filter((f) => f.endsWith('.tsx'));
    const bad = files.filter(
      (f) =>
        !allowed.has(f) &&
        /<(HintTooltip|TooltipTrigger)\b[\s\S]{0,400}?<(Info|CircleHelp) className="size-3(\.5)?/.test(
          readFileSync(join(SRC, f), 'utf8'),
        ),
    );
    expect(bad).toEqual([]);
  });
});
