import { Injectable, Logger } from '@nestjs/common';

/** Traccar javob bermasa shuncha kutamiz — oyna osilib qolmasin. */
const TRACCAR_TIMEOUT_MS = 8_000;

/**
 * Buyruq nega yuborilmadi:
 * - `notConfigured` — serverda `TRACCAR_API_TOKEN` yo'q;
 * - `unknownDevice` — Traccar bu trackerni hali ko'rmagan (signal kelmagan);
 * - `notConnected` — tracker hozir Traccar'ga ulanmagan. Buyruq NAVBATGA
 *   QO'YILMAYDI (`noQueue`): ulanganda kechikib bajarilgan bloklash
 *   mashinani noma'lum paytda, noma'lum joyda to'xtatardi;
 * - `server` — Traccar ishlamayapti yoki boshqa xato.
 */
export type TraccarSendError =
  'notConfigured' | 'unknownDevice' | 'notConnected' | 'server';

export class TraccarCommandError extends Error {
  constructor(
    readonly code: TraccarSendError,
    detail?: string,
  ) {
    super(detail ? `${code}: ${detail}` : code);
  }
}

/**
 * Traccar REST API orqali trackerga buyruq yuborish. Kirish — xizmat
 * tokeni (`web.serviceAccountToken`, serverda `TRACCAR_API_TOKEN`), API
 * ichki tarmoqda (`http://traccar:8082`, tashqariga ochilmagan).
 * Javob kelmaydi — tracker natijasi keyin `commandResult` hodisasi bo'lib
 * `event.forward` orqali qaytadi.
 */
@Injectable()
export class TraccarCommandClient {
  private readonly logger = new Logger(TraccarCommandClient.name);

  private get baseUrl() {
    return (
      process.env.TRACCAR_API_URL?.trim() || 'http://traccar:8082'
    ).replace(/\/+$/, '');
  }

  private get token() {
    return process.env.TRACCAR_API_TOKEN?.trim() || '';
  }

  configured(): boolean {
    return this.token.length > 0;
  }

  async send(uniqueId: string, type: string): Promise<void> {
    if (!this.configured()) throw new TraccarCommandError('notConfigured');
    const deviceId = await this.deviceId(uniqueId);
    const res = await this.request('/api/commands/send', {
      method: 'POST',
      body: JSON.stringify({ deviceId, type, attributes: { noQueue: true } }),
    });
    // 200 — trackerga yetkazildi; 202 — navbatga qo'yildi (noQueue bilan bo'lmasligi kerak).
    if (res.status === 200) return;
    const text = await res.text().catch(() => '');
    if (res.status === 202) {
      throw new TraccarCommandError('notConnected', 'queued');
    }
    if (res.status === 400 && /failed to send|not.*connected/i.test(text)) {
      throw new TraccarCommandError('notConnected');
    }
    this.logger.warn(
      `Traccar buyrug'i rad etildi (${res.status}): ${text.slice(0, 200)}`,
    );
    throw new TraccarCommandError('server', String(res.status));
  }

  /**
   * `all=true` SHART: Traccar `/api/devices` ga faqat foydalanuvchiga
   * BIRIKTIRILGAN qurilmalarni qaytaradi, bizning trackerlar esa o'zi
   * ro'yxatdan o'tadi (`registerUnknown`) va hech kimga biriktirilmagan —
   * parametrsiz ro'yxat bo'sh kelib, ONLAYN tracker «serverda hali
   * ko'rinmagan» deb rad etilardi (foydalanuvchi topgan). Xizmat tokeni
   * admin huquqida, `all` unga ruxsat.
   */
  private async deviceId(uniqueId: string): Promise<number> {
    const res = await this.request(
      `/api/devices?all=true&uniqueId=${encodeURIComponent(uniqueId)}`,
      {
        method: 'GET',
      },
    );
    if (!res.ok) throw new TraccarCommandError('server', String(res.status));
    const rows = (await res.json().catch(() => [])) as { id?: unknown }[];
    const id = Array.isArray(rows) ? Number(rows[0]?.id) : NaN;
    if (!Number.isInteger(id) || id <= 0)
      throw new TraccarCommandError('unknownDevice');
    return id;
  }

  private async request(path: string, init: RequestInit): Promise<Response> {
    try {
      return await fetch(`${this.baseUrl}${path}`, {
        ...init,
        headers: {
          Authorization: `Bearer ${this.token}`,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        signal: AbortSignal.timeout(TRACCAR_TIMEOUT_MS),
      });
    } catch (err) {
      this.logger.warn(`Traccar'ga ulanib bo'lmadi: ${String(err)}`);
      throw new TraccarCommandError('server', 'unreachable');
    }
  }
}
