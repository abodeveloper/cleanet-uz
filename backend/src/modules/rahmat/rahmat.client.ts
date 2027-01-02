import { createHash } from 'crypto';
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { asText } from './rahmat.util';

const PRODUCTION_URL = 'https://mesh.multicard.uz';
const TIMEOUT_MS = 12_000;
/** Kalit 24 soat yashaydi; zaxira bilan ertaroq yangilaymiz. */
const TOKEN_TTL_MS = 20 * 3_600_000;

export type RahmatCredentials = {
  applicationId: string;
  secretKey: string;
  storeId: string;
};

export type RahmatInvoiceInput = {
  /** Tiyinda. */
  amount: number;
  invoiceId: string;
  callbackUrl: string;
  returnUrl: string | null;
  ttlSeconds: number;
  item: { name: string; mxik: string; packageCode: string; vat: number };
};

/** Holat: `paid` / `reverted` / `open`; `null` — bilib bo'lmadi (tarmoq, noma'lum javob). */
export type RahmatRemoteStatus = 'paid' | 'reverted' | 'open' | null;

/** 403, lekin API javobi emas: so'rov ularning tarmoq himoyasida to'xtagan. */
export const RAHMAT_BLOCKED = 'BLOCKED';

export class RahmatApiError extends Error {
  constructor(
    readonly code: string,
    details: string,
  ) {
    super(`${code}: ${details}`);
  }
}

/** Multicard (Rahmat) to'lov API'si — https://docs.multicard.uz. */
@Injectable()
export class RahmatClient {
  private readonly logger = new Logger(RahmatClient.name);
  private readonly tokens = new Map<string, { token: string; until: number }>();

  constructor(private readonly config: ConfigService) {}

  /** To'lov sahifasini ochadi. Xatoda `RahmatApiError`. */
  async createInvoice(
    creds: RahmatCredentials,
    input: RahmatInvoiceInput,
  ): Promise<{ uuid: string; checkoutUrl: string }> {
    const data = await this.call(creds, 'POST', '/payment/invoice', {
      store_id: creds.storeId,
      amount: input.amount,
      invoice_id: input.invoiceId,
      callback_url: input.callbackUrl,
      ...(input.returnUrl ? { return_url: input.returnUrl } : {}),
      lang: 'uz',
      ttl: input.ttlSeconds,
      // Bitta qator, summasi to'lovga teng: avans va qisman to'lovda buyumlar
      // narxi to'lovga to'g'ri kelmaydi, chek esa olingan pulga teng bo'lishi kerak.
      ofd: [
        {
          qty: 1,
          price: input.amount,
          total: input.amount,
          vat: input.item.vat,
          mxik: input.item.mxik,
          package_code: input.item.packageCode,
          name: input.item.name,
        },
      ],
    });
    const uuid = asText(data?.uuid);
    const checkoutUrl = asText(data?.checkout_url);
    // Mijoz shu manzilga yuboriladi — https bo'lmagan javobga ishonmaymiz.
    if (!uuid || !/^https:\/\//i.test(checkoutUrl)) {
      throw new RahmatApiError('BAD_RESPONSE', 'uuid yoki checkout_url yo‘q');
    }
    return { uuid, checkoutUrl };
  }

  /** To'lanmagan hisobni yopadi. `false` — yopilmadi (to'langan yoki tarmoq). */
  async cancelInvoice(
    creds: RahmatCredentials,
    uuid: string,
  ): Promise<boolean> {
    try {
      await this.call(
        creds,
        'DELETE',
        `/payment/invoice/${encodeURIComponent(uuid)}`,
      );
      return true;
    } catch (err) {
      this.logger.warn(`Rahmat hisobi yopilmadi: ${String(err)}`);
      return false;
    }
  }

  async remoteStatus(
    creds: RahmatCredentials,
    uuid: string,
  ): Promise<RahmatRemoteStatus> {
    try {
      const data = await this.call(
        creds,
        'GET',
        `/payment/invoice/${encodeURIComponent(uuid)}`,
      );
      const payment = data?.payment as
        Record<string, unknown> | null | undefined;
      if (!payment) return 'open';
      switch (asText(payment.status)) {
        case 'success':
          return 'paid';
        case 'revert':
          return 'reverted';
        case 'draft':
        case 'progress':
        case 'billing':
        case 'error':
          return 'open';
        default:
          return null;
      }
    } catch {
      return null;
    }
  }

  /** Sozlamadagi «Ulanishni tekshirish»: kalitlar bilan kirib ko'radi. */
  async checkCredentials(creds: RahmatCredentials): Promise<void> {
    this.tokens.delete(this.tokenKey(creds));
    await this.token(creds);
  }

  private async call(
    creds: RahmatCredentials,
    method: 'GET' | 'POST' | 'DELETE',
    path: string,
    body?: unknown,
  ): Promise<Record<string, unknown> | null> {
    let res = await this.send(method, path, body, await this.token(creds));
    if (res.status === 401) {
      // Kalit muddatidan oldin bekor qilingan — bir marta yangilab ko'ramiz.
      this.tokens.delete(this.tokenKey(creds));
      res = await this.send(method, path, body, await this.token(creds));
    }
    if (!res.ok || res.json?.success !== true) throw this.toError(res);
    return (
      (res.json.data as Record<string, unknown> | null | undefined) ?? null
    );
  }

  private async token(creds: RahmatCredentials): Promise<string> {
    const key = this.tokenKey(creds);
    const cached = this.tokens.get(key);
    if (cached && cached.until > Date.now()) return cached.token;
    const res = await this.send('POST', '/auth', {
      application_id: creds.applicationId,
      secret: creds.secretKey,
    });
    const data = res.json?.data as Record<string, unknown> | undefined;
    const token = asText(res.json?.token) || asText(data?.token);
    if (!res.ok || !token) throw this.toError(res);
    this.tokens.set(key, { token, until: Date.now() + TOKEN_TTL_MS });
    return token;
  }

  /** Maxfiy kalit ham kirsin: u almashtirilsa eski kirish ishlatilmaydi. */
  private tokenKey(c: RahmatCredentials): string {
    return createHash('sha256')
      .update(`${c.applicationId}\n${c.secretKey}`)
      .digest('hex');
  }

  private async send(
    method: string,
    path: string,
    body?: unknown,
    token?: string,
  ) {
    const base = (
      this.config.get<string>('RAHMAT_API_URL')?.trim() || PRODUCTION_URL
    ).replace(/\/+$/, '');
    const res = await fetch(`${base}${path}`, {
      method,
      headers: {
        Accept: 'application/json',
        ...(body ? { 'Content-Type': 'application/json' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    const json = (await res.json().catch(() => null)) as Record<
      string,
      unknown
    > | null;
    return { ok: res.ok, status: res.status, json };
  }

  private toError(res: {
    status: number;
    json: Record<string, unknown> | null;
  }): RahmatApiError {
    if (res.status === 403 && !res.json) {
      return new RahmatApiError(RAHMAT_BLOCKED, 'tarmoq himoyasi');
    }
    const e = res.json?.error as Record<string, unknown> | undefined;
    return new RahmatApiError(
      asText(e?.code) || `HTTP_${res.status}`,
      asText(e?.details),
    );
  }
}
