/** Tasdiq oynasining ko'rinishi — holat `confirm-store.ts` da. */
import { useSyncExternalStore } from 'react';
import { confirmStore, settleConfirm } from './confirm-store';
import { useApp } from './shared';
import { PrimaryButton, ScreenPortal } from './ui';

export function ConfirmHost() {
  const { t } = useApp();
  const req = useSyncExternalStore(
    confirmStore.subscribe,
    confirmStore.get,
  );
  if (!req) return null;
  return (
    // Qisqa savol — MARKAZDAGI kichik oyna (iOS/Android tasdiq naqshi);
    // forma va tanlov oynalari pastdan chiqadi (`BottomSheet`).
    <ScreenPortal>
    <div className="fixed inset-0 z-50 flex items-center justify-center px-6" role="alertdialog" aria-modal>
      <button
        type="button"
        aria-label="close"
        className="absolute inset-0 bg-black/45"
        onClick={() => settleConfirm(false)}
      />
      <div className="ca-dialog relative w-full max-w-[340px] rounded-[20px] bg-(--card) p-5 text-center shadow-(--shadow)">
      <p className="text-[17px] font-extrabold leading-snug">{req.title}</p>
      {req.text ? <p className="pt-1.5 text-[14px] leading-snug text-(--muted)">{req.text}</p> : null}
      <div className="mt-5 grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={() => settleConfirm(false)}
          className="ca-press h-12 rounded-[14px] bg-(--card-2) text-[15px] font-semibold"
        >
          {t('customerApp.profile.cancel')}
        </button>
        {req.danger ? (
          <button
            type="button"
            onClick={() => settleConfirm(true)}
            className="ca-press h-12 rounded-[14px] text-[15px] font-bold text-white"
            style={{ background: 'var(--danger)' }}
          >
            {req.confirm}
          </button>
        ) : (
          <PrimaryButton className="h-12" onClick={() => settleConfirm(true)}>
            {req.confirm}
          </PrimaryButton>
        )}
      </div>
      </div>
    </div>
    </ScreenPortal>
  );
}
