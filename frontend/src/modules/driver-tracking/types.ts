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
  /** GPS trackerli mashinalar — 24 soat kuzatiladi. */
  vehicles?: Vehicle[];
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

/** Mashinaning oxirgi joyi (GPS tracker). */
export interface VehicleLastPoint {
  lat: number;
  lng: number;
  /** m/s */
  speed: number | null;
  course: number | null;
  /** O't oldirilganmi — ACC simi ulanmagan bo'lsa noma'lum. */
  ignition: boolean | null;
  recordedAt: string;
}

export interface Vehicle {
  id: string;
  name: string;
  plateNumber: string | null;
  /** Arxivga o'tkazilgan payt (sotildi, ishdan chiqdi); faol mashinada bo'sh. */
  archivedAt: string | null;
  /** Hozir o'rnatilgan tracker; bo'sh — trackersiz mashina (oddiy holat). */
  tracker: { uniqueId: string; simPhone: string | null; installedAt: string } | null;
  /** HOZIR haydayotgan odam — jurnalning ochiq qatoridan; `since` — qachondan beri. */
  driver: { id: string; fullName: string; phone: string; since: string } | null;
  last: VehicleLastPoint | null;
}

export interface VehicleInput {
  name: string;
  plateNumber: string | null;
  /** Bo'sh — trackersiz. */
  trackerId: string | null;
  simPhone: string | null;
}

/** Tracker qayerga ulanadi — SMS buyrug'i shu bilan yoziladi. */
export interface VehicleTrackerSetup {
  /** Serverda Traccar ulanganmi. */
  configured: boolean;
  host: string | null;
  port: number;
}

export interface VehicleDayHistory {
  vehicle: { id: string; name: string; plateNumber: string | null };
  date: string;
  /** Shu kuni kim qachondan qachongacha haydagan va qancha yurgan. */
  drivers: {
    driverId: string;
    driverName: string;
    from: string;
    /** Bo'sh — hozir ham haydayapti. */
    to: string | null;
    distanceKm: number;
  }[];
  /** Hech kim belgilanmagan paytda yurilgan masofa. */
  unassignedKm: number;
  distanceKm: number;
  firstAt: string | null;
  lastAt: string | null;
  points: { lat: number; lng: number; accuracy: number | null; recordedAt: string }[];
}

/** Haydovchining o'zi: «Bugun qaysi mashinadasiz?» (web va telefon bir xil). */
export interface MyVehicleState {
  /** Savol berilsinmi (serverda hal qilinadi). */
  ask: boolean;
  current: { vehicleId: string; name: string; plateNumber: string | null; since: string } | null;
  /** Oxirgi marta haydagan mashina — oldindan tanlanadi. */
  suggestedId: string | null;
  vehicles: {
    id: string;
    name: string;
    plateNumber: string | null;
    /** Boshqa haydovchida bo'lsa — kimda (tanlansa unga o'tadi). */
    takenBy: string | null;
  }[];
}
