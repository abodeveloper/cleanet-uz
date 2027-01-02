import { afterEach, describe, expect, it } from 'vitest';
import { onlinePayText, setOnlinePayProvider } from './online-pay-name';

afterEach(() => setOnlinePayProvider(null));

describe('onlinePayText', () => {
  it('Click korxonasida matn o‘zgarmaydi', () => {
    setOnlinePayProvider('click');
    expect(onlinePayText('payment.clickOnline.created', 'Click havolasi tayyor')).toBe('Click havolasi tayyor');
  });
  it('Rahmat korxonasida onlayn to‘lov matnlari Rahmat deydi', () => {
    setOnlinePayProvider('rahmat');
    expect(onlinePayText('payment.clickOnline.created', 'Click havolasi tayyor')).toBe('Rahmat havolasi tayyor');
    expect(onlinePayText('tasks.driver.advanceChannelClick', 'Click')).toBe('Rahmat');
  });
  it('obuna, sozlama va kassadagi «Click» — boshqa hisob, tegilmaydi', () => {
    setOnlinePayProvider('rahmat');
    for (const key of ['subscription.methods.click', 'settings.companyClick.keysTitle', 'cashboxes.place.click', 'payment.click']) {
      expect(onlinePayText(key, 'Click')).toBe('Click');
    }
  });
});
