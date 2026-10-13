import { useEffect, useState } from 'react';
import L from 'leaflet';
import { MapPin } from 'lucide-react';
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
import { cn } from '@/lib/utils';
import {
  distanceText,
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
const ZONE_COLOR = '#059669';
const MARK_COLOR = '#2563eb';

const LABEL =
  'absolute left-0 -translate-x-1/2 whitespace-nowrap rounded-md bg-white/95 px-1.5 py-0.5 text-[11px] font-semibold leading-tight text-slate-800 shadow-md ring-1 ring-black/5';
const PIN =
  'absolute left-0 top-0 flex -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full text-white shadow-lg ring-2 ring-white';

/** Xarita matnlari tarjimadan keladi — HTML'ga qo'yishdan oldin tozalanadi. */
const esc = (v: string) =>
  v.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** Nuqta + ostida yorliq: xaritada nima nima ekani izohsiz ko'rinsin. */
const pinIcon = (label: string, tone: 'mark' | 'workshop') =>
  L.divIcon({
    className: '',
    iconSize: [0, 0],
    html:
      tone === 'mark'
        ? `<span class="${PIN} size-6 bg-blue-600"><span class="size-2 rounded-full bg-white"></span></span><span class="${LABEL} top-4">${esc(label)}</span>`
        : `<span class="${PIN} size-7 bg-emerald-600"><svg viewBox="0 0 24 24" class="size-3.5" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><path d="M3 21h18M5 21V8l7-5 7 5v13M10 21v-6h4v6"/></svg></span><span class="${LABEL} top-5">${esc(label)}</span>`,
  });

/** Ikki nuqta orasidagi chiziq ustidagi masofa yorlig'i. */
const distanceIcon = (label: string) =>
  L.divIcon({
    className: '',
    iconSize: [0, 0],
    html: `<span class="absolute left-0 top-0 -translate-x-1/2 -translate-y-1/2 whitespace-nowrap rounded-full bg-slate-900/85 px-2 py-0.5 text-[11px] font-semibold text-white shadow-md">${esc(label)}</span>`,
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
  const outside = place.zone === 'out';
  // Sexdan tashqarida — ikkala nuqta, orasidagi chiziq va masofa; ichkarida
  // sex belgisi nuqta ustiga tushib qolardi, shuning uchun faqat doira.
  const apart = Boolean(workshop) && place.zone !== 'in' && place.distance != null;
  const markLabel = t('attendance.place.legendMark');
  const workshopLabel = t('attendance.place.legendWorkshop');
  const distance = place.distance != null ? distanceText(place.distance) : null;
  const distanceLabel = distance ? t(distance.key, distance.params) : '';

  useEffect(() => {
    if (!container) return;
    const map = L.map(container, {
      scrollWheelZoom: true,
      zoomControl: false,
      attributionControl: false,
    });
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      maxZoom: 19,
    }).addTo(map);
    L.control.zoom({ position: 'bottomright' }).addTo(map);
    L.control.attribution({ position: 'bottomleft', prefix: false }).addTo(map);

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
        fillOpacity: 0.1,
        interactive: false,
      }).addTo(map);
    }
    if (workshop) {
      const center = L.latLng(workshop.lat, workshop.lng);
      bounds.extend(center.toBounds(workshop.radius * 2));
      L.circle(center, {
        radius: workshop.radius,
        color: ZONE_COLOR,
        weight: 2,
        fillOpacity: 0.15,
        interactive: false,
      }).addTo(map);
      if (apart) {
        L.polyline([mark, center], {
          color: '#334155',
          weight: 2,
          dashArray: '2 7',
          lineCap: 'round',
          interactive: false,
        }).addTo(map);
        L.marker(center, {
          icon: pinIcon(workshopLabel, 'workshop'),
          interactive: false,
        }).addTo(map);
        if (distanceLabel) {
          L.marker([(mark.lat + center.lat) / 2, (mark.lng + center.lng) / 2], {
            icon: distanceIcon(distanceLabel),
            interactive: false,
          }).addTo(map);
        }
      }
    }
    L.marker(mark, { icon: pinIcon(markLabel, 'mark'), interactive: false }).addTo(map);
    map.fitBounds(bounds.pad(0.3), { maxZoom: 17 });
    // Oyna ochilish animatsiyasidan keyin o'lcham to'g'rilanadi.
    const timer = window.setTimeout(() => safeInvalidateMapSize(map), 250);
    return () => {
      window.clearTimeout(timer);
      map.remove();
    };
  }, [
    container,
    place.lat,
    place.lng,
    place.accuracy,
    workshop,
    apart,
    markLabel,
    workshopLabel,
    distanceLabel,
  ]);

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-xl">
        <DialogHeader>
          <DialogTitle>{t('attendance.place.title')}</DialogTitle>
        </DialogHeader>
        <DialogBody className="space-y-3">
          {/* Xulosa bitta qatorda: qaysi belgilash va sexga nisbatan qayerda. */}
          <div className="flex items-center gap-3">
            <span
              className={cn(
                'flex size-10 shrink-0 items-center justify-center rounded-xl',
                outside
                  ? 'bg-amber-500/10 text-amber-600 dark:text-amber-400'
                  : 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
              )}
            >
              <MapPin className="size-5" />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-semibold tabular-nums">{target.caption}</p>
              <p className="text-sm text-muted-foreground first-letter:uppercase">
                <span
                  className={cn(
                    'font-medium',
                    outside
                      ? 'text-amber-700 dark:text-amber-400'
                      : place.zone === 'in' && 'text-emerald-700 dark:text-emerald-400',
                  )}
                >
                  {t(text.key, text.params)}
                </span>
                {place.accuracy != null &&
                  ` · ${t('attendance.place.accuracy', { meters: Math.round(place.accuracy) })}`}
              </p>
            </div>
          </div>
          {/* `isolate`: Leaflet qatlamlari (z-index 400+) oyna ustiga chiqmasin. */}
          <div className="isolate overflow-hidden rounded-2xl ring-1 ring-border/60">
            <div ref={setContainer} className="h-[min(26rem,55vh)] w-full" />
          </div>
        </DialogBody>
      </DialogContent>
    </Dialog>
  );
}
