import L from 'leaflet';
import { escapeHtml } from '@/components/maps/map-markers';
import type { Vehicle, VehicleMapState, VehicleState } from '@/modules/driver-tracking';

/** Mashina ranglari haydovchinikiga mos: yashil — yuryapti, sariq — e'tibor, kulrang — turibdi. */
export const VEHICLE_BG: Record<VehicleState, string> = {
  // Trackersiz — oddiy holat, so'nik (diqqat rangi emas).
  noTracker: 'bg-slate-400',
  moving: 'bg-primary',
  lost: 'bg-amber-500',
  offline: 'bg-amber-500',
  // Ulanmoqda — birinchi sutkada oddiy holat (diqqat faqat undan keyin).
  none: 'bg-sky-500',
  parked: 'bg-slate-500',
};

export function vehicleIcon(vehicle: Vehicle, state: VehicleMapState, selected: boolean) {
  const size = selected ? 42 : 36;
  const label = escapeHtml(vehicle.plateNumber || vehicle.name);
  return L.divIcon({
    className: '',
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    html: `<span class="relative flex flex-col items-center">
      <span class="flex items-center justify-center rounded-lg border-2 border-white text-white shadow-lg ${VEHICLE_BG[state]} ${
        selected ? 'ring-4 ring-primary/30' : ''
      }" style="width:${size}px;height:${size}px"><svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1.1.4-1.4.9l-1.4 2.9A3.7 3.7 0 0 0 2 12v4c0 .6.4 1 1 1h2"/><circle cx="7" cy="17" r="2"/><path d="M9 17h6"/><circle cx="17" cy="17" r="2"/></svg></span>
      <span class="mt-0.5 whitespace-nowrap rounded-md bg-card/95 px-1.5 py-px font-mono text-[11px] font-semibold text-foreground shadow">${label}</span>
    </span>`,
  });
}

