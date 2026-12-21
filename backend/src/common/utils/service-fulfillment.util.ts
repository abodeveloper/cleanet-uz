import { BadRequestException } from '@nestjs/common';
import {
  OrderFulfillmentMode,
  ServiceFulfillmentScope,
} from '../enums';

/** Xizmat berilgan bajarish turiga mos keladimi. */
export function serviceMatchesFulfillment(
  scope: ServiceFulfillmentScope | null | undefined,
  mode: OrderFulfillmentMode,
): boolean {
  if (!scope || scope === ServiceFulfillmentScope.BOTH) return true;
  if (scope === ServiceFulfillmentScope.WORKSHOP) {
    return mode === OrderFulfillmentMode.WORKSHOP;
  }
  if (scope === ServiceFulfillmentScope.ON_SITE) {
    return mode === OrderFulfillmentMode.ON_SITE;
  }
  return true;
}

/** Buyum qo‘shishda mos kelmasa ochiq xato. */
export function assertServiceMatchesFulfillment(
  scope: ServiceFulfillmentScope | null | undefined,
  mode: OrderFulfillmentMode,
  serviceName?: string,
): void {
  if (serviceMatchesFulfillment(scope, mode)) return;
  const where =
    mode === OrderFulfillmentMode.ON_SITE ? 'joyida yuvish' : 'olib ketib yuvish';
  const name = serviceName ? `«${serviceName}»` : 'Bu xizmat';
  throw new BadRequestException(
    `${name} ${where} buyurtmasiga qo‘shib bo‘lmaydi`,
  );
}
