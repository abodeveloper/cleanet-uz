export interface DriverRoadOrder {
  id: string;
  orderNumber: number;
  phase: 'pickup' | 'delivery';
  stage: string;
  customerName: string | null;
  customerLat: number | null;
  customerLng: number | null;
}

export interface DriverLastPoint {
  lat: number;
  lng: number;
  accuracy: number | null;
  speed: number | null;
  recordedAt: string;
}

export interface LiveDriver {
  id: string;
  fullName: string;
  phone: string;
  avatarUrl: string | null;
  /** Hozir yo'lda — joy faqat shu paytda yoziladi. */
  onRoad: boolean;
  orders: DriverRoadOrder[];
  /** Bugungi oxirgi nuqta (yo'q bo'lsa — bugun yo'lda bo'lmagan yoki telefon yubormagan). */
  last: DriverLastPoint | null;
}

export interface DriversLiveResponse {
  company: { name: string; location: { lat: number; lng: number } | null };
  drivers: LiveDriver[];
}

export interface DriverDayHistory {
  driver: { id: string; fullName: string };
  date: string;
  distanceKm: number;
  firstAt: string | null;
  lastAt: string | null;
  points: { lat: number; lng: number; accuracy: number | null; recordedAt: string }[];
}

export interface DriverTrackStatus {
  track: boolean;
  intervalSec: number;
  distanceM: number;
}

export interface TrackPointInput {
  lat: number;
  lng: number;
  accuracy?: number;
  speed?: number;
  recordedAt: string;
}
