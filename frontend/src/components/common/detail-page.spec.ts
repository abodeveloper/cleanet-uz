import { readFileSync } from 'fs';
import { join } from 'path';
import { describe, expect, it } from 'vitest';

/**
 * Tafsilot sahifalari BITTA andozada (`DetailPage.tsx`): «← Ro'yxat» sarlavha
 * ustida, amallar o'ngda. Ilgari «Orqaga» beshta sahifada besh xil joyda
 * turardi (o'ngdagi tugma, sarlavha yonidagi kvadrat, rangsiz tugma).
 * Buyurtma sahifasi — andozaning namunasi (havola o'sha uslubda, o'zi yozilgan).
 */
const SRC = join(__dirname, '../..');
const DETAIL_PAGES = [
  'pages/announcements/AnnouncementViewPage.tsx',
  'pages/announcements/AnnouncementFormPage.tsx',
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

describe('tafsilot sahifasi andozasi', () => {
  it.each(DETAIL_PAGES)('%s — tepasi DetailHeader', (file) => {
    const src = readFileSync(join(SRC, file), 'utf8');
    expect(src).toContain('<DetailHeader');
    // Sarlavha qatoridagi «Orqaga» tugmasi qaytmasin (yo'q-topilmadi holati bundan mustasno).
    expect(src).not.toMatch(/<PageHeader[\s\S]{0,4000}?common\.actions\.back[\s\S]{0,200}?\/>/);
  });
});
