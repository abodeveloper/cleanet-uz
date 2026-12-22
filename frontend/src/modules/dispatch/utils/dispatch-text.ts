import { joinLabels } from '@/modules/text/join-text';
import { formatRemaining } from '@/modules/notifications/lib/notification-format';
import type { AssignSource, DispatchBlock, DispatchLeg, DriverSuggestion } from '../types';

type T = (key: string, params?: Record<string, string | number>) => string;

const km = (v: number) => v.toLocaleString('ru-RU', { maximumFractionDigits: 1 });

/**
 * Tavsiya qatori — dispetcher NIMA uchun shu haydovchi ekanini ko'rsin:
 * reysiga qo'shilsa qancha qo'shimcha yo'l, kim kechikadi, qo'lida nechta
 * buyurtma. Nomzod bo'lmasa — sababi (ishda emas, qaytargan …).
 * Web va mobil BITTA funksiyadan.
 */
export function suggestionLine(
  t: T,
  s: DriverSuggestion,
  hasLocation: boolean,
  /** Buyurtmaning vaqti o'tgan — «kechikmaydi» deyilmaydi. */
  overdue = false,
): string {
  if (s.skip) return t(`dispatch.skip.${s.skip}`);
  const parts: string[] = [];
  if (hasLocation && s.extraKm != null) {
    parts.push(
      s.extraKm < 0.5
        ? t('dispatch.suggest.onTheWay')
        : t('dispatch.suggest.extraKm', { km: `${s.approx ? '≈' : ''}${km(s.extraKm)}` }),
    );
    parts.push(
      s.newLate > 0
        ? t('dispatch.suggest.late', { count: s.newLate })
        : s.newLateMinutes >= 5
          ? t('dispatch.suggest.moreLate', { duration: formatRemaining(s.newLateMinutes, t) })
          : overdue
            ? t('dispatch.suggest.othersOnTime')
            : t('dispatch.suggest.onTime'),
    );
  }
  parts.push(
    s.open > 0 ? t('dispatch.suggest.open', { count: s.open }) : t('dispatch.suggest.free'),
  );
  return joinLabels(parts);
}

/** Kim bergani — kartadagi kichik belgi. Haydovchi o'zi olgani belgisiz (odatiy holat). */
export function assignSourceKey(source: AssignSource | null | undefined): string | null {
  if (source === 'auto') return 'dispatch.source.auto';
  if (source === 'manual') return 'dispatch.source.manual';
  return null;
}

/**
 * Soft limmit matni — olib kelish («oldinda N») va yetkazish («safarga M»)
 * ALOHIDA. Umumiy «ish limiti» deyilmasin.
 */
export function pinAtLimitKeys(leg: DispatchLeg): { title: string; hint: string } {
  return leg === 'pickup'
    ? { title: 'dispatch.pin.atLimit.pickupTitle', hint: 'dispatch.pin.atLimit.pickupHint' }
    : { title: 'dispatch.pin.atLimit.deliveryTitle', hint: 'dispatch.pin.atLimit.deliveryHint' };
}

/** Navbatdagi buyurtma — avtomatik taqsimlash nega bera olmadi. */
export function dispatchBlockKey(block: DispatchBlock | string | null | undefined): string | null {
  return block ? `dispatch.block.${block}` : null;
}

/** Taklif muddati tugashiga qolgan daqiqa (0 dan kam emas). */
export function transferMinutesLeft(expiresAt: string, now = Date.now()): number {
  return Math.max(0, Math.ceil((new Date(expiresAt).getTime() - now) / 60_000));
}
