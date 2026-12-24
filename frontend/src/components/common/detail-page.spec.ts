import { readFileSync } from 'fs';
import { join } from 'path';
import { describe, expect, it } from 'vitest';

/**
 * Tafsilot sahifalari BITTA andozada (`DetailPage.tsx`): «← Ro'yxat nomi»
 * sarlavha ustida (`BackButton`), amallar o'ngda. Ilgari «Orqaga» beshta sahifada besh xil joyda
 * turardi (o'ngdagi tugma, sarlavha yonidagi kvadrat, rangsiz tugma).
 * Buyurtma sahifasi sarlavhani o'zi chizadi, lekin qismlar o'sha (`BackButton`, `TitleRow`).
 */
const SRC = join(__dirname, '../..');
const DETAIL_PAGES = [
  'pages/announcements/AnnouncementViewPage.tsx',
  'pages/announcements/AnnouncementFormPage.tsx',
  'pages/articles/ArticleFormPage.tsx',
  'pages/LossCaseDetailPage.tsx',
  'components/incentives/IncentiveRuleDetail.tsx',
  'pages/finance/CashboxDetailPage.tsx',
  'pages/vehicles/VehicleDetailPage.tsx',
  'pages/UserDetailPage.tsx',
  'pages/CustomerDetailPage.tsx',
  'pages/CompanyDetailPage.tsx',
  'pages/ItemDetailPage.tsx',
  'pages/WashLinePage.tsx',
];

it("«Orqaga» ikonkasi faqat BackButton da — qo'lda yozilgan havola qaytmasin", () => {
  for (const file of ['components/common/DetailPage.tsx', 'pages/OrderDetailPage.tsx', 'pages/finance/CashboxDetailPage.tsx', 'pages/CreateOrderPage.tsx']) {
    const src = readFileSync(join(SRC, file), 'utf8');
    expect(src).not.toContain('ArrowLeft');
    expect(src).toMatch(/BackButton|back=\{/);
  }
});

describe('tafsilot sahifasi andozasi', () => {
  it.each(DETAIL_PAGES)('%s — tepasi DetailHeader', (file) => {
    const src = readFileSync(join(SRC, file), 'utf8');
    expect(src).toContain('<DetailHeader');
    // Sarlavha qatoridagi «Orqaga» tugmasi qaytmasin (yo'q-topilmadi holati bundan mustasno).
    expect(src).not.toMatch(/<PageHeader[\s\S]{0,4000}?common\.actions\.back[\s\S]{0,200}?\/>/);
  });
});
