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
}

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
  orders: CustomerAppOrderSummary[];
}

export interface CustomerAppOrderDetail extends CustomerAppOrderSummary {
  stages: { title: string; state: 'done' | 'current' | 'todo' }[];
  schedule: { label: string; value: string } | null;
  items: {
    name: string;
    measure: string;
    rate: string | null;
    sum: number;
    terminal: 'cancelled' | 'lost' | null;
  }[];
  billing: {
    subtotal: number;
    discount: number;
    waived: number;
    debtDue: string | null;
  };
}
