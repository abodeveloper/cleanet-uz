import { Injectable } from '@nestjs/common';
import { TelephonyProviderKind } from '../../../common/enums';
import type {
  TelephonyCredentials,
  TelephonyProviderAdapter,
} from './telephony-provider.interface';
import { ZadarmaProvider } from './zadarma.provider';

/**
 * Provayder adapterlari reestri. Yangi provayder qo'shilganda faqat shu
 * ro'yxat va bitta adapter fayli o'zgaradi.
 */
@Injectable()
export class TelephonyProviderRegistry {
  private readonly adapters = new Map<
    TelephonyProviderKind,
    TelephonyProviderAdapter
  >();

  constructor(zadarma: ZadarmaProvider) {
    for (const adapter of [zadarma]) {
      this.adapters.set(adapter.kind, adapter);
    }
  }

  get(kind: TelephonyProviderKind): TelephonyProviderAdapter | null {
    return this.adapters.get(kind) ?? null;
  }

  /**
   * Korxona sozlamalaridan adapter va kalitlarni yig'adi.
   * To'liq sozlanmagan bo'lsa `null` — chaqiruvchi o'zi qaror qiladi
   * (so'rovda xato qaytarish yoki fon vazifasida shunchaki o'tkazib yuborish).
   */
  resolveForCompany(company: {
    telephonyProvider: TelephonyProviderKind | null;
    telephonyApiKey: string | null;
    telephonyApiSecret: string | null;
  }): {
    adapter: TelephonyProviderAdapter;
    credentials: TelephonyCredentials;
  } | null {
    if (!company.telephonyProvider) return null;

    const adapter = this.get(company.telephonyProvider);
    const apiKey = company.telephonyApiKey?.trim();
    const apiSecret = company.telephonyApiSecret?.trim();
    if (!adapter || !apiKey || !apiSecret) return null;

    return { adapter, credentials: { apiKey, apiSecret } };
  }
}
