import { AsyncLocalStorage } from 'async_hooks';

export interface TenantStore {
  companyId: string | null;
  userId: string;
  role: string;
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
}
