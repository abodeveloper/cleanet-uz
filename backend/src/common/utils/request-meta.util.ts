import type { Request } from 'express';

export interface ClientRequestMeta {
  ipAddress: string | null;
  userAgent: string | null;
}

/**
 * Proxy ortidagi haqiqiy klient IP va User-Agent.
 * `trust proxy` yoqilgan bo‘lishi kerak (main.ts).
 */
export function extractRequestMeta(req: Request): ClientRequestMeta {
  const forwarded = req.headers['x-forwarded-for'];
  let ip: string | null = null;

  if (typeof forwarded === 'string' && forwarded.trim()) {
    ip = forwarded.split(',')[0]?.trim() || null;
  } else if (Array.isArray(forwarded) && forwarded[0]) {
    ip = String(forwarded[0]).split(',')[0]?.trim() || null;
  }

  if (!ip) {
    ip = req.ip || req.socket?.remoteAddress || null;
  }

  if (ip?.startsWith('::ffff:')) {
    ip = ip.slice(7);
  }

  const rawUa = req.headers['user-agent'];
  const userAgent =
    typeof rawUa === 'string' && rawUa.trim()
      ? rawUa.trim().slice(0, 512)
      : null;

  return { ipAddress: ip, userAgent };
}
