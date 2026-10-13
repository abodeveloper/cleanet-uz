import { useEffect, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useTranslation } from '@/i18n';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { safeInvalidateMapSize } from '@/lib/map-utils';
import {
  placeText,
  useAttendanceWorkshop,
  type AttendancePlace,
} from '@/modules/attendance';

export interface AttendancePlaceTarget {
  place: AttendancePlace;
  /** «Keldi 09:02» — qaysi belgilash ekani. */
  caption: string;
}

/** Sex doirasi — brend yashili; belgilash nuqtasi — ko'k (ikkalasi ajralsin). */
const ZONE_COLOR = '#10b981';
const MARK_COLOR = '#2563eb';

const markIcon = L.divIcon({
  className: '',
  iconSize: [24, 24],
  iconAnchor: [12, 12],
  html: '<span class="flex size-6 items-center justify-center rounded-full bg-white shadow-lg ring-2 ring-blue-600"><span class="size-2.5 rounded-full bg-blue-600"></span></span>',
});

/**
 * Xodim QAYERDAN belgilagani — xaritada: belgilash nuqtasi (ko'k), atrofida
 * telefon xatoligi, va sex doirasi (yashil).
 *
 * Joy bazaga doim yozilardi, lekin ekranda faqat «rahbar ko'rib chiqadi»
 * holatida bitta raqam bo'lib chiqardi; joyi tekshirilmaydigan lavozim
 * (masalan, haydovchi) qayerdan belgilaganini ko'rib bo'lmasdi.
 */
export function AttendancePlaceDialog({
  target,
  onClose,
}: {
  target: AttendancePlaceTarget;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const workshop = useAttendanceWorkshop().data?.location ?? null;
  // Oyna portalda va KECHROQ chiziladi: oddiy `ref` birinchi effekt paytida
  // hali bo'sh bo'ladi va xarita umuman yaratilmasdi — element kelganda
  // qayta ishga tushishi uchun holatda saqlanadi.
  const [container, setContainer] = useState<HTMLDivElement | null>(null);
  const { place } = target;
  const text = placeText(place);

  useEffect(() => {
    if (!container) return;
    const map = L.map(container, { scrollWheelZoom: true, zoomControl: true });
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      maxZoom: 19,
    }).addTo(map);
    L.control.scale({ imperial: false, metric: true }).addTo(map);

    const mark = L.latLng(place.lat, place.lng);
    // Chegaralar `toBounds` bilan: `circle.getBounds()` xarita hali
    // joylashmagan paytda xato beradi (butun sahifa oqarib qolardi).
    const bounds = L.latLngBounds([mark]);
    if (place.accuracy && place.accuracy > 0) {
      bounds.extend(mark.toBounds(place.accuracy * 2));
      L.circle(mark, {
        radius: place.accuracy,
        color: MARK_COLOR,
        weight: 1,
        fillOpacity: 0.08,
      }).addTo(map);
    }
    L.marker(mark, { icon: markIcon }).addTo(map);
    if (workshop) {
      const center = L.latLng(workshop.lat, workshop.lng);
      bounds.extend(center.toBounds(workshop.radius * 2));
      L.circle(center, {
        radius: workshop.radius,
        color: ZONE_COLOR,
        weight: 2,
        fillOpacity: 0.12,
      }).addTo(map);
    }
    map.fitBounds(bounds.pad(0.25), { maxZoom: 17 });
    // Oyna ochilish animatsiyasidan keyin o'lcham to'g'rilanadi.
    const timer = window.setTimeout(() => safeInvalidateMapSize(map), 250);
    return () => {
      window.clearTimeout(timer);
      map.remove();
    };
  }, [container, place.lat, place.lng, place.accuracy, workshop]);

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{t('attendance.place.title')}</DialogTitle>
        </DialogHeader>
        <DialogBody className="space-y-3">
          <div className="space-y-0.5">
            <p className="text-sm font-semibold">{target.caption}</p>
            <p className="text-sm text-muted-foreground">
              {t(text.key, text.params)}
              {place.accuracy != null &&
                ` · ${t('attendance.place.accuracy', { meters: Math.round(place.accuracy) })}`}
            </p>
          </div>
          {/* `isolate`: Leaflet qatlamlari (z-index 400+) oyna ustiga chiqmasin. */}
          <div className="isolate overflow-hidden rounded-xl ring-1 ring-border/60">
            <div ref={setContainer} className="h-80 w-full" />
          </div>
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2.5 rounded-full bg-blue-600" />
              {t('attendance.place.legendMark')}
            </span>
            {workshop && (
              <span className="inline-flex items-center gap-1.5">
                <span className="size-2.5 rounded-full bg-emerald-500" />
                {t('attendance.place.legendWorkshop')}
              </span>
            )}
          </div>
        </DialogBody>
      </DialogContent>
    </Dialog>
  );
}
