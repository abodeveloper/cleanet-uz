import { Injectable } from '@nestjs/common';
import { CUSTOMER_VOICE_MAX_BYTES } from '../customer-bot-ai/customer-voice-rules';
import { isMetaMediaUrl } from './instagram-ai-rules';

/** Meta Graph API versiyasi — hujjatlardagi bilan bir xil. */
export const META_GRAPH_VERSION = 'v27.0';
const GRAPH = `https://graph.facebook.com/${META_GRAPH_VERSION}`;
const TIMEOUT_MS = 10_000;

/** Meta xatosi — `message` foydalanuvchiga ko'rsatiladi (token/URL yo'q). */
export class MetaGraphError extends Error {
  constructor(
    message: string,
    readonly code: number | null,
    readonly status: number,
  ) {
    super(message);
  }
}

/**
 * Meta Graph API'ga BARCHA chaqiruv shu yerda (Unified login:
 * graph.facebook.com + Instagram hisob ID + Business Integration System
 * User token). Yo'l o'zgarsa bir joyda tuzatiladi, testda soxtasi qo'yiladi.
 * Token hech qachon logga yoki xato matniga tushmaydi.
 */
@Injectable()
export class MetaGraphClient {
  /** OAuth `code` → token (server-server). */
  async exchangeCode(input: {
    appId: string;
    appSecret: string;
    redirectUri: string;
    code: string;
  }): Promise<string> {
    const res = await this.get<{ access_token?: string }>('/oauth/access_token', {
      client_id: input.appId,
      client_secret: input.appSecret,
      redirect_uri: input.redirectUri,
      code: input.code,
    });
    if (!res.access_token) {
      throw new MetaGraphError('Meta token qaytarmadi', null, 500);
    }
    return res.access_token;
  }

  /**
   * Direct'dagi ovozli xabar fayli (vaqtinchalik CDN havolasi, tokensiz).
   * Har qadam — faqat Meta domeni, yo'naltirish ham qo'lda tekshiriladi;
   * hajm yuklash davomida cheklanadi.
   */
  async downloadVoice(url: string): Promise<Buffer | null> {
    const signal = AbortSignal.timeout(20_000);
    let at = url;
    for (let hop = 0; hop < 4; hop++) {
      if (!isMetaMediaUrl(at)) return null;
      const res = await fetch(at, { redirect: 'manual', signal });
      const next = res.headers.get('location');
      if (res.status >= 300 && res.status < 400 && next) {
        at = new URL(next, at).toString();
        continue;
      }
      if (!res.ok || !res.body) return null;
      const parts: Uint8Array[] = [];
      let size = 0;
      const reader = res.body.getReader();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) return Buffer.concat(parts);
        size += value.length;
        if (size > CUSTOMER_VOICE_MAX_BYTES) {
          await reader.cancel();
          return null;
        }
        parts.push(value);
      }
    }
    return null;
  }

  async clientBusinessId(token: string): Promise<string | null> {
    const res = await this.get<{ client_business_id?: string }>('/me', {
      fields: 'client_business_id',
      access_token: token,
    });
    return res.client_business_id ?? null;
  }

  async instagramAccounts(
    token: string,
  ): Promise<{ id: string; username: string | null }[]> {
    const res = await this.get<{
      data?: { id: string; username?: string }[];
    }>('/me/assigned_instagram_accounts', {
      fields: 'id,username',
      access_token: token,
    });
    return (res.data ?? []).map((a) => ({
      id: a.id,
      username: a.username ?? null,
    }));
  }

  /** Hisobni ilovamiz webhook'iga obuna qilish (Direct xabarlari). */
  async subscribe(token: string, igAccountId: string): Promise<void> {
    await this.post(`/${igAccountId}/subscribed_apps`, {
      // `messaging_seen` — mijoz javobimizni o'qidimi («Ko'rildi» belgisi).
      subscribed_fields: 'messages,messaging_seen',
      access_token: token,
    });
  }

  async unsubscribe(token: string, igAccountId: string): Promise<void> {
    await this.request('DELETE', `/${igAccountId}/subscribed_apps`, {
      access_token: token,
    });
  }

  /** Yuboruvchining ismi va username — bo'lmasa null (majburiy emas). */
  async userProfile(
    token: string,
    igsid: string,
  ): Promise<{
    name: string | null;
    username: string | null;
    profilePic: string | null;
  }> {
    const res = await this.get<{
      name?: string;
      username?: string;
      profile_pic?: string;
    }>(`/${igsid}`, {
      fields: 'name,username,profile_pic',
      access_token: token,
    });
    return {
      name: res.name ?? null,
      username: res.username ?? null,
      profilePic: res.profile_pic ?? null,
    };
  }

  async sendText(
    token: string,
    igAccountId: string,
    igsid: string,
    text: string,
  ): Promise<string | null> {
    const res = await this.request<{ message_id?: string }>(
      'POST',
      `/${igAccountId}/messages`,
      { access_token: token },
      { recipient: { id: igsid }, message: { text } },
    );
    return res.message_id ?? null;
  }

  /** «Ko'rildi» yoki «yozmoqda…» — mijoz Instagram'da ko'radi. */
  async senderAction(
    token: string,
    igAccountId: string,
    igsid: string,
    action: 'mark_seen' | 'typing_on' | 'typing_off',
  ): Promise<void> {
    await this.request(
      'POST',
      `/${igAccountId}/messages`,
      { access_token: token },
      { recipient: { id: igsid }, sender_action: action },
    );
  }

  private get<T>(path: string, query: Record<string, string>): Promise<T> {
    return this.request<T>('GET', path, query);
  }

  private post<T>(path: string, query: Record<string, string>): Promise<T> {
    return this.request<T>('POST', path, query);
  }

  private async request<T>(
    method: 'GET' | 'POST' | 'DELETE',
    path: string,
    query: Record<string, string>,
    body?: unknown,
  ): Promise<T> {
    const url = `${GRAPH}${path}?${new URLSearchParams(query).toString()}`;
    let res: Response;
    try {
      res = await fetch(url, {
        method,
        headers: body ? { 'Content-Type': 'application/json' } : undefined,
        body: body ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
    } catch {
      throw new MetaGraphError('Meta serveriga ulanib bo‘lmadi', null, 503);
    }
    const json = (await res.json().catch(() => ({}))) as {
      error?: { message?: string; code?: number };
    } & T;
    if (!res.ok || json.error) {
      throw new MetaGraphError(
        json.error?.message ?? `Meta xatosi (${res.status})`,
        json.error?.code ?? null,
        res.status,
      );
    }
    return json;
  }
}
