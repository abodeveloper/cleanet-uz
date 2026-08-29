/**
 * User-Agent satridan brauzer va OS. Xavfsizlik va buyurtma auditi bir xil
 * ko'rinishda chizishi uchun umumiy joyda turadi.
 */
export type ParsedDevice = {
  browser: string | null;
  os: string | null;
  mobile: boolean;
};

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
