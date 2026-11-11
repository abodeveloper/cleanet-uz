import type { CustomerDiscountLine } from '@/modules/item-labels/types';
import type { SocialKind } from '@/modules/auth/schemas/contact-links-form';
export type CustomerAppLocale = 'uz' | 'ru';

export type CustomerAppSession =
  | { linked: false; locale: CustomerAppLocale; companyName: string }
  | { linked: true; locale: CustomerAppLocale; companyName: string; token: string };

export interface CustomerAppOrderSummary {
  orderNumber: number;
  createdAt: string;
  status: string;
  /** Mijoz tilidagi holat — bot bilan bitta manbadan. */
  statusTitle: string;
  statusHint: string;
  emoji: string;
  fulfillmentMode: 'workshop' | 'on_site';
  closed: boolean;
  cancelled: boolean;
  itemCount: number;
  total: number;
  paid: number;
  remaining: number;
  /** Yopilgan, hali baholanmagan (va baho yoqilgan) buyurtma. */
  canRate: boolean;
}

export interface CustomerAppProgress {
  stages: { title: string; state: 'done' | 'current' | 'todo' }[];
  schedule: { label: string; value: string } | null;
}

export type CustomerAppActiveOrder = CustomerAppOrderSummary & CustomerAppProgress;

export interface CustomerAppOverview {
  company: { name: string; logoUrl: string | null; phone: string | null };
  customer: { fullName: string };
  account: {
    /** Yopilgan buyurtmalar qarzi. */
    debt: number;
    debtDue: string | null;
    /** Ochiq buyurtmalar qoldig'i — hali qarz emas. */
    openDue: number;
    canPayOnline: boolean;
  };
  active: CustomerAppActiveOrder[];
  /** Operator hali ko'rmagan so'rov — ikkinchisi yuborilmaydi. */
  request: { id: string; createdAt: string | null; services: string[] } | null;
  /** Buyurtma berish yoqilgan va chat to'silmagan. */
  ordering: boolean;
  orders: CustomerAppOrderSummary[];
}

export interface CustomerAppOrderDetail
  extends CustomerAppOrderSummary,
    CustomerAppProgress {
  items: {
    name: string;
    measure: string;
    rate: string | null;
    sum: number;
    terminal: 'cancelled' | 'lost' | null;
  }[];
  billing: {
    subtotal: number;
    /** Chegirma + kechish — mijozga bitta «Chegirma». */
    discount: number;
    /** Manbasi bilan: foiz, summa, qo'shimcha (kechish). Eski serverda yo'q. */
    discounts?: CustomerDiscountLine[];
    debtDue: string | null;
  };
  canPay: boolean;
  rating: { stars: number; comment: string | null } | null;
}

export interface CustomerAppCatalogService {
  id: string;
  name: string;
  /** «11 000 so‘m/m²» yoki `null` — narxi kelishiladi. */
  price: string | null;
}

/** Korxona ishlari — «oldin / keyin» juftligi (`/uploads/portfolio/...`). */
export interface CustomerAppWork {
  id: string;
  before: string;
  after: string;
  title: string | null;
  /** Faol xizmatga bog'langan bo'lsa — «Shunday buyurtma berish». */
  service: { id: string; name: string; price: string | null } | null;
}

export interface CustomerAppCatalog {
  workshop: CustomerAppCatalogService[];
  onSite: CustomerAppCatalogService[];
  portfolio: CustomerAppWork[];
  contact: {
    name: string;
    phone: string | null;
    /** Asosiy raqamdan tashqari raqamlar. */
    phones: string[];
    /** Ijtimoiy tarmoqlar — korxona qo'shgan tartibda; `url` serverda yasalgan. */
    socials: { kind: SocialKind; display: string; url: string }[];
    address: string | null;
    location: { lat: number; lng: number } | null;
    description: string | null;
    hours: string | null;
    openNow: boolean | null;
  };
}

export type CustomerAppRequestWhen = 'today' | 'tomorrow' | 'agree';

export interface CustomerAppRequestInput {
  fulfillmentMode: 'workshop' | 'on_site' | null;
  serviceIds: string[];
  location: { lat: number; lng: number } | null;
  addressText: string | null;
  when: CustomerAppRequestWhen;
  comment: string | null;
}

/** Botdagi to'lov tugmalari bilan BITTA qaror (`resolvePayLink`). */
export type CustomerAppPayResult =
  | { kind: 'unavailable' }
  | { kind: 'in_progress'; amount: number }
  | { kind: 'gone'; paid: boolean }
  | { kind: 'link'; url: string; amount: number; remaining: number };
