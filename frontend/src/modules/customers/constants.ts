import { formPinSource, type FormPinSource } from './pin-source';

export const CUSTOMER_SEGMENTS = ['narx', 'sifat', 'premium'] as const;
export const CUSTOMER_SOURCES = [
  'instagram',
  'telegram',
  'referral',
  'manual',
  'phone',
  /** «Bilmayman» — so'raldi, mijoz aytmadi. */
  'unknown',
] as const;

/**
 * Odam bosqichi — server buyurtmalardan hisoblaydi (`customer-stage.util`):
 * qiziqqan (buyurtmasiz), mijoz, doimiy (3+ yakunlangan), yo'qotilgan
 * (o'z ritmida qaytmagan — «Tahlil» bilan bir qoida).
 */
export const CUSTOMER_STAGES = ['lead', 'customer', 'regular', 'lapsed'] as const;
export type CustomerStage = (typeof CUSTOMER_STAGES)[number];

export type CustomerSegment = (typeof CUSTOMER_SEGMENTS)[number];
export type CustomerSource = (typeof CUSTOMER_SOURCES)[number];

export const DEFAULT_CUSTOMER_FORM_VALUES = {
  fullName: '',
  phoneNumber: '',
  phoneNumber2: '',
  address: '',
  addressDetails: '',
  locationLat: undefined as number | undefined,
  locationLng: undefined as number | undefined,
  locationSource: undefined as FormPinSource | undefined,
  // Tanlanmagan (2026-12-24): «Arzon narx qidiruvchi» hammaga o'zi yozilardi.
  segment: '' as CustomerSegment | '',
  // Standartsiz (2026-11-20): «Instagram» o'zi tanlanib marketingni buzardi.
  source: '' as CustomerSource | '',
  sourceNote: '',
};

export function customerToFormValues(customer: {
  fullName: string;
  phoneNumber: string;
  phoneNumber2?: string | null;
  address?: string | null;
  addressDetails?: string | null;
  locationLat?: string | number | null;
  locationLng?: string | number | null;
  locationSource?: string | null;
  segment: CustomerSegment | null;
  source: CustomerSource;
  sourceNote?: string | null;
}) {
  const lat =
    customer.locationLat != null && customer.locationLat !== ''
      ? Number(customer.locationLat)
      : undefined;
  const lng =
    customer.locationLng != null && customer.locationLng !== ''
      ? Number(customer.locationLng)
      : undefined;

  return {
    fullName: customer.fullName,
    phoneNumber: customer.phoneNumber,
    phoneNumber2: customer.phoneNumber2 ?? '',
    address: customer.address ?? '',
    addressDetails: customer.addressDetails ?? '',
    locationLat: Number.isFinite(lat) ? lat : undefined,
    locationLng: Number.isFinite(lng) ? lng : undefined,
    // Taxminiy nuqta formada ham taxminiy ko'rinsin — operator tasdiqlaydi.
    locationSource: Number.isFinite(lat) ? formPinSource(customer.locationSource) : undefined,
    segment: customer.segment ?? ('' as const),
    source: customer.source,
    sourceNote: customer.sourceNote ?? '',
  };
}
