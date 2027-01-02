import { describe, expect, it } from 'vitest';
import type { CompanyClickSettings } from '@/modules/company-click';
import type { CompanyRahmatSettings } from '@/modules/company-click/rahmat';
import { onlinePayOverview } from './online-pay-state';

const click = (o: Partial<CompanyClickSettings> = {}): CompanyClickSettings => ({
  enabled: false,
  merchantId: null,
  serviceId: null,
  merchantUserId: null,
  hasSecretKey: false,
  configured: false,
  ready: false,
  webhookUrl: null,
  ...o,
});
const rahmat = (o: Partial<CompanyRahmatSettings> = {}): CompanyRahmatSettings => ({
  available: true,
  enabled: false,
  applicationId: null,
  storeId: null,
  hasSecretKey: false,
  mxik: null,
  packageCode: null,
  vatPercent: 0,
  configured: false,
  ready: false,
  replacesClick: false,
  ...o,
});
const on = { enabled: true, configured: true, ready: true, hasSecretKey: true };
const states = (r: ReturnType<typeof onlinePayOverview>) => r.rows.map((x) => `${x.id}:${x.state}:${x.action}`);

describe('onlinePayOverview', () => {
  it('hech narsa ulanmagan', () => {
    const r = onlinePayOverview(click(), rahmat());
    expect(r.active).toBeNull();
    expect(states(r)).toEqual(['click:clickAbout:connect', 'rahmat:rahmatAbout:connect']);
  });
  it('Cleanet ochmagan Rahmat ko‘rinmaydi', () => {
    expect(states(onlinePayOverview(click(on), rahmat({ available: false })))).toEqual([
      'click:stateWorking:configure',
    ]);
  });
  it('ikkalasi yoqilgan — Rahmat ishlaydi, Click zaxirada', () => {
    const r = onlinePayOverview(click(on), rahmat(on));
    expect(r.active).toBe('rahmat');
    expect(states(r)).toEqual(['click:stateStandby:configure', 'rahmat:stateWorking:configure']);
  });
  it('sozlangan-u o‘chirilgan, chala va ishlamayotgan holatlar ajraladi', () => {
    expect(
      states(
        onlinePayOverview(
          click({ configured: true, hasSecretKey: true }),
          rahmat({ enabled: true, configured: true }),
        ),
      ),
    ).toEqual(['click:stateOff:configure', 'rahmat:stateUnreachable:configure']);
    expect(states(onlinePayOverview(click({ merchantId: '1' }), rahmat({ storeId: '6' })))).toEqual([
      'click:stateUnfinished:continue',
      'rahmat:stateUnfinished:continue',
    ]);
  });
});
