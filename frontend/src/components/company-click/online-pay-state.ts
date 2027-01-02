import type { CompanyClickSettings } from '@/modules/company-click';
import type { CompanyRahmatSettings } from '@/modules/company-click/rahmat';

export type OnlinePayProvider = 'click' | 'rahmat';

export interface ProviderRow {
  id: OnlinePayProvider;
  /** `settings.onlinePay.*` kaliti — shu tizimning hozirgi holati. */
  state:
    | 'stateWorking'
    | 'stateStandby'
    | 'stateUnreachable'
    | 'stateOff'
    | 'stateUnfinished'
    | 'clickAbout'
    | 'rahmatAbout';
  action: 'configure' | 'continue' | 'connect';
}

/**
 * Mijozlar HOZIR qaysi tizim orqali to'laydi va har tizim qanday holatda.
 * Tartib serverdagi qaror bilan bir xil (`pickOnlineProvider`): Rahmat tayyor
 * bo'lsa — Rahmat, bo'lmasa Click.
 */
export function onlinePayOverview(
  click: CompanyClickSettings,
  rahmat: CompanyRahmatSettings,
): { active: OnlinePayProvider | null; rows: ProviderRow[] } {
  const rahmatReady = rahmat.available && rahmat.ready;
  const active = rahmatReady ? 'rahmat' : click.ready ? 'click' : null;
  const row = (
    id: OnlinePayProvider,
    s: { enabled: boolean; configured: boolean; ready: boolean; hasSecretKey: boolean },
    started: boolean,
  ): ProviderRow => {
    if (s.ready) return { id, state: active === id ? 'stateWorking' : 'stateStandby', action: 'configure' };
    if (s.enabled && s.configured) return { id, state: 'stateUnreachable', action: 'configure' };
    if (s.configured) return { id, state: 'stateOff', action: 'configure' };
    if (started || s.hasSecretKey) return { id, state: 'stateUnfinished', action: 'continue' };
    return { id, state: `${id}About`, action: 'connect' };
  };
  return {
    active,
    rows: [
      row('click', click, Boolean(click.merchantId || click.serviceId)),
      // Cleanet ochmagan korxonada Rahmat umuman tilga olinmaydi.
      ...(rahmat.available
        ? [row('rahmat', rahmat, Boolean(rahmat.applicationId || rahmat.storeId || rahmat.mxik))]
        : []),
    ],
  };
}
