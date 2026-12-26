import type { FormPinSource } from '../pin-source';
import { api } from '@/api';
import type {
  CreateCustomerFormData,
  UpdateCustomerFormData,
} from '../schemas/customer.schema';
import type { Customer, CustomerPerks, Debtor, DebtorsSummary, CustomerStageCounts } from '../types/customer.types';
import type { PaginatedResponse } from '@/api/types';
import type { CustomerMapResponse } from '../utils/customer-map';

export type CustomerSavedAddress = {
  id: string;
  label: 'home' | 'work' | 'other';
  name: string | null;
  address: string;
  location: { lat: number; lng: number } | null;
  /** Nuqta aniqmi (mijoz, haydovchi) yoki taxminiy (xodim xaritada qo'ygan). */
  exact: boolean;
  /** Asosiy — haydovchi odatda shu yerga boradi. */
  main: boolean;
  entrance: string | null;
  floor: string | null;
  apartment: string | null;
  landmark: string | null;
  full: string;
};

export type CustomerAddressInput = Pick<
  CustomerSavedAddress,
  'label' | 'name' | 'address' | 'entrance' | 'floor' | 'apartment' | 'landmark'
> & {
  lat: number | null;
  lng: number | null;
  pinSource: 'search' | 'map' | 'office' | null;
};

/** Ulangan hisoblar — mijoz ilovasidagi «Ulangan hisoblarim» bilan bir manba. */
export type CustomerLinks = {
  telegram: { username: string | null } | null;
  instagram: string[];
  /** Brauzerdagi ilovaga oxirgi kirish. */
  appSeenAt: string | null;
};

function serializeCustomerPayload(
  data: CreateCustomerFormData | UpdateCustomerFormData,
) {
  return {
    fullName: data.fullName,
    phoneNumber: data.phoneNumber,
    phoneNumber2: data.phoneNumber2?.trim() || null,
    address: data.address?.trim() || undefined,
    addressDetails: data.addressDetails?.trim() || undefined,
    locationLat: data.locationLat,
    locationLng: data.locationLng,
    locationSource: data.locationLat != null ? data.locationSource : undefined,
    segment: data.segment || null,
    source: data.source,
    sourceNote: data.sourceNote?.trim() || undefined,
  };
}

/** Takror karta bo'lishi mumkin bo'lgan odam (`GET /customers/:id/duplicates`). */
export interface CustomerDuplicate {
  id: string;
  fullName: string | null;
  phoneNumber: string;
  ordersCount: number;
  reason: 'phone' | 'instagram';
}

export const customersApi = {
  checkPhone: (phoneNumber: string, excludeId?: string) =>
    api
      .get<{
        available: boolean;
        inactive?: boolean;
        customer?: {
          id: string;
          fullName: string;
          phoneNumber: string;
          phoneNumber2: string | null;
          address: string | null;
          addressDetails: string | null;
          locationLat: string | null;
          locationLng: string | null;
          locationSource?: string | null;
          segment: string | null;
          source: string;
          sourceNote: string | null;
          isActive?: boolean;
          isBlacklisted?: boolean;
          /** Javobsiz qo'ng'iroqdan saqlangan — ism o'rnida raqam. */
          nameUnknown?: boolean;
          smsOptOut?: boolean;
          promoSmsConsentAt?: string | null;
        };
        /** Hali tugallanmagan buyurtmalari, yangisi birinchi (ko'pi bilan 3 ta). */
        openOrders?: {
          id: string;
          orderNumber: number;
          status: string;
          itemCount: number;
          expectedItems?: { name: string; kind?: string | null; count: number }[] | null;
        }[];
        /** Bonusi, sovg'asi va qarzi — operator aytib bera olsin. */
        perks?: CustomerPerks;
      }>('/customers/check-phone', { params: { phoneNumber, excludeId } })
      .then((r) => r.data),

  stageCounts: (params?: Record<string, unknown>) =>
    api
      .get<CustomerStageCounts>('/customers/stage-counts', { params })
      .then((r) => r.data),

  getById: (id: string) =>
    api.get<Customer>(`/customers/${id}`).then((r) => r.data),

  /** Takror karta bo'lishi mumkin bo'lganlar (raqam yoki Instagram mos). */
  getDuplicates: (id: string) =>
    api.get<CustomerDuplicate[]>(`/customers/${id}/duplicates`).then((r) => r.data),

  /** `otherId` kartasini shu kartaga qo'shish (faqat rahbar). */
  merge: (id: string, otherId: string) =>
    api.post<Customer>(`/customers/${id}/merge`, { otherId }).then((r) => r.data),

  /** Mijozning Kabinetda saqlagan manzillari (Uy, Ishxona …). */
  savedAddresses: (id: string) =>
    api.get<CustomerSavedAddress[]>(`/customers/${id}/addresses`).then((r) => r.data),

  links: (id: string) =>
    api.get<CustomerLinks>(`/customers/${id}/links`).then((r) => r.data),

  saveAddress: (id: string, input: CustomerAddressInput, addressId?: string) =>
    (addressId
      ? api.put<CustomerSavedAddress>(`/customers/${id}/addresses/${addressId}`, input)
      : api.post<CustomerSavedAddress>(`/customers/${id}/addresses`, input)
    ).then((r) => r.data),

  makeMainAddress: (id: string, addressId: string) =>
    api
      .put<CustomerSavedAddress>(`/customers/${id}/addresses/${addressId}/main`)
      .then((r) => r.data),

  removeAddress: (id: string, addressId: string) =>
    api.delete<{ ok: true }>(`/customers/${id}/addresses/${addressId}`).then((r) => r.data),

  getLocationHistory: (id: string) =>
    api
      .get<
        {
          id: string;
          locationLat: string;
          locationLng: string;
          source: 'erp' | 'telegram_staff' | 'telegram_customer';
          actorUserId: string | null;
          actorName: string | null;
          actorRole:
            | 'super_admin'
            | 'company_admin'
            | 'operator'
            | 'cashier'
            | 'driver'
            | 'washer'
            | 'packager'
            | null;
          createdAt: string;
        }[]
      >(`/customers/${id}/location-history`)
      .then((r) => r.data),

  getDebtDueHistory: (id: string) =>
    api
      .get<
        {
          id: string;
          createdAt: string;
          source: string | null;
          orderId: string | null;
          beforeDueAt: string | null;
          afterDueAt: string | null;
          actorId: string | null;
          actorName: string | null;
          actorRole: string | null;
        }[]
      >(`/customers/${id}/debt-due-history`)
      .then((r) => r.data),

  create: (data: CreateCustomerFormData) =>
    api.post<Customer>('/customers', serializeCustomerPayload(data)).then((r) => r.data),

  update: (id: string, data: UpdateCustomerFormData) =>
    api.patch<Customer>(`/customers/${id}`, serializeCustomerPayload(data)).then((r) => r.data),

  updateLocation: (
    id: string,
    data: {
      address?: string;
      addressDetails?: string;
      locationLat?: number;
      locationLng?: number;
      locationSource?: FormPinSource | 'visit';
    },
  ) => api.patch(`/customers/${id}/location`, data).then((r) => r.data),

  setActive: (id: string, isActive: boolean) =>
    api.patch<Customer>(`/customers/${id}/active`, { isActive }).then((r) => r.data),

  setPromoSmsConsent: (id: string, consent: boolean) =>
    api
      .patch<Customer>(`/customers/${id}/promo-sms-consent`, { consent })
      .then((r) => r.data),
  setSmsOptOut: (id: string, smsOptOut: boolean) =>
    api
      .patch<Customer>(`/customers/${id}/sms-opt-out`, { smsOptOut })
      .then((r) => r.data),

  setBlacklisted: (id: string, isBlacklisted: boolean) =>
    api
      .patch<Customer>(`/customers/${id}/blacklist`, { isBlacklisted })
      .then((r) => r.data),

  remove: (id: string) =>
    api.delete(`/customers/${id}`).then((r) => r.data),

  getDebtors: (params: Record<string, unknown>) =>
    api.get<PaginatedResponse<Debtor>>('/customers/debtors', { params }).then((r) => r.data),

  /** Xarita nuqtalari — ro'yxat bilan bir xil filtrlar (`params`). */
  getMapPoints: (params: Record<string, string>) =>
    api.get<CustomerMapResponse>('/customers/map', { params }).then((r) => r.data),

  getDebtorsSummary: () =>
    api.get<DebtorsSummary>('/customers/debtors/summary').then((r) => r.data),

  updateDebtDue: (id: string, debtDueAt: string | null) =>
    api.patch<Customer>(`/customers/${id}/debt-due`, { debtDueAt }).then((r) => r.data),
};
