import { api } from '@/api';
import { toNumberValue } from '@/lib/number-format';
import type {
  CreateServiceFormData,
  UpdateServiceFormData,
} from '../schemas/service.schema';
import type { Service } from '../types/service.types';
import type { RateChangeOutcome } from '../../payroll/rate-changes';

/** Tahrir + xodim tarifi qachondan amal qilishi (`now` | `tomorrow` | sana). */
export type UpdateServiceInput = UpdateServiceFormData & {
  rateEffectiveFrom?: string;
};

/**
 * Joyida narxi faqat «ikkalasi» doirasida yuboriladi; bo'sh — `null`
 * (sex narxi bilan bir xil). Server ham shu qoidani tekshiradi.
 */
function onSitePricePayload(
  data: Pick<CreateServiceFormData, 'fulfillmentScope' | 'onSitePricePerUnit'>,
): number | null {
  if (data.fulfillmentScope !== 'both') return null;
  return toNumberValue(data.onSitePricePerUnit ?? '');
}

export const servicesApi = {
  getById: (id: string) =>
    api.get<Service>(`/services/${id}`).then((r) => r.data),

  create: (data: CreateServiceFormData) =>
    api
      .post<Service>('/services', {
        name: data.name,
        pricePerUnit: toNumberValue(data.pricePerUnit) ?? 0,
        onSitePricePerUnit: onSitePricePayload(data),
        unitType: data.unitType,
        fulfillmentScope: data.fulfillmentScope,
        washerRate: toNumberValue(data.washerRate ?? '') ?? 0,
        packagerRate: toNumberValue(data.packagerRate ?? '') ?? 0,
        onSiteWasherRate: toNumberValue(data.onSiteWasherRate ?? '') ?? 0,
        // Maydoni yo'q forma (eski ekran) tavsifni o'chirib yubormasin.
        description:
          data.description === undefined
            ? undefined
            : data.description.trim() || null,
      })
      .then((r) => r.data),

  update: (id: string, data: UpdateServiceInput) =>
    api
      .patch<Service & { rateChange?: RateChangeOutcome | null }>(`/services/${id}`, {
        name: data.name,
        pricePerUnit: toNumberValue(data.pricePerUnit) ?? 0,
        onSitePricePerUnit: onSitePricePayload(data),
        unitType: data.unitType,
        fulfillmentScope: data.fulfillmentScope,
        washerRate: toNumberValue(data.washerRate ?? '') ?? 0,
        packagerRate: toNumberValue(data.packagerRate ?? '') ?? 0,
        onSiteWasherRate: toNumberValue(data.onSiteWasherRate ?? '') ?? 0,
        // Maydoni yo'q forma (eski ekran) tavsifni o'chirib yubormasin.
        description:
          data.description === undefined
            ? undefined
            : data.description.trim() || null,
        isActive: data.isActive === 'true',
        // Xodim tarifi qachondan amal qiladi (`modules/payroll/rate-changes.ts`).
        ...(data.rateEffectiveFrom
          ? { rateEffectiveFrom: data.rateEffectiveFrom }
          : {}),
      })
      .then((r) => r.data),

  remove: (id: string) =>
    api.delete(`/services/${id}`).then((r) => r.data),
};
