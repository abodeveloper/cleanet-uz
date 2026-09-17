import { api } from '@/api';
import { toNumberValue } from '@/lib/number-format';
import type {
  CreateServiceFormData,
  UpdateServiceFormData,
} from '../schemas/service.schema';
import type { Service } from '../types/service.types';

export const servicesApi = {
  getById: (id: string) =>
    api.get<Service>(`/services/${id}`).then((r) => r.data),

  create: (data: CreateServiceFormData) =>
    api
      .post<Service>('/services', {
        name: data.name,
        pricePerUnit: toNumberValue(data.pricePerUnit) ?? 0,
        unitType: data.unitType,
        fulfillmentScope: data.fulfillmentScope,
        washerRate: toNumberValue(data.washerRate ?? '') ?? 0,
        packagerRate: toNumberValue(data.packagerRate ?? '') ?? 0,
        onSiteWasherRate: toNumberValue(data.onSiteWasherRate ?? '') ?? 0,
      })
      .then((r) => r.data),

  update: (id: string, data: UpdateServiceFormData) =>
    api
      .patch<Service>(`/services/${id}`, {
        name: data.name,
        pricePerUnit: toNumberValue(data.pricePerUnit) ?? 0,
        unitType: data.unitType,
        fulfillmentScope: data.fulfillmentScope,
        washerRate: toNumberValue(data.washerRate ?? '') ?? 0,
        packagerRate: toNumberValue(data.packagerRate ?? '') ?? 0,
        onSiteWasherRate: toNumberValue(data.onSiteWasherRate ?? '') ?? 0,
        isActive: data.isActive === 'true',
      })
      .then((r) => r.data),

  remove: (id: string) =>
    api.delete(`/services/${id}`).then((r) => r.data),
};
