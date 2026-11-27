/** Tasdiq oynasining ko'rinishi — holat `confirm-store.ts` da. */
import { useSyncExternalStore } from 'react';
import { confirmStore, settleConfirm } from './confirm-store';
import { useApp } from './shared';
import { BottomSheet, PrimaryButton } from './ui';

export function ConfirmHost() {
  const { t } = useApp();
  const req = useSyncExternalStore(
    confirmStore.subscribe,
    confirmStore.get,
  );
  if (!req) return null;
  return (
    <BottomSheet onClose={() => settleConfirm(false)}>
      <p className="px-1 text-[17px] font-extrabold">{req.title}</p>
      {req.text ? <p className="px-1 pt-1 text-[14px] leading-snug text-(--muted)">{req.text}</p> : null}
      <div className="mt-4 grid grid-cols-2 gap-2">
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
    </BottomSheet>
  );
}
