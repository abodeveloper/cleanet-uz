import { describe, expect, it } from 'vitest';
import {
  canAccessRoute,
  getMobileTabs,
  getNavItems,
  isNavGroup,
  isNavItemActive,
  type AllowedActions,
  type NavSectionKey,
} from './role-access';
import type { UserRole } from '@/stores/auth-store';

const FLAGS = { orderRequests: true, insights: true, workshopLines: [], vehicles: true };
const menu = (role: UserRole, actions?: AllowedActions, flags = {}) =>
  getNavItems(role, undefined, actions, { ...FLAGS, ...flags });
/** Bo'limdagi bandlar: guruh — nomi, oddiy band — manzili. */
const section = (role: UserRole, key: NavSectionKey, actions?: AllowedActions, flags = {}) =>
  menu(role, actions, flags)
    .filter((e) => e.section === key)
    .map((e) => (isNavGroup(e) ? e.labelKey : e.to));
const tabs = (role: UserRole, flags = {}) =>
  getMobileTabs(menu(role, undefined, flags), role, 3).map((i) => i.to);

const OWNER: AllowedActions = ['promotions_manage', 'promo_sms_send'];

/** Menyu ish / marketing / hisobot bo'yicha (rahbar bilan kelishilgan, 2026-12-23). */
describe('mijozlar bilan ish — menyudagi joyi', () => {
  it('kundalik ishda reklama, SMS va hisobot yo‘q', () => {
    expect(section('company_admin', 'daily', OWNER)).toEqual([
      '/orders',
      '/order-requests',
      '/customers',
      '/follow-ups/quality',
      'nav.operations',
      'nav.operationsLogistics',
    ]);
  });

  it('«Marketing» — rahbarda hammasi, menejer va operatorda ruxsat borlari', () => {
    expect(section('company_admin', 'marketing', OWNER)).toEqual([
      '/reports/marketing',
      'nav.promoGroup',
      '/announcements',
      '/articles',
      'nav.sms',
    ]);
    expect(section('manager', 'marketing', [])).toEqual(['/reports/marketing']);
    expect(section('manager', 'marketing', OWNER)).toEqual([
      '/reports/marketing',
      'nav.promoGroup',
      '/promo-sms',
    ]);
    expect(section('operator', 'marketing', [])).toEqual([]);
    expect(section('operator', 'marketing', ['promotions_manage'])).toEqual(['nav.promoGroup']);
  });

  it('operator — ishi oldinda va guruhsiz, o‘z hisobi oxirida', () => {
    expect(section('operator', 'daily').slice(0, 5)).toEqual([
      '/order-requests',
      '/follow-ups/quality',
      '/orders',
      '/ready-orders',
      '/customers',
    ]);
    expect(section('operator', 'personal')).toEqual(['/my-account', '/my-work', '/rules']);
    const all = menu('operator').flatMap((e) => (isNavGroup(e) ? e.children : [e]));
    expect(all.filter((i) => i.to === '/ready-orders')).toHaveLength(1);
  });

  it('«Telefoniya» faqat ulanganda', () => {
    expect(section('operator', 'daily')).not.toContain('/follow-ups/telephony');
    expect(section('operator', 'daily', [], { telephony: true })).toContain('/follow-ups/telephony');
  });

  it('telefon panelida ish sahifalari; band yuklanmasa ham uchtadan kam emas', () => {
    expect(tabs('operator')).toEqual(['/', '/order-requests', '/orders']);
    expect(tabs('manager')).toEqual(['/', '/insights', '/orders']);
    expect(tabs('cashier')).toEqual(['/', '/cash-handover', '/orders']);
    expect(tabs('company_admin')).toEqual(['/', '/insights', '/orders']);
    expect(new Set(tabs('operator', { orderRequests: false })).size).toBe(3);
  });

  it('baholar hisoboti — rahbar va menejerga, operatorga emas', () => {
    expect(canAccessRoute('company_admin', '/reports/ratings')).toBe(true);
    expect(canAccessRoute('manager', '/reports/ratings')).toBe(true);
    expect(canAccessRoute('operator', '/reports/ratings')).toBe(false);
    expect(canAccessRoute('operator', '/follow-ups/quality-history')).toBe(true);
  });

  it('«Baho va shikoyatlar» o‘zining uch bo‘limida ham yonadi', () => {
    const item = menu('operator').find((e) => !isNavGroup(e) && e.to === '/follow-ups/quality');
    if (!item || isNavGroup(item)) throw new Error('band yo‘q');
    for (const path of ['/follow-ups/quality', '/follow-ups/complaints', '/follow-ups/quality-history']) {
      expect(isNavItemActive(item.to, path, item.excludeActivePaths, item.alsoActivePaths)).toBe(true);
    }
  });
});
