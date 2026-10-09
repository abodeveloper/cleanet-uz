/**
 * Qurilma qatorini o'qiladigan qilish — web va mobil ulashadi, shuning
 * uchun UI import qilmaydi.
 */
import type { ActiveSession } from './types';

export type ParsedDevice = {
  browser: string | null;
  os: string | null;
  mobile: boolean;
};

/**
 * User-Agent satridan brauzer va OS. Xavfsizlik va buyurtma auditi ham shu
 * funksiyani ishlatadi (`lib/parse-device.ts` re-eksport qiladi).
 */
export function parseDevice(ua: string | null): ParsedDevice {
  if (!ua) return { browser: null, os: null, mobile: false };
  const browser = /Edg\/[\d.]+/.test(ua)
    ? 'Edge'
    : /Chrome\/[\d.]+/.test(ua) && !/Edg\//.test(ua)
      ? 'Chrome'
      : /Firefox\/[\d.]+/.test(ua)
        ? 'Firefox'
        : /Safari\/[\d.]+/.test(ua) && !/Chrome\//.test(ua)
          ? 'Safari'
          : null;
  const mobile = /iPhone|iPad|Android|Mobile/.test(ua);
  const os = /iPhone|iPad/.test(ua)
    ? 'iOS'
    : /Android/.test(ua)
      ? 'Android'
      : /Mac OS X/.test(ua)
        ? 'macOS'
        : /Windows/.test(ua)
          ? 'Windows'
          : /Linux/.test(ua)
            ? 'Linux'
            : null;
  return { browser, os, mobile };
}

export type SessionDeviceKind = 'phone' | 'computer';

export interface SessionDevice {
  kind: SessionDeviceKind;
  /** Ilovami yoki brauzermi — sarlavha yonidagi izoh. */
  app: boolean;
  /** «iPhone 15 Pro» / «Chrome · macOS». `null` — noma'lum qurilma. */
  title: string | null;
}

/**
 * Ilova qurilma nomini o'zi aytadi; brauzerda nom yo'q, shuning uchun
 * User-Agent dan «Chrome · macOS». Hech biri bo'lmasa — `null`, ekran
 * «Noma'lum qurilma» deydi (taxmin qilinmaydi).
 */
export function describeSession(session: ActiveSession): SessionDevice {
  const app = session.platform === 'ios' || session.platform === 'android';
  const parsed = parseDevice(session.userAgent);
  const kind: SessionDeviceKind = app || parsed.mobile ? 'phone' : 'computer';

  if (session.deviceName) return { kind, app, title: session.deviceName };
  if (app) {
    return { kind, app, title: session.platform === 'ios' ? 'iPhone' : 'Android' };
  }
  const parts = [parsed.browser, parsed.os].filter(Boolean);
  return { kind, app, title: parts.length ? parts.join(' · ') : null };
}

/** Joriy qurilma birinchi, qolganlari oxirgi faollik bo'yicha. */
export function sortSessions(sessions: ActiveSession[]): ActiveSession[] {
  return [...sessions].sort((a, b) => {
    if (a.current !== b.current) return a.current ? -1 : 1;
    return b.lastSeenAt.localeCompare(a.lastSeenAt);
  });
}
