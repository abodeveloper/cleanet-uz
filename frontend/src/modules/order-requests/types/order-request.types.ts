/** Mijoz botdan yuborgan buyurtma so'rovi (`GET /order-requests`). */
export type OrderRequestStatus = 'pending' | 'converted' | 'rejected' | 'cancelled';
export type OrderRequestWhen = 'today' | 'tomorrow' | 'agree';
export type OrderRequestView = 'open' | 'closed';

export interface OrderRequest {
  id: string;
  status: OrderRequestStatus;
  source: string;
  createdAt: string;
  fulfillmentMode: 'workshop' | 'on_site' | null;
  services: { id: string; name: string }[];
  location: { lat: number; lng: number } | null;
  addressText: string | null;
  preferredWhen: OrderRequestWhen;
  comment: string | null;
  rejectReason: string | null;
  handledAt: string | null;
  handledBy: { id: string; fullName: string } | null;
  order: { id: string; orderNumber: number } | null;
  customer: {
    id: string;
    fullName: string;
    phoneNumber: string;
    address: string | null;
    /** Shu so'rov bilan bazaga yangi yozilgan mijoz. */
    isNew: boolean;
  } | null;
}

export interface OrderRequestCounts {
  open: number;
  closed: number;
}

export interface OrderRequestListResponse {
  data: OrderRequest[];
  meta: { total: number; page: number; limit: number; totalPages: number };
  counts: OrderRequestCounts;
}
