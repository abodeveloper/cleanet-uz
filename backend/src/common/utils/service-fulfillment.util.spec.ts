import { BadRequestException } from '@nestjs/common';
import {
  OrderFulfillmentMode,
  ServiceFulfillmentScope,
} from '../enums';
import {
  assertServiceMatchesFulfillment,
  serviceMatchesFulfillment,
} from './service-fulfillment.util';

describe('serviceMatchesFulfillment', () => {
  it('both / bo‘sh — ikkala rejimga mos', () => {
    expect(
      serviceMatchesFulfillment(
        ServiceFulfillmentScope.BOTH,
        OrderFulfillmentMode.WORKSHOP,
      ),
    ).toBe(true);
    expect(
      serviceMatchesFulfillment(
        ServiceFulfillmentScope.BOTH,
        OrderFulfillmentMode.ON_SITE,
      ),
    ).toBe(true);
    expect(
      serviceMatchesFulfillment(undefined, OrderFulfillmentMode.ON_SITE),
    ).toBe(true);
  });

  it('faqat o‘z rejimiga mos', () => {
    expect(
      serviceMatchesFulfillment(
        ServiceFulfillmentScope.WORKSHOP,
        OrderFulfillmentMode.WORKSHOP,
      ),
    ).toBe(true);
    expect(
      serviceMatchesFulfillment(
        ServiceFulfillmentScope.WORKSHOP,
        OrderFulfillmentMode.ON_SITE,
      ),
    ).toBe(false);
    expect(
      serviceMatchesFulfillment(
        ServiceFulfillmentScope.ON_SITE,
        OrderFulfillmentMode.ON_SITE,
      ),
    ).toBe(true);
    expect(
      serviceMatchesFulfillment(
        ServiceFulfillmentScope.ON_SITE,
        OrderFulfillmentMode.WORKSHOP,
      ),
    ).toBe(false);
  });
});

describe('assertServiceMatchesFulfillment', () => {
  it('mos kelmasa BadRequest', () => {
    expect(() =>
      assertServiceMatchesFulfillment(
        ServiceFulfillmentScope.WORKSHOP,
        OrderFulfillmentMode.ON_SITE,
        'Gilam',
      ),
    ).toThrow(BadRequestException);
  });

  it('mos kelsa jim', () => {
    expect(() =>
      assertServiceMatchesFulfillment(
        ServiceFulfillmentScope.BOTH,
        OrderFulfillmentMode.ON_SITE,
      ),
    ).not.toThrow();
  });
});
