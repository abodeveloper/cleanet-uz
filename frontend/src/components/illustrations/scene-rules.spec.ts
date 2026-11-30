import { readFileSync } from 'fs';
import { join } from 'path';
import { describe, expect, it } from 'vitest';
import {
  promoSmsEmptyScene,
  customerScene,
  driverIdleScene,
  driverVanScene,
  EMPTY_DOMAINS,
  emptyDomainFor,
  emptySceneForDomain,
  isEvening,
  pauseScene,
  storageScene,
  washQueueScene,
} from './scene-rules';

describe('holat rasmlari — rasm haqiqatga mos', () => {
  it('«kun tugadi» faqat bugun ish qilgan haydovchiga', () => {
    const base = { dutyActive: true, dutyEnded: false, dayDone: true };
    expect(driverIdleScene({ ...base, doneToday: 3 })).toBe('dayDone');
    // Bugun hech narsa qilmagan: kun tugamagan, shunchaki ish yo'q.
    expect(driverIdleScene({ ...base, doneToday: 0 })).toBe('noWork');
    expect(driverIdleScene({ ...base, dayDone: false, doneToday: 3 })).toBe('noWork');
  });

  it('bo\'sh holat rasmi sahifa vazifasidan', () => {
    expect(emptyDomainFor('/orders')).toBe('orders');
    expect(emptyDomainFor('/ready-orders')).toBe('orders');
    expect(emptyDomainFor('/finance/expenses')).toBe('expenses');
    expect(emptyDomainFor('/finance/cashboxes/3')).toBe('cashbox');
    expect(emptyDomainFor('/debtors')).toBe('debts');
    expect(emptyDomainFor('/follow-ups/quality')).toBe('quality');
    expect(emptyDomainFor('/follow-ups/complaints')).toBe('complaints');
    expect(emptyDomainFor('/follow-ups/quality-results')).toBe('reports');
    expect(emptyDomainFor('/follow-ups/telephony')).toBe('calls');
    expect(emptyDomainFor('/attendance')).toBe('attendance');
    expect(emptyDomainFor('/platform/audit')).toBe('audit');
    expect(emptyDomainFor('/platform/payments')).toBe('companies');
    expect(emptyDomainFor('/finance/owner')).toBe('money');
    expect(emptyDomainFor('/finance/audit')).toBe('audit');
    expect(emptyDomainFor('/payroll/accounts')).toBe('payroll');
    expect(emptyDomainFor('/customers/12')).toBe('customers');
    expect(emptyDomainFor('/order-requests')).toBe('requests');
    expect(emptyDomainFor('/vehicles/report')).toBe('vehicles');
    expect(emptyDomainFor('/losses')).toBe('losses');
    expect(emptyDomainFor('/promo-sms/abc')).toBe('sms');
    // «/ordersx» — boshqa sahifa, prefiks so'z chegarasida.
    expect(emptyDomainFor('/ordersx')).toBe('general');
    expect(emptySceneForDomain('money')).toBe('moneyEmpty');
    // Har soha o'z rasmi bilan — ikki soha bitta rasmni ulashmasin.
    const scenes = EMPTY_DOMAINS.map(emptySceneForDomain);
    expect(new Set(scenes).size).toBe(scenes.length);
    expect(emptySceneForDomain('general')).toBe('empty');
  });

  it('mashinada gilam bo\'lsa bo\'sh mashina chizilmaydi', () => {
    expect(driverVanScene(1)).toBe('vanLoaded');
    expect(driverVanScene(0)).toBeNull();
  });

  it('ish kuni boshlanmagan / tugatilgan', () => {
    expect(driverIdleScene({ dutyActive: false, dutyEnded: false, dayDone: false, doneToday: 0 })).toBe('dutyStart');
    expect(driverIdleScene({ dutyActive: false, dutyEnded: true, dayDone: false, doneToday: 4 })).toBe('dayDone');
    // Tugatgan, lekin hech narsa qilmagan — qayta boshlash taklifi.
    expect(driverIdleScene({ dutyActive: false, dutyEnded: true, dayDone: false, doneToday: 0 })).toBe('dutyStart');
  });

  it('to\'xtash sababi rasmni tanlaydi', () => {
    expect(pauseScene('fuel')).toBe('pauseFuel');
    expect(pauseScene('lunch')).toBe('pauseLunch');
    expect(pauseScene('repair')).toBe('pauseRepair');
    expect(pauseScene('nimadir')).toBe('pauseOther');
    expect(pauseScene(null)).toBe('pauseOther');
  });

  it('yuvish navbati: bugun yuvilmagan bo\'lsa toza gilam chizilmaydi', () => {
    expect(washQueueScene(5)).toBe('washDone');
    expect(washQueueScene(0)).toBe('washIdle');
    expect(washQueueScene(undefined)).toBe('washIdle');
  });

  it('ombor: bo\'sh omborga to\'la javon chizilmaydi', () => {
    expect(storageScene('pending_storage', 14)).toBe('storageFull');
    expect(storageScene('pending_storage', 0)).toBe('storageEmpty');
    expect(storageScene('in_storage', 14)).toBe('storageEmpty');
  });

  it('mijoz: har bosqichning o\'z sahnasi, joyida yuvishda sex rasmi yo\'q', () => {
    const w = (status: string) => customerScene({ status, fulfillmentMode: 'workshop' });
    expect(w('pending')).toBe('customerReceived');
    expect(w('in_transit')).toBe('customerOnWay');
    expect(w('pending_intake')).toBe('customerWashing');
    expect(w('washing')).toBe('customerWashing');
    expect(w('packaged')).toBe('customerReady');
    expect(w('in_storage')).toBe('customerReady');
    expect(w('out_for_delivery')).toBe('customerOnWay');
    expect(w('completed')).toBe('customerDone');
    expect(w('cancelled')).toBeNull();
    expect(customerScene({ status: 'washing', fulfillmentMode: 'on_site' })).toBeNull();
    expect(customerScene({ status: 'completed', fulfillmentMode: 'on_site' })).toBe('customerDone');
  });

  it('oy faqat kechqurun (Toshkent soati)', () => {
    expect(isEvening(new Date('2026-11-19T15:00:00Z'))).toBe(true); // 20:00
    expect(isEvening(new Date('2026-11-19T07:00:00Z'))).toBe(false); // 12:00
  });

  it('mijoz bosqichlari bot bosqichi bilan bir xil', () => {
    // «Yuvilmoqda» qadamining holatlari backend `customerStages` da.
    const src = readFileSync(
      join(__dirname, '../../../../backend/src/modules/customer-app/customer-app-view.ts'),
      'utf8',
    );
    const block = src.slice(src.indexOf("L('Yuvilmoqda'"), src.indexOf("L('Tayyor'"));
    for (const s of ['PENDING_INTAKE', 'QUEUED', 'WASHING', 'WASHED', 'PACKAGING']) {
      expect(block).toContain(`S.${s}`);
    }
  });

  it('SMS xabarnoma: rasm nima yetishmayotganidan', () => {
    expect(promoSmsEmptyScene({ texts: 0, approved: 0, consented: 5 })).toBe('smsNoText');
    expect(promoSmsEmptyScene({ texts: 2, approved: 0, consented: 5 })).toBe('smsModeration');
    expect(promoSmsEmptyScene({ texts: 2, approved: 1, consented: 0 })).toBe('smsNoConsent');
    expect(promoSmsEmptyScene({ texts: 2, approved: 1, consented: 9 })).toBe('smsNoCampaigns');
  });
});
