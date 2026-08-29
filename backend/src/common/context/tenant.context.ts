import { AsyncLocalStorage } from 'async_hooks';

export interface TenantStore {
  companyId: string | null;
  userId: string;
  role: string;
  /**
   * Klient IP va qurilma — so'rov boshida bir marta olinadi.
   * Jurnal servislari uni shu yerdan o'qiydi, aks holda 70+ chaqiruv joyiga
   * qo'lda uzatish kerak bo'lardi va birinchi unutilgan joyda iz yo'qolardi.
   */
  ipAddress?: string | null;
  userAgent?: string | null;
}

export class TenantContext {
  private static readonly storage = new AsyncLocalStorage<TenantStore>();

  static run<T>(store: TenantStore, callback: () => T): T {
    return this.storage.run(store, callback);
  }

  static getStore(): TenantStore | undefined {
    return this.storage.getStore();
  }

  static getCompanyId(): string | null {
    return this.storage.getStore()?.companyId ?? null;
  }

  static getUserId(): string | null {
    return this.storage.getStore()?.userId ?? null;
  }

  static getRole(): string | null {
    return this.storage.getStore()?.role ?? null;
  }

  static getIpAddress(): string | null {
    return this.storage.getStore()?.ipAddress ?? null;
  }

  static getUserAgent(): string | null {
    return this.storage.getStore()?.userAgent ?? null;
  }
}
